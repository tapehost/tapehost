package publish

import (
	"context"
	"testing"
)

func TestOperatorNonceTrackerAdvancesAfterFirstAcquire(t *testing.T) {
	tracker := &operatorNonceTracker{}
	tracker.next = uint64Ptr(9)

	n, err := tracker.acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if n != 9 {
		t.Fatalf("expected nonce 9, got %d", n)
	}
	n2, err := tracker.acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if n2 != 10 {
		t.Fatalf("expected nonce 10 after first use, got %d", n2)
	}
}

func TestOperatorNonceTrackerCommitAfterBroadcast(t *testing.T) {
	tracker := &operatorNonceTracker{}
	tracker.next = uint64Ptr(8)

	tracker.commitAfterBroadcast(8)

	n, err := tracker.acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if n != 9 {
		t.Fatalf("expected nonce 9 after commit of 8, got %d", n)
	}
}

func uint64Ptr(v uint64) *uint64 {
	return &v
}