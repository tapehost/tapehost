import { getAddress } from "viem";
import { createTapekitPublicClientForProfile } from "../tapekit-operator-delegation/chain-client";
import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";

export async function fetchOperatorWalletBalanceWei(
	operatorAddress: string,
	chainId: number,
	networkProfile?: DeployableDeWebNetworkProfile | string | null,
): Promise<bigint> {
	const client = createTapekitPublicClientForProfile(
		networkProfile,
		chainId,
	);
	return client.getBalance({ address: getAddress(operatorAddress) });
}