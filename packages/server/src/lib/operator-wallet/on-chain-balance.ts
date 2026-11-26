import { getAddress } from "viem";
import { createTapekitPublicClient } from "../tapekit-operator-delegation/chain-client";

export async function fetchOperatorWalletBalanceWei(
	operatorAddress: string,
	chainId: number,
): Promise<bigint> {
	const client = createTapekitPublicClient(chainId);
	return client.getBalance({ address: getAddress(operatorAddress) });
}