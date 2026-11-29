import { getAddress } from "viem";
import {
	OPERATOR_NATIVE_SYMBOL,
	resolveOperatorLowBalanceWarningThresholdWei,
	resolveOperatorNetworkName,
} from "../../constants/operator-wallet";
import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";
import {
	NETWORK_PROFILE_CHAIN_ID,
	networkDisplayName,
} from "../deweb-publish/network";
import { normalizeDeploymentNetworkProfile } from "../deweb-publish/deployment-networks";
import type { OperatorWalletPublicMetadata } from "./public-metadata";
import type { OperatorWalletCustomerService } from "./customer-service";
import { fetchOperatorWalletBalanceWei } from "./on-chain-balance";

export type OperatorBalanceSnapshotStatus = "ok" | "unavailable";

export type OperatorBalanceSnapshot = {
	networkProfile?: DeployableDeWebNetworkProfile;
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
	opts?: {
		networkProfile?: DeployableDeWebNetworkProfile | string | null;
	},
): Promise<OperatorBalanceSnapshot> {
	const checkedAt = new Date().toISOString();
	const threshold = resolveOperatorLowBalanceWarningThresholdWei();
	const networkProfile = normalizeDeploymentNetworkProfile(
		opts?.networkProfile,
	);
	const chainId =
		(networkProfile &&
			NETWORK_PROFILE_CHAIN_ID[networkProfile]) ??
		wallet.chainId;
	const base = {
		networkProfile,
		operatorAddress: getAddress(wallet.operatorAddress),
		chainId,
		networkName: networkDisplayName(networkProfile),
		nativeSymbol: OPERATOR_NATIVE_SYMBOL,
		lowBalanceWarningWei: threshold.toString(),
		checkedAt,
	};

	try {
		const balanceWei = await fetchOperatorWalletBalanceWei(
			base.operatorAddress,
			base.chainId,
			networkProfile,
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
	opts?: {
		networkProfile?: DeployableDeWebNetworkProfile | string | null;
	},
): Promise<OperatorBalanceSnapshot | null> {
	const meta = await customerService.getForAuthenticatedCustomer(customerUserId);
	if (!meta) {
		return null;
	}
	return fetchOperatorWalletBalanceSnapshot(meta, opts);
}