import { createPublicClient, http, parseAbi } from "viem";
import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";
import { isOperatorMainnet196Profile } from "../deweb-publish/network";
import { resolveTapekitAddressesForProfile } from "./tapekit-addresses";

const TAPEOUT_MIN_NAND = 3n;

const TRANSISTOR_ABI = parseAbi([
	"function mintPrice() view returns (uint256)",
	"function protocolFee() view returns (uint256)",
]);

const PROCESSOR_ABI = parseAbi(["function TAPEOUT_FEE() view returns (uint256)"]);

const OPENER_ABI = parseAbi([
	"function FEE() view returns (uint256)",
	"function OPEN_FEE() view returns (uint256)",
]);

export type PublishNativeFeeBreakdown = {
	transistorMintWei: bigint;
	tapeoutFeeWei: bigint;
	openFeeWei: bigint;
	totalProvisionWei: bigint;
};

function rpcForProfile(profile: DeployableDeWebNetworkProfile): string {
	if (isOperatorMainnet196Profile(profile)) {
		return (
			process.env.X_LAYER_MAINNET_RPC?.trim() ?? "https://rpc.xlayer.tech"
		);
	}
	if (profile === "operator-testnet-1952") {
		return (
			process.env.X_LAYER_TESTNET_RPC?.trim() ??
			"https://xlayertestrpc.okx.com/terigon"
		);
	}
	throw new Error(`unsupported profile for native fee reads: ${profile}`);
}

async function readOpenFeeWei(
	client: ReturnType<typeof createPublicClient>,
	opener: `0x${string}`,
): Promise<bigint> {
	try {
		return await client.readContract({
			address: opener,
			abi: OPENER_ABI,
			functionName: "FEE",
		});
	} catch {
		return client.readContract({
			address: opener,
			abi: OPENER_ABI,
			functionName: "OPEN_FEE",
		});
	}
}

export async function resolveNewContainerNativeFeesWei(input: {
	profile: DeployableDeWebNetworkProfile;
	chainId: number;
	repoRoot?: string;
}): Promise<PublishNativeFeeBreakdown | null> {
	const isTestnetOp = input.profile === "operator-testnet-1952";
	if (!isOperatorMainnet196Profile(input.profile) && !isTestnetOp) {
		return null;
	}
	const addrs = resolveTapekitAddressesForProfile(
		input.profile,
		input.repoRoot,
	);
	if (!addrs?.processor || !addrs.opener) {
		return null;
	}

	const client = createPublicClient({
		transport: http(rpcForProfile(input.profile)),
	});
	const processor = addrs.processor as `0x${string}`;
	const opener = addrs.opener as `0x${string}`;

	let transistorsAddr: `0x${string}` | undefined;
	if (addrs.transistors?.trim()) {
		transistorsAddr = addrs.transistors as `0x${string}`;
	} else if (isOperatorMainnet196Profile(input.profile)) {
		transistorsAddr = (await client.readContract({
			address: processor,
			abi: parseAbi(["function transistors() view returns (address)"]),
			functionName: "transistors",
		})) as `0x${string}`;
	}

	let transistorMintWei = 0n;
	if (transistorsAddr) {
		const [mintPrice, protocolFee] = await Promise.all([
			client.readContract({
				address: transistorsAddr,
				abi: TRANSISTOR_ABI,
				functionName: "mintPrice",
			}),
			client.readContract({
				address: transistorsAddr,
				abi: TRANSISTOR_ABI,
				functionName: "protocolFee",
			}),
		]);
		transistorMintWei = mintPrice * TAPEOUT_MIN_NAND + protocolFee;
	}

	const [tapeoutFeeWei, openFeeWei] = await Promise.all([
		client.readContract({
			address: processor,
			abi: PROCESSOR_ABI,
			functionName: "TAPEOUT_FEE",
		}),
		readOpenFeeWei(client, opener),
	]);

	const totalProvisionWei = transistorMintWei + tapeoutFeeWei + openFeeWei;
	return {
		transistorMintWei,
		tapeoutFeeWei,
		openFeeWei,
		totalProvisionWei,
	};
}