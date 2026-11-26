import { and, desc, eq, inArray, isNotNull, isNull, or, lt } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getAddress } from "viem";
import { db } from "../../db";
import { deployments } from "../../db/schema/deployment";
import {
	dewebSiteMigrations,
	type DewebSiteMigrationRow,
} from "../../db/schema/deweb-site-migration";
import { operatorWallets } from "../../db/schema/operator-wallet";
import { OPERATOR_WALLET_STATUS_ACTIVE } from "../../constants/operator-wallet";
import { resolveCustomerUserIdForApplication } from "../operator-wallet/customer-resolution";
import { createTapekitPublicClient } from "../tapekit-operator-delegation/chain-client";
import { readNftHolder } from "../tapekit-operator-delegation/on-chain";

export type { DewebSiteMigrationRow };

const MIGRATION_LOCK_STALE_MS = 30 * 60 * 1000;

function addressesEqual(a: string, b: string): boolean {
	return getAddress(a).toLowerCase() === getAddress(b).toLowerCase();
}

async function latestDoneDewebDeployment(applicationId: string) {
	return db.query.deployments.findFirst({
		where: and(
			eq(deployments.applicationId, applicationId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
		),
		orderBy: desc(deployments.finishedAt),
	});
}

export async function ensureDewebSiteMigrationRecord(
	applicationId: string,
): Promise<DewebSiteMigrationRow> {
	const existing = await db
		.select()
		.from(dewebSiteMigrations)
		.where(eq(dewebSiteMigrations.applicationId, applicationId))
		.limit(1);
	if (existing[0]) {
		return existing[0];
	}

	const snap = await latestDoneDewebDeployment(applicationId);
	if (!snap?.dewebPublish?.container) {
		throw new Error("no completed DeWEB publish to migrate");
	}

	const customerUserId = await resolveCustomerUserIdForApplication(applicationId);
	const wallet = await db
		.select()
		.from(operatorWallets)
		.where(
			and(
				eq(operatorWallets.customerUserId, customerUserId),
				eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
			),
		)
		.limit(1);
	if (!wallet[0]) {
		throw new Error("customer operator wallet missing");
	}

	const client = createTapekitPublicClient(snap.dewebPublish.chainId);
	const holder = await readNftHolder({
		client,
		processor: getAddress(snap.dewebPublish.processor),
		tokenId: BigInt(snap.dewebPublish.tokenId),
	});

	const migrated = addressesEqual(holder, wallet[0].operatorAddress);

	const rows = await db
		.insert(dewebSiteMigrations)
		.values({
			id: randomUUID(),
			applicationId,
			customerUserId,
			operatorWalletId: wallet[0].id,
			chainId: String(snap.dewebPublish.chainId),
			processorAddress: snap.dewebPublish.processor,
			tokenId: snap.dewebPublish.tokenId,
			containerAddress: snap.dewebPublish.container,
			legacyOwnerBefore: holder,
			holderAfter: migrated ? holder : null,
			status: migrated ? "completed" : "pending",
			completedAt: migrated ? new Date() : null,
		})
		.returning();
	return rows[0]!;
}

export async function reconcileDewebSiteMigration(
	applicationId: string,
): Promise<DewebSiteMigrationRow> {
	const row = await ensureDewebSiteMigrationRecord(applicationId);
	const wallet = await db
		.select()
		.from(operatorWallets)
		.where(eq(operatorWallets.id, row.operatorWalletId))
		.limit(1);
	if (!wallet[0]) {
		throw new Error("operator wallet missing for migration row");
	}

	const client = createTapekitPublicClient(Number(row.chainId));
	const holder = await readNftHolder({
		client,
		processor: getAddress(row.processorAddress),
		tokenId: BigInt(row.tokenId),
	});

	const migrated = addressesEqual(holder, wallet[0].operatorAddress);
	const status = migrated ? "completed" : row.status === "blocked" ? "blocked" : "pending";

	const [updated] = await db
		.update(dewebSiteMigrations)
		.set({
			legacyOwnerBefore: row.legacyOwnerBefore ?? holder,
			holderAfter: migrated ? holder : row.holderAfter,
			status,
			completedAt: migrated ? row.completedAt ?? new Date() : null,
			lockedAt: migrated ? null : row.lockedAt,
			updatedAt: new Date(),
		})
		.where(eq(dewebSiteMigrations.id, row.id))
		.returning();
	return updated!;
}

export async function tryAcquireDewebSiteMigrationLock(
	applicationId: string,
): Promise<DewebSiteMigrationRow | null> {
	await ensureDewebSiteMigrationRecord(applicationId);
	const staleBefore = new Date(Date.now() - MIGRATION_LOCK_STALE_MS);
	const now = new Date();

	const updated = await db
		.update(dewebSiteMigrations)
		.set({
			status: "in_progress",
			lockedAt: now,
			updatedAt: now,
			lastError: null,
		})
		.where(
			and(
				eq(dewebSiteMigrations.applicationId, applicationId),
				inArray(dewebSiteMigrations.status, ["pending", "failed"]),
				or(
					isNull(dewebSiteMigrations.lockedAt),
					lt(dewebSiteMigrations.lockedAt, staleBefore),
				),
			),
		)
		.returning();

	return updated[0] ?? null;
}

export async function recordDewebSiteMigrationTxHashes(
	applicationId: string,
	txHashes: string[],
): Promise<void> {
	if (txHashes.length === 0) {
		return;
	}
	const row = await db
		.select()
		.from(dewebSiteMigrations)
		.where(eq(dewebSiteMigrations.applicationId, applicationId))
		.limit(1);
	if (!row[0]) {
		return;
	}
	const merged = [...new Set([...(row[0].txHashes ?? []), ...txHashes])];
	await db
		.update(dewebSiteMigrations)
		.set({
			txHashes: merged,
			updatedAt: new Date(),
		})
		.where(eq(dewebSiteMigrations.id, row[0].id));
}

export async function failDewebSiteMigration(
	applicationId: string,
	message: string,
): Promise<void> {
	await db
		.update(dewebSiteMigrations)
		.set({
			status: "failed",
			lastError: message.slice(0, 2000),
			lockedAt: null,
			updatedAt: new Date(),
		})
		.where(eq(dewebSiteMigrations.applicationId, applicationId));
}

export async function listDewebSiteMigrationStatuses(): Promise<
	DewebSiteMigrationRow[]
> {
	return db.select().from(dewebSiteMigrations);
}

export async function backfillDewebSiteMigrationRecords(): Promise<number> {
	const apps = await db
		.selectDistinct({ applicationId: deployments.applicationId })
		.from(deployments)
		.where(
			and(
				eq(deployments.status, "done"),
				isNotNull(deployments.dewebPublish),
			),
		);

	let created = 0;
	for (const { applicationId } of apps) {
		const before = await db
			.select({ id: dewebSiteMigrations.id })
			.from(dewebSiteMigrations)
			.where(eq(dewebSiteMigrations.applicationId, applicationId))
			.limit(1);
		if (before[0]) {
			continue;
		}
		try {
			await ensureDewebSiteMigrationRecord(applicationId);
			created += 1;
		} catch {
			// skip apps without operator wallet or incomplete publish snapshots
		}
	}
	return created;
}