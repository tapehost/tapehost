/** Matches `publish.TestnetHarnessChunkBytes` (TapeKit SiteRegistry chunk limit on 1952). */
export const DEWEB_PUBLISH_CHUNK_BYTES = 24_000;

/** Default one-month DomainBinding fee on Tapehost testnet (100_000_000_000_000 wei). */
export const DEWEB_DOMAIN_BINDING_MONTHLY_FEE_WEI = 100_000_000_000_000n;

export const DEWEB_DOMAIN_BINDING_DEFAULT_MONTHS = 1;

export const TAPEHOST_OPERATOR_DEPLOY_GAS_RECOMMEND_MULTIPLIER_BPS_ENV =
	"TAPEHOST_OPERATOR_DEPLOY_GAS_RECOMMEND_MULTIPLIER_BPS";

const DEFAULT_RECOMMEND_MULTIPLIER_BPS = 20_000n;

/** Conservative gas units per on-chain step (calibrated profile, not per-tx `estimateGas`). */
export const DEPLOYMENT_GAS_PROFILE = {
	mint: 280_000n,
	open: 420_000n,
	putFileChunk: 520_000n,
	putFileSingle: 650_000n,
	setFallback: 150_000n,
	domainBind: 380_000n,
} as const;

export function resolveDeploymentGasRecommendMultiplierBps(): bigint {
	const raw =
		process.env[TAPEHOST_OPERATOR_DEPLOY_GAS_RECOMMEND_MULTIPLIER_BPS_ENV]?.trim();
	if (!raw) {
		return DEFAULT_RECOMMEND_MULTIPLIER_BPS;
	}
	try {
		const parsed = BigInt(raw);
		if (parsed < 10_000n) {
			return DEFAULT_RECOMMEND_MULTIPLIER_BPS;
		}
		return parsed;
	} catch {
		return DEFAULT_RECOMMEND_MULTIPLIER_BPS;
	}
}

export function chunkCountForPublishBytes(
	sizeBytes: number,
	chunkBytes: number = DEWEB_PUBLISH_CHUNK_BYTES,
): number {
	if (sizeBytes <= 0) {
		return 1;
	}
	return Math.ceil(sizeBytes / chunkBytes);
}

export function domainBindingProtocolFeeWei(
	months: number = DEWEB_DOMAIN_BINDING_DEFAULT_MONTHS,
	monthlyFeeWei: bigint = DEWEB_DOMAIN_BINDING_MONTHLY_FEE_WEI,
): bigint {
	return monthlyFeeWei * BigInt(months);
}