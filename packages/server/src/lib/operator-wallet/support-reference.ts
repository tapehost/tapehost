import { createHash } from "node:crypto";

/** Opaque support identifier for operator provisioning failures (no PII). */
export function operatorWalletSupportReference(customerUserId: string): string {
	const digest = createHash("sha256").update(customerUserId).digest("hex");
	return `op-${digest.slice(0, 10)}`;
}