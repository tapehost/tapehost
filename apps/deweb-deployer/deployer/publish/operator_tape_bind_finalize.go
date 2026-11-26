package publish

import (
	"context"
	"strings"
	"time"
)

// operatorFinalizeTapeBinding binds the tape URL in the same publish job when possible.
func operatorFinalizeTapeBinding(
	ctx context.Context,
	read ChainClient,
	txSigner *operatorTxSigner,
	req PublishRequest,
	addrs harnessAddrs,
	res PublishResult,
) PublishResult {
	res = finalizeOperatorTapeBinding(ctx, read, txSigner, req, addrs, res)
	applyTapeUrlReady(&res)
	if res.TapeUrlReady || isZeroAddress(addrs.DomainBinding) || strings.TrimSpace(res.Container) == "" {
		return res
	}

	if !shouldRetryTapeBinding(res) {
		return res
	}

	publishLog("tape URL not ready after upload; waiting for SiteRegistry then retrying bind")
	const pause = 5 * time.Second
	deadline := time.Now().Add(45 * time.Second)
	for time.Now().Before(deadline) {
		if siteReadyForBind(ctx, read, addrs.SiteRegistry, res) {
			retry := res
			retry.PartialFailure = false
			if !publishFilesVerified(retry) {
				retry.Files = []PublishedFile{{Path: "__onchain__", Verified: true}}
			}
			retry = finalizeOperatorTapeBinding(ctx, read, txSigner, req, addrs, retry)
			applyTapeUrlReady(&retry)
			if retry.TapeUrlReady {
				return retry
			}
			return retry
		}
		select {
		case <-ctx.Done():
			return res
		case <-time.After(pause):
		}
	}
	return res
}

func shouldRetryTapeBinding(res PublishResult) bool {
	if res.TapeBinding == nil {
		return true
	}
	switch res.TapeBinding.Status {
	case "binding_failed", "skipped":
		return true
	default:
		return false
	}
}