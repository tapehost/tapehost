import { createPublicClient, http, parseAbi } from "viem";
import { domainBindingProtocolFeeWei } from "../../constants/deployment-gas";
import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";
import { isOperatorMainnet196Profile } from "../deweb-publish/network";
import { resolveTapekitAddressesForProfile } from "./tapekit-addresses";

const DOMAIN_BINDING_ABI = parseAbi(["function monthlyFee() view returns (uint256)"]);

export async function resolveProtocolFeeWeiForProfile(
	profile: DeployableDeWebNetworkProfile,
	chainId: number,
): Promise<bigint> {
	const addrs = resolveTapekitAddressesForProfile(profile);
	if (!addrs?.domainBinding) {
		return domainBindingProtocolFeeWei();
	}
	if (isOperatorMainnet196Profile(profile) && chainId === 196) {
		const rpc =
			process.env.X_LAYER_MAINNET_RPC?.trim() ?? "https://rpc.xlayer.tech";
		const client = createPublicClient({ transport: http(rpc) });
		return client.readContract({
			address: addrs.domainBinding as `0x${string}`,
			abi: DOMAIN_BINDING_ABI,
			functionName: "monthlyFee",
		});
	}
	if (profile === "operator-testnet-1952" && chainId === 1952) {
		const rpc =
			process.env.X_LAYER_TESTNET_RPC?.trim() ??
			"https://xlayertestrpc.okx.com/terigon";
		const client = createPublicClient({ transport: http(rpc) });
		return client.readContract({
			address: addrs.domainBinding as `0x${string}`,
			abi: DOMAIN_BINDING_ABI,
			functionName: "monthlyFee",
		});
	}
	return domainBindingProtocolFeeWei();
}