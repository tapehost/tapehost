import type { DewebPublishSnapshot } from "@savvie/server/db/schema/deployment";
import type { DewebPublishResult } from "./types";

export const dewebPublishSnapshot = (
	result: DewebPublishResult,
): DewebPublishSnapshot => {
	if (!result.container?.trim()) {
		throw new Error("DeWEB publish missing container");
	}
	if (!result.tokenId?.trim()) {
		throw new Error("DeWEB publish missing tokenId");
	}
	if (!result.processor?.trim()) {
		throw new Error("DeWEB publish missing processor");
	}
	if (!result.siteRegistry?.trim()) {
		throw new Error("DeWEB publish missing siteRegistry");
	}
	return {
		profile: result.profile,
		chainId: result.chainId ?? 1952,
		container: result.container,
		tokenId: result.tokenId,
		processor: result.processor,
		siteRegistry: result.siteRegistry,
		opener: result.opener,
		transactionHashes: result.transactionHashes,
		publishedAt: result.publishedAt ?? new Date().toISOString(),
	};
};