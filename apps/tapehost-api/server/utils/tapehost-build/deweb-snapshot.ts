import type { DewebPublishSnapshot } from "@tapehost/server/db/schema/deployment";
import { dewebPublishSnapshotFromWorker } from "@tapehost/server/lib/deweb-publish/snapshot";
import type { DewebPublishResult } from "./types";

export const dewebPublishSnapshot = (
	result: DewebPublishResult,
): DewebPublishSnapshot =>
	dewebPublishSnapshotFromWorker({
		profile: result.profile,
		chainId: result.chainId ?? 1952,
		container: result.container,
		tokenId: result.tokenId,
		processor: result.processor,
		siteRegistry: result.siteRegistry ?? "",
		factory: result.factory,
		opener: result.opener,
		transactionHashes: result.transactionHashes,
		publishedAt: result.publishedAt,
		tapeBinding: result.tapeBinding
			? {
					status: result.tapeBinding.status,
					tapeName: result.tapeBinding.tapeName,
					cpuIndex: result.tapeBinding.cpuIndex,
					domainBinding: result.tapeBinding.domainBinding,
					bindTxHash: result.tapeBinding.bindTxHash,
					paidUntilUnix: result.tapeBinding.paidUntilUnix,
					bindMonths: result.tapeBinding.bindMonths,
					bindValueWei: result.tapeBinding.bindValueWei,
					error: result.tapeBinding.error,
					attemptedAt: result.tapeBinding.attemptedAt,
				}
			: undefined,
		tapeUrlReady: result.tapeUrlReady,
	});