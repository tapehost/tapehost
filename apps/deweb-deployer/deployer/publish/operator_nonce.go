package publish

import (
	"context"
	"fmt"
	"strings"
	"sync"

	"tapeout/apps/shared/foundry"
)

type operatorNonceTracker struct {
	mu      sync.Mutex
	bin     string
	rpc     string
	address string
	next    *uint64
}

func newOperatorNonceTracker(bin, rpc, operator string) *operatorNonceTracker {
	return &operatorNonceTracker{bin: bin, rpc: rpc, address: operator}
}

func (t *operatorNonceTracker) acquire(ctx context.Context) (uint64, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.next != nil {
		n := *t.next
		*t.next = n + 1
		return n, nil
	}
	out, err := t.clientCall(ctx, "nonce", t.address)
	if err != nil {
		return 0, err
	}
	n, err := parseUintDecimal(out)
	if err != nil {
		return 0, err
	}
	v := n + 1
	t.next = &v
	return n, nil
}

// commitAfterBroadcast marks nonce as consumed after a tx was accepted by the mempool.
func (t *operatorNonceTracker) commitAfterBroadcast(used uint64) {
	t.mu.Lock()
	defer t.mu.Unlock()
	next := used + 1
	if t.next == nil || *t.next <= used {
		v := next
		t.next = &v
	}
}

func (t *operatorNonceTracker) clientCall(ctx context.Context, args ...string) (string, error) {
	_ = ctx
	return foundry.CastOutput(t.bin, t.rpc, args...)
}

func (t *operatorNonceTracker) resetFromChain(ctx context.Context) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	out, err := t.clientCall(ctx, "nonce", t.address)
	if err != nil {
		return err
	}
	n, err := parseUintDecimal(out)
	if err != nil {
		return err
	}
	v := n
	t.next = &v
	return nil
}

func (t *operatorNonceTracker) noteNonceConflict(ctx context.Context) error {
	return t.resetFromChain(ctx)
}

var operatorPublishLocks sync.Map

func withOperatorPublishLock(operatorAddr string, fn func() error) error {
	if operatorAddr == "" {
		return fmt.Errorf("operator address required for publish lock")
	}
	key := stringsToLower(operatorAddr)
	muIface, _ := operatorPublishLocks.LoadOrStore(key, &sync.Mutex{})
	mu := muIface.(*sync.Mutex)
	mu.Lock()
	defer mu.Unlock()
	return fn()
}

func stringsToLower(s string) string {
	return strings.TrimSpace(strings.ToLower(s))
}