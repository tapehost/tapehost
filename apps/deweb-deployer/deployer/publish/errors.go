package publish

import (
	"errors"
	"fmt"
	"strings"
)

var (
	ErrInvalidProfile       = errors.New("publish: invalid network profile")
	ErrSharedKeyForbidden   = errors.New("publish: shared testnet private key disabled when operator publishing is enabled")
	ErrOperatorSigningFailed = errors.New("publish: operator signing failed")
	ErrInsufficientOperatorGas = errors.New("publish: insufficient operator OKB balance for gas")
	ErrOperatorReuseRequired = errors.New("publish: operator publishing requires existing container (processor, tokenId, container, siteRegistry)")
	ErrOperatorPublishMeta   = errors.New("publish: missing operator publish metadata")
	ErrProfileMismatch      = errors.New("publish: request fields incompatible with network profile")
	ErrPolicyMismatch       = errors.New("publish: container policy incompatible with network profile")
	ErrArtifactRoot         = errors.New("publish: invalid artifact directory")
	ErrPathTraversal        = errors.New("publish: path escapes artifact root")
	ErrSymlink              = errors.New("publish: symlinks are not allowed")
	ErrFileTooLarge         = errors.New("publish: file exceeds contract size limit")
	ErrChainIDMismatch      = errors.New("publish: rpc chain id mismatch")
	ErrNoFilesPublished     = errors.New("publish: no files were published")
)

// PartialPublishError is returned when some files were published before a failure.
type PartialPublishError struct {
	Result PublishResult
	Cause  error
}

func isBroadcastIndexerLag(err error) bool {
	if err == nil {
		return false
	}
	s := strings.ToLower(err.Error())
	return strings.Contains(s, "broadcast ok") ||
		strings.Contains(s, "indexer lag") ||
		strings.Contains(s, "not mined within")
}

func (e *PartialPublishError) Error() string {
	n := len(e.Result.Files)
	published := 0
	for _, f := range e.Result.Files {
		if f.Verified || (f.TxHash != "" && f.PublishErr == "") {
			published++
		}
	}
	if isBroadcastIndexerLag(e.Cause) {
		return fmt.Sprintf(
			"publish: upload stalled after %d/%d files on-chain (X Layer RPC receipt/indexer lag — txs were broadcast; mint/open may have succeeded): %v",
			published,
			n,
			e.Cause,
		)
	}
	return fmt.Sprintf("publish: partial failure after %d/%d files: %v", published, n, e.Cause)
}

func (e *PartialPublishError) Unwrap() error { return e.Cause }