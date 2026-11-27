import { getAddress } from "viem";
import {
	OPERATOR_SIGNING_ALLOWED_OPERATIONS,
	TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV,
	type OperatorSigningOperationType,
} from "../../constants/operator-wallet";
import { OperatorWalletSigningError } from "./signing-errors";

export function parseOperatorSigningAllowedDestinations(
	env: NodeJS.ProcessEnv = process.env,
): Set<string> {
	const raw = env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV]?.trim();
	if (!raw) {
		return new Set();
	}
	const out = new Set<string>();
	for (const part of raw.split(",")) {
		const trimmed = part.trim();
		if (!trimmed) {
			continue;
		}
		out.add(getAddress(trimmed).toLowerCase());
	}
	return out;
}

export function assertOperatorSigningOperationAllowed(
	operationType: string,
): asserts operationType is OperatorSigningOperationType {
	if (
		!(OPERATOR_SIGNING_ALLOWED_OPERATIONS as readonly string[]).includes(
			operationType,
		)
	) {
		throw new OperatorWalletSigningError("unsupported signing operation type");
	}
}