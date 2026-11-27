import { nanoid } from "nanoid";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { OperatorWalletLifecycleEventType } from "../../constants/operator-wallet";
import type * as schema from "../../db/schema";
import { operatorWalletLifecycleEvents } from "../../db/schema/operator-wallet-lifecycle-event";

export type RecordOperatorWalletLifecycleEventInput = {
	operatorWalletId: string | null;
	customerUserId: string;
	eventType: OperatorWalletLifecycleEventType;
	actorUserId?: string | null;
	detail?: string | null;
};

export async function recordOperatorWalletLifecycleEvent(
	database: PostgresJsDatabase<typeof schema>,
	input: RecordOperatorWalletLifecycleEventInput,
): Promise<void> {
	await database.insert(operatorWalletLifecycleEvents).values({
		id: nanoid(),
		operatorWalletId: input.operatorWalletId,
		customerUserId: input.customerUserId,
		eventType: input.eventType,
		actorUserId: input.actorUserId ?? null,
		detail: input.detail ?? null,
	});
}