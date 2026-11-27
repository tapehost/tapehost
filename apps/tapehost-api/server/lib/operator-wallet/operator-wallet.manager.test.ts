import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { nanoid } from "nanoid";

const root = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(root, "../../../.env") });

function postgresSslOption(databaseUrl: string) {
	return databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
		? false
		: ("require" as const);
}

async function isDatabaseReachable(databaseUrl: string): Promise<boolean> {
	try {
		const postgres = (await import("postgres")).default;
		const pg = postgres(databaseUrl, {
			max: 1,
			ssl: postgresSslOption(databaseUrl),
			connect_timeout: 5,
		});
		await pg`select 1`;
		await pg.end({ timeout: 1 });
		return true;
	} catch {
		return false;
	}
}

const hasDb = Boolean(process.env.DATABASE_URL?.trim());
const dbReachable = hasDb
	? await isDatabaseReachable(process.env.DATABASE_URL!)
	: false;
const describeIntegration = dbReachable ? describe : describe.skip;

const TEST_MASTER_KEY = "b".repeat(64);

const { decodeOperatorWalletMasterKey } = await import("./master-key");
const { LocalAes256GcmKeyEncryptionProvider } = await import("./local-aes-gcm-provider");
const { OperatorWalletManager } = await import("./manager");
const { operatorWallets } = await import("../../db/schema/operator-wallet");
const { operatorWalletLifecycleEvents } = await import(
	"../../db/schema/operator-wallet-lifecycle-event"
);
const { user } = await import("../../db/schema/user");
const schema = await import("../../db/schema");
const { OperatorWalletCorruptedError, OperatorWalletDisabledRecoveryError, OperatorWalletChainMismatchError, OperatorWalletUnsupportedChainError } = await import("./errors");
const { assertOperatorWalletResponseIsPublicSafe } = await import("./public-metadata");

describeIntegration("operator wallet manager", () => {
	let manager: OperatorWalletManager;
	let db: PostgresJsDatabase<typeof schema>;
	let endPg: (() => Promise<void>) | undefined;

	beforeAll(async () => {
		process.env.TAPEHOST_OPERATOR_WALLET_MASTER_KEY = TEST_MASTER_KEY;
		process.env.TAPEHOST_OPERATOR_WALLET_ENV = "test";

		const databaseUrl = process.env.DATABASE_URL!;
		const postgres = (await import("postgres")).default;
		const { drizzle } = await import("drizzle-orm/postgres-js");

		const migration = readFileSync(
			path.join(root, "../../../drizzle/0210_operator_wallets.sql"),
			"utf8",
		);
		const migrationClient = postgres(databaseUrl, {
			max: 1,
			ssl: postgresSslOption(databaseUrl),
		});
		const migration211 = readFileSync(
			path.join(root, "../../../drizzle/0211_operator_wallet_lifecycle_events.sql"),
			"utf8",
		);
		try {
			await migrationClient.unsafe(migration);
			await migrationClient.unsafe(migration211);
		} catch {
			// already applied
		} finally {
			await migrationClient.end({ timeout: 1 });
		}

		const client = postgres(databaseUrl, {
			max: 4,
			ssl: postgresSslOption(databaseUrl),
		});
		endPg = () => client.end({ timeout: 5 });
		db = drizzle(client, { schema });

		const encryption = new LocalAes256GcmKeyEncryptionProvider(
			decodeOperatorWalletMasterKey(TEST_MASTER_KEY),
		);
		manager = new OperatorWalletManager({ database: db, encryption });
	});

	afterAll(async () => {
		await endPg?.();
	});

	async function ensureUser(userId: string) {
		await db
			.insert(user)
			.values({
				id: userId,
				email: `${userId}@operator-wallet-test.invalid`,
				emailVerified: false,
				updatedAt: new Date(),
			})
			.onConflictDoNothing();
	}

	it("persists ciphertext not plaintext private key", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		const meta = await manager.provisionOperatorWallet(userId, 1952);

		const rows = await db
			.select({ encryptedPrivateKey: operatorWallets.encryptedPrivateKey })
			.from(operatorWallets)
			.where(eq(operatorWallets.id, meta.id));

		expect(rows[0]?.encryptedPrivateKey.startsWith("tapehost:opkey:v1:")).toBe(true);
		expect(rows[0]?.encryptedPrivateKey).not.toMatch(/^0x[0-9a-fA-F]{64}$/);
		expect(rows[0]?.encryptedPrivateKey.length).toBeGreaterThan(40);
	});

	it("returns the same wallet on duplicate provision", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		const first = await manager.provisionOperatorWallet(userId, 1952);
		const second = await manager.provisionOperatorWallet(userId, 1952);
		expect(second.id).toBe(first.id);
		expect(second.operatorAddress).toBe(first.operatorAddress);
	});

	it("provisions distinct wallets for different customers", async () => {
		const a = nanoid();
		const b = nanoid();
		await ensureUser(a);
		await ensureUser(b);
		const wa = await manager.provisionOperatorWallet(a, 1952);
		const wb = await manager.provisionOperatorWallet(b, 1952);
		expect(wa.operatorAddress).not.toBe(wb.operatorAddress);
	});

	it("handles concurrent provision for one customer", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		const results = await Promise.all(
			Array.from({ length: 8 }, () => manager.provisionOperatorWallet(userId, 1952)),
		);
		const ids = new Set(results.map((r) => r.id));
		expect(ids.size).toBe(1);
		const addresses = new Set(results.map((r) => r.operatorAddress));
		expect(addresses.size).toBe(1);
	});

	it("disables active wallet", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		await manager.provisionOperatorWallet(userId, 1952);
		await manager.disableOperatorWallet(userId);
		expect(await manager.hasActiveOperatorWallet(userId)).toBe(false);
	});

	it("rejects unsupported chain IDs", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		await expect(manager.provisionOperatorWallet(userId, 1)).rejects.toBeInstanceOf(
			OperatorWalletUnsupportedChainError,
		);
	});

	it("rejects provisioning after customer disable without admin re-enable", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		const wallet = await manager.provisionOperatorWallet(userId, 1952);
		await manager.disableOperatorWallet(userId);
		await expect(manager.provisionOperatorWallet(userId, 1952)).rejects.toBeInstanceOf(
			OperatorWalletDisabledRecoveryError,
		);
		const adminId = nanoid();
		await ensureUser(adminId);
		await manager.reenableOperatorWallet(userId, wallet.id, adminId);
		expect(await manager.hasActiveOperatorWallet(userId)).toBe(true);
	});

	it("rejects chain mismatch on idempotent provision", async () => {
		process.env.TAPEHOST_OPERATOR_WALLET_CHAIN_IDS = "1952,196";
		const userId = nanoid();
		await ensureUser(userId);
		await manager.provisionOperatorWallet(userId, 1952);
		await expect(manager.provisionOperatorWallet(userId, 196)).rejects.toBeInstanceOf(
			OperatorWalletChainMismatchError,
		);
		delete process.env.TAPEHOST_OPERATOR_WALLET_CHAIN_IDS;
	});

	it("rejects corrupted ciphertext without replacing wallet", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		const wallet = await manager.provisionOperatorWallet(userId, 1952);
		await db
			.update(operatorWallets)
			.set({ encryptedPrivateKey: "tapehost:opkey:v1:YQ==" })
			.where(eq(operatorWallets.id, wallet.id));
		await expect(manager.provisionOperatorWallet(userId, 1952)).rejects.toBeInstanceOf(
			OperatorWalletCorruptedError,
		);
		const rows = await db
			.select()
			.from(operatorWallets)
			.where(eq(operatorWallets.customerUserId, userId));
		expect(rows.filter((r) => r.status === "active")).toHaveLength(1);
	});

	it("records lifecycle events", async () => {
		const userId = nanoid();
		await ensureUser(userId);
		const wallet = await manager.provisionOperatorWallet(userId, 1952);
		await manager.disableOperatorWallet(userId);
		const events = await db
			.select({ eventType: operatorWalletLifecycleEvents.eventType })
			.from(operatorWalletLifecycleEvents)
			.where(eq(operatorWalletLifecycleEvents.customerUserId, userId));
		expect(events.map((e) => e.eventType)).toEqual(
			expect.arrayContaining(["provisioned", "disabled"]),
		);
		assertOperatorWalletResponseIsPublicSafe(wallet);
	});
});