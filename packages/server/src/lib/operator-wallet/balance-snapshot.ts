import { getAddress } from "viem";
import {
	OPERATOR_NATIVE_SYMBOL,
	resolveOperatorLowBalanceWarningThresholdWei,
	resolveOperatorNetworkName,
} from "../../constants/operator-wallet";
import type { OperatorWalletPublicMetadata } from "./public-metadata";
import type { OperatorWalletCustomerService } from "./customer-service";
import { fetchOperatorWalletBalanceWei } from "./on-chain-balance";

export type OperatorBalanceSnapshotStatus = "ok" | "unavailable";

export type OperatorBalanceSnapshot = {
	operatorAddress: string;
	chainId: number;
	networkName: string;
	nativeSymbol: typeof OPERATOR_NATIVE_SYMBOL;
	/** Confirmed on-chain balance in wei; null when RPC failed (never coerced to zero). */
	balanceWei: string | null;
	lowBalanceWarningWei: string;
	/** null when balance unavailable */
	isLowBalance: boolean | null;
	status: OperatorBalanceSnapshotStatus;
	checkedAt: string;
};

export async function fetchOperatorWalletBalanceSnapshot(
	wallet: Pick<OperatorWalletPublicMetadata, "operatorAddress" | "chainId">,
): Promise<OperatorBalanceSnapshot> {
	const checkedAt = new Date().toISOString();
	const threshold = resolveOperatorLowBalanceWarningThresholdWei();
	const base = {
		operatorAddress: getAddress(wallet.operatorAddress),
		chainId: wallet.chainId,
		networkName: resolveOperatorNetworkName(wallet.chainId),
		nativeSymbol: OPERATOR_NATIVE_SYMBOL,
		lowBalanceWarningWei: threshold.toString(),
		checkedAt,
	};

	try {
		const balanceWei = await fetchOperatorWalletBalanceWei(
			base.operatorAddress,
			base.chainId,
		);
		return {
			...base,
			balanceWei: balanceWei.toString(),
			isLowBalance: balanceWei < threshold,
			status: "ok",
		};
	} catch {
		return {
			...base,
			balanceWei: null,
			isLowBalance: null,
			status: "unavailable",
		};
	}
}

export async function resolveAuthenticatedOperatorBalanceSnapshot(
	customerUserId: string,
	customerService: Pick<
		OperatorWalletCustomerService,
		"getForAuthenticatedCustomer"
	>,
): Promise<OperatorBalanceSnapshot | null> {
	const meta = await customerService.getForAuthenticatedCustomer(customerUserId);
	if (!meta) {
		return null;
	}
	return fetchOperatorWalletBalanceSnapshot(meta);
}