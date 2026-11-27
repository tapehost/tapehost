import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { nanoid } from "nanoid";
import { recoverTransactionAddress } from "viem";
import { operatorWallets } from "../../db/schema/operator-wallet";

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

const TEST_MASTER_KEY = "c".repeat(64);

describeIntegration("operator signing integration", () => {
	let db: PostgresJsDatabase<typeof import("../../db/schema")>;
	let endPg: (() => Promise<void>) | undefined;
	let manager: import("./manager").OperatorWalletManager;

	beforeAll(async () => {
		process.env.TAPEHOST_OPERATOR_WALLET_MASTER_KEY = TEST_MASTER_KEY;
		process.env.TAPEHOST_OPERATOR_WALLET_ENV = "test";

		const databaseUrl = process.env.DATABASE_URL!;
		const postgres = (await import("postgres")).default;
		const { drizzle } = await import("drizzle-orm/postgres-js");
		const schema = await import("../../db/schema");

		const migration = readFileSync(
			path.join(root, "../../../drizzle/0210_operator_wallets.sql"),
			"utf8",
		);
		const migrationClient = postgres(databaseUrl, {
			max: 1,
			ssl: postgresSslOption(databaseUrl),
		});
		try {
			await migrationClient.unsafe(migration);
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

		const { decodeOperatorWalletMasterKey } = await import("./master-key");
		const { LocalAes256GcmKeyEncryptionProvider } = await import(
			"./local-aes-gcm-provider"
		);
		const { OperatorWalletManager } = await import("./manager");
		const { user } = await import("../../db/schema/user");

		const userId = nanoid();
		await db
			.insert(user)
			.values({
				id: userId,
				email: `${userId}@signing-test.invalid`,
				emailVerified: false,
				updatedAt: new Date(),
			})
			.onConflictDoNothing();

		const encryption = new LocalAes256GcmKeyEncryptionProvider(
			decodeOperatorWalletMasterKey(TEST_MASTER_KEY),
		);
		manager = new OperatorWalletManager({ database: db, encryption });
		const wallet = await manager.provisionOperatorWallet(userId, 1952);
		(
			globalThis as unknown as { signingWallet?: { userId: string; walletId: string; address: string } }
		).signingWallet = {
			userId,
			walletId: wallet.id,
			address: wallet.operatorAddress,
		};
	});

	afterAll(async () => {
		await endPg?.();
	});

	it("signs a legacy transaction with correct recovery address", async () => {
		const ctx = (
			globalThis as unknown as {
				signingWallet: { userId: string; walletId: string; address: string };
			}
		).signingWallet;

		const signed = await manager.signLegacyTransactionForWallet(
			ctx.userId,
			ctx.walletId,
			{
				type: "legacy",
				chainId: 1952,
				nonce: 0,
				to: "0x00000000000000000000000000000000000000dd",
				data: "0x",
				value: 0n,
				gas: 50_000n,
				gasPrice: 1_000_000_000n,
			},
		);

		const recovered = await recoverTransactionAddress({
			serializedTransaction: signed.signedTransaction,
		});
		expect(recovered.toLowerCase()).toBe(ctx.address.toLowerCase());
	});

	it("rejects corrupted ciphertext", async () => {
		const ctx = (
			globalThis as unknown as {
				signingWallet: { userId: string; walletId: string; address: string };
			}
		).signingWallet;
		const { OperatorWalletCorruptedError } = await import("./errors");

		await db
			.update(operatorWallets)
			.set({ encryptedPrivateKey: "tapehost:opkey:v1:YQ==" })
			.where(eq(operatorWallets.id, ctx.walletId));

		await expect(
			manager.signLegacyTransactionForWallet(ctx.userId, ctx.walletId, {
				type: "legacy",
				chainId: 1952,
				nonce: 0,
				to: "0x00000000000000000000000000000000000000dd",
				data: "0x",
				value: 0n,
				gas: 50_000n,
				gasPrice: 1_000_000_000n,
			}),
		).rejects.toBeInstanceOf(OperatorWalletCorruptedError);
	});
});