import type {
	DewebPublishSnapshot,
	DewebTapeBindingSnapshot,
	DewebTapeBindingStatus,
} from "../../db/schema/deployment";
import {
	assertChainMatchesNetwork,
	isDeWebNetworkProfile,
	isLocalForkProfile,
	isOperatorMainnetForkProfile,
	resolveDeWebNetworkProfile,
	type DeWebNetworkProfile,
} from "./network";

export const DEWEB_PUBLISH_SCHEMA_VERSION = 2 as const;

export type LegacyTapeBinding = {
	status?: DewebTapeBindingStatus;
	domainBinding?: string;
	bindTxHash?: string;
	paidUntilUnix?: number;
	error?: string;
	attemptedAt?: string;
} & DewebTapeBindingSnapshot;

const BINDING_VERIFIED_STATUSES: DewebTapeBindingStatus[] = [
	"bound",
	"already_live",
];

function paidUntilIso(unixSeconds: number | undefined): string | undefined {
	if (unixSeconds === undefined || unixSeconds === 0) {
		return undefined;
	}
	return new Date(unixSeconds * 1000).toISOString();
}

export function normalizeTapeBinding(
	raw: LegacyTapeBinding | undefined | null,
): DewebTapeBindingSnapshot | undefined {
	if (!raw) {
		return undefined;
	}
	const bindingStatus =
		raw.bindingStatus ??
		raw.status ??
		("skipped" as DewebTapeBindingStatus);
	const tapeName = raw.tapeName;
	const domainBindingAddress =
		raw.domainBindingAddress ?? raw.domainBinding;
	const bindingTransactionHash =
		raw.bindingTransactionHash ?? raw.bindTxHash;
	const paidUntil =
		raw.paidUntil ??
		(raw.paidUntilUnix !== undefined
			? paidUntilIso(raw.paidUntilUnix)
			: undefined);
	const bindingError = raw.bindingError ?? raw.error;
	const attemptedAt = raw.attemptedAt;
	let bindingVerifiedAt = raw.bindingVerifiedAt;
	if (
		!bindingVerifiedAt &&
		BINDING_VERIFIED_STATUSES.includes(bindingStatus)
	) {
		bindingVerifiedAt = attemptedAt;
	}
	return {
		bindingStatus,
		tapeName,
		domainBindingAddress,
		bindingTransactionHash,
		paidUntil,
		bindingVerifiedAt,
		bindingError,
		cpuIndex: raw.cpuIndex,
		bindMonths: raw.bindMonths,
		bindValueWei: raw.bindValueWei,
		attemptedAt,
	};
}

export function normalizeDewebPublishSnapshot(
	snap: DewebPublishSnapshot | null | undefined,
): DewebPublishSnapshot | null {
	if (!snap) {
		return null;
	}
	const networkProfile = resolveDeWebNetworkProfile(snap);
	const profile = snap.profile;
	if (networkProfile) {
		assertChainMatchesNetwork({
			networkProfile,
			chainId: snap.chainId,
		});
	}
	const tapeBinding = normalizeTapeBinding(snap.tapeBinding);
	const tapeUrlReady =
		snap.tapeUrlReady ??
		(tapeBinding?.bindingStatus === "bound" ||
			tapeBinding?.bindingStatus === "already_live");
	return {
		...snap,
		profile,
		networkProfile: networkProfile ?? snap.networkProfile,
		tapeBinding,
		tapeUrlReady,
		websitePublished: snap.websitePublished ?? Boolean(snap.container),
		schemaVersion: snap.schemaVersion ?? DEWEB_PUBLISH_SCHEMA_VERSION,
	};
}

export type WorkerTapeBindingInput = {
	status: string;
	tapeName?: string;
	cpuIndex?: number;
	domainBinding?: string;
	bindTxHash?: string;
	paidUntilUnix?: number;
	bindMonths?: number;
	bindValueWei?: string;
	error?: string;
	attemptedAt?: string;
};

export function tapeBindingFromWorker(
	raw: WorkerTapeBindingInput,
): DewebTapeBindingSnapshot | undefined {
	return normalizeTapeBinding({
		status: raw.status as DewebTapeBindingStatus,
		tapeName: raw.tapeName,
		cpuIndex: raw.cpuIndex,
		domainBinding: raw.domainBinding,
		bindTxHash: raw.bindTxHash,
		paidUntilUnix: raw.paidUntilUnix,
		bindMonths: raw.bindMonths,
		bindValueWei: raw.bindValueWei,
		error: raw.error,
		attemptedAt: raw.attemptedAt,
	});
}

export function dewebPublishSnapshotFromWorker(input: {
	profile: string;
	chainId?: number;
	container: string;
	tokenId: string;
	processor: string;
	siteRegistry: string;
	factory?: string;
	opener?: string;
	transactionHashes?: string[];
	publishedAt?: string;
	tapeBinding?: WorkerTapeBindingInput;
	tapeUrlReady?: boolean;
}): DewebPublishSnapshot {
	if (!input.container?.trim()) {
		throw new Error("DeWEB publish missing container");
	}
	if (!input.tokenId?.trim()) {
		throw new Error("DeWEB publish missing tokenId");
	}
	if (!input.processor?.trim()) {
		throw new Error("DeWEB publish missing processor");
	}
	if (!input.siteRegistry?.trim()) {
		throw new Error("DeWEB publish missing siteRegistry");
	}
	const networkProfile = isDeWebNetworkProfile(input.profile)
		? input.profile
		: null;
	const chainId = input.chainId ?? 1952;
	if (networkProfile) {
		assertChainMatchesNetwork({ networkProfile, chainId });
	}
	const tapeBinding = input.tapeBinding
		? tapeBindingFromWorker(input.tapeBinding)
		: undefined;
	const tapeUrlReady =
		input.tapeUrlReady ??
		(tapeBinding?.bindingStatus === "bound" ||
			tapeBinding?.bindingStatus === "already_live");
	return {
		schemaVersion: DEWEB_PUBLISH_SCHEMA_VERSION,
		profile: input.profile,
		networkProfile: networkProfile ?? undefined,
		chainId,
		container: input.container,
		tokenId: input.tokenId,
		processor: input.processor,
		siteRegistry: input.siteRegistry,
		factory: input.factory,
		opener: input.opener,
		transactionHashes: input.transactionHashes,
		publishedAt: input.publishedAt ?? new Date().toISOString(),
		tapeBinding,
		tapeUrlReady,
		websitePublished: true,
	};
}

export function bindingRetryAvailable(
	snap: DewebPublishSnapshot | null | undefined,
): boolean {
	if (!snap?.websitePublished) {
		return false;
	}
	if (snap.tapeUrlReady) {
		return false;
	}
	const status = snap.tapeBinding?.bindingStatus;
	return status === "binding_failed" || status === "skipped";
}

export function isTapeUrlReadyForNetwork(
	networkProfile: DeWebNetworkProfile | null,
	snap: DewebPublishSnapshot,
): boolean {
	if (
		isLocalForkProfile(networkProfile) &&
		!isOperatorMainnetForkProfile(networkProfile)
	) {
		return false;
	}
	return snap.tapeUrlReady === true;
}