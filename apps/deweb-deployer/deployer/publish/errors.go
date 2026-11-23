package publish

import (
	"errors"
	"fmt"
)

var (
	ErrInvalidProfile       = errors.New("publish: invalid network profile")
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

func (e *PartialPublishError) Error() string {
	n := len(e.Result.Files)
	published := 0
	for _, f := range e.Result.Files {
		if f.TxHash != "" && f.PublishErr == "" {
			published++
		}
	}
	return fmt.Sprintf("publish: partial failure after %d/%d files: %v", published, n, e.Cause)
}

func (e *PartialPublishError) Unwrap() error { return e.Cause }