import { createPublicClient, http, type Chain, type PublicClient } from "viem";
import { TAPEHOST_TAPEKIT_OPERATOR_RPC_ENV } from "../../constants/tapekit-operator-delegation";
import {
	type DeployableDeWebNetworkProfile,
	isOperatorMainnet196Profile,
} from "../deweb-publish/network";
import { normalizeDeploymentNetworkProfile } from "../deweb-publish/deployment-networks";

const XLAYER_TESTNET_RPC =
	process.env.X_LAYER_TESTNET_RPC?.trim() ??
	"https://testrpc.xlayer.tech/terigon";

const XLAYER_MAINNET_RPC =
	process.env.X_LAYER_MAINNET_RPC?.trim() ?? "https://rpc.xlayer.tech";

function chainDefinition(chainId: number): Chain {
	return {
		id: chainId,
		name: chainId === 196 ? "X Layer" : "X Layer Testnet",
		nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
		rpcUrls: {
			default: {
				http: [
					chainId === 196 ? XLAYER_MAINNET_RPC : XLAYER_TESTNET_RPC,
				],
			},
		},
	} as Chain;
}

export function resolveRpcUrlForNetworkProfile(
	profile: DeployableDeWebNetworkProfile | string | null | undefined,
	chainId: number,
): string {
	const normalized = normalizeDeploymentNetworkProfile(profile);
	const override = process.env[TAPEHOST_TAPEKIT_OPERATOR_RPC_ENV]?.trim();
	if (override && normalized === "operator-testnet-1952") {
		return override;
	}
	if (isOperatorMainnet196Profile(normalized)) {
		return XLAYER_MAINNET_RPC;
	}
	return resolveTapekitOperatorRpcUrl(chainId);
}

export function resolveTapekitOperatorRpcUrl(chainId: number): string {
	const override = process.env[TAPEHOST_TAPEKIT_OPERATOR_RPC_ENV]?.trim();
	if (override) {
		return override;
	}
	if (chainId === 196) {
		return XLAYER_MAINNET_RPC;
	}
	if (chainId === 1952) {
		return XLAYER_TESTNET_RPC;
	}
	throw new Error(`no default TapeKit RPC configured for chain ${chainId}`);
}

const TAPEKIT_RPC_TIMEOUT_MS = Number(
	process.env.TAPEHOST_TAPEKIT_RPC_TIMEOUT_MS ?? "12_000",
);

export function createTapekitPublicClient(chainId: number): PublicClient {
	const rpc = resolveTapekitOperatorRpcUrl(chainId);
	return createPublicClient({
		chain: chainDefinition(chainId),
		transport: http(rpc, { timeout: TAPEKIT_RPC_TIMEOUT_MS }),
	});
}

export function createTapekitPublicClientForProfile(
	profile: DeployableDeWebNetworkProfile | string | null | undefined,
	chainId: number,
): PublicClient {
	const rpc = resolveRpcUrlForNetworkProfile(profile, chainId);
	return createPublicClient({
		chain: chainDefinition(chainId),
		transport: http(rpc, { timeout: TAPEKIT_RPC_TIMEOUT_MS }),
	});
}