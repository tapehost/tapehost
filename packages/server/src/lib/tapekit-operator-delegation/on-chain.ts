import {
	encodeFunctionData,
	getAddress,
	parseEventLogs,
	type Hash,
	type Hex,
	type PublicClient,
	zeroAddress,
} from "viem";
import {
	ERC721_OWNER_OF_ABI,
	TAPEKIT_OPERATOR_DELEGATION_ABI,
} from "../../constants/tapekit-operator-delegation";

export type ParsedOperatorSet = {
	container: Hex;
	operator: Hex;
	setBy: Hex;
	until: number;
};

export function encodeSetOperatorCalldata(params: {
	container: Hex;
	operator: Hex;
	ttlSeconds: bigint;
}): Hex {
	return encodeFunctionData({
		abi: TAPEKIT_OPERATOR_DELEGATION_ABI,
		functionName: "setOperator",
		args: [params.container, params.operator, params.ttlSeconds],
	});
}

export function encodeRevokeOperatorCalldata(params: {
	container: Hex;
}): Hex {
	return encodeFunctionData({
		abi: TAPEKIT_OPERATOR_DELEGATION_ABI,
		functionName: "setOperator",
		args: [params.container, zeroAddress, 0n],
	});
}

export async function readNftHolder(params: {
	client: PublicClient;
	processor: Hex;
	tokenId: bigint;
}): Promise<Hex> {
	const owner = await params.client.readContract({
		address: params.processor,
		abi: ERC721_OWNER_OF_ABI,
		functionName: "ownerOf",
		args: [params.tokenId],
	});
	return getAddress(owner);
}

function parseOperatorSetLogs(
	logs: Parameters<typeof parseEventLogs>[0]["logs"],
): ParsedOperatorSet | null {
	const events = parseEventLogs({
		abi: TAPEKIT_OPERATOR_DELEGATION_ABI,
		logs,
		eventName: "OperatorSet",
	});
	const last = events[events.length - 1];
	if (!last) {
		return null;
	}
	const args = last.args;
	return {
		container: getAddress(args.container),
		operator: getAddress(args.operator),
		setBy: getAddress(args.setBy ?? zeroAddress),
		until: Number(args.until),
	};
}

export async function parseOperatorSetFromTransaction(params: {
	client: PublicClient;
	txHash: Hash;
	siteRegistry: Hex;
}): Promise<ParsedOperatorSet | null> {
	const receipt = await params.client.getTransactionReceipt({
		hash: params.txHash,
	});
	if (receipt.status !== "success") {
		throw new Error("transaction reverted");
	}
	const matching = receipt.logs.filter(
		(log) => log.address.toLowerCase() === params.siteRegistry.toLowerCase(),
	);
	return parseOperatorSetLogs(matching);
}

export async function fetchLatestOperatorSetOnChain(params: {
	client: PublicClient;
	siteRegistry: Hex;
	container: Hex;
	fromBlock?: bigint;
}): Promise<ParsedOperatorSet | null> {
	const fromBlock = params.fromBlock ?? 0n;
	const logs = await params.client.getContractEvents({
		address: params.siteRegistry,
		abi: TAPEKIT_OPERATOR_DELEGATION_ABI,
		eventName: "OperatorSet",
		args: {
			container: params.container,
		},
		fromBlock,
		toBlock: "latest",
	});
	if (logs.length === 0) {
		return null;
	}
	const latest = logs[logs.length - 1];
	const args = latest.args;
	if (!args?.container || args.operator === undefined || args.until === undefined) {
		return null;
	}
	return {
		container: getAddress(args.container),
		operator: getAddress(args.operator),
		setBy: getAddress(args.setBy ?? zeroAddress),
		until: Number(args.until),
	};
}

export function isOperatorActiveOnChain(params: {
	parsed: ParsedOperatorSet;
	expectedOperator: Hex;
	nowSeconds: number;
}): boolean {
	if (params.parsed.operator.toLowerCase() !== params.expectedOperator.toLowerCase()) {
		return false;
	}
	if (params.parsed.operator === zeroAddress) {
		return false;
	}
	if (params.parsed.until <= params.nowSeconds) {
		return false;
	}
	return true;
}