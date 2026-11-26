package publish

import (
	"errors"
	"testing"
)

func TestValidateOperatorDelegatedRequiresMetadata(t *testing.T) {
	req := PublishRequest{
		Profile:          ProfileOperatorDelegatedFork,
		ArtifactDir:      t.TempDir(),
		Container:        "0x0000000000000000000000000000000000000001",
		Processor:        "0x0000000000000000000000000000000000000002",
		TokenID:          "1",
		SiteRegistry:     "0x0000000000000000000000000000000000000003",
		OperatorAddress:  "0x0000000000000000000000000000000000000004",
		OperatorWalletID: "w1",
		ApplicationID:    "app1",
		QueueID:          "q1",
	}
	if err := validateRequest(&req); err != nil {
		t.Fatal(err)
	}
}

func TestValidateOperatorDelegatedRejectsPrivateKey(t *testing.T) {
	req := PublishRequest{
		Profile:          ProfileOperatorDelegatedFork,
		ArtifactDir:      t.TempDir(),
		Container:        "0x0000000000000000000000000000000000000001",
		Processor:        "0x0000000000000000000000000000000000000002",
		TokenID:          "1",
		PrivateKey:       "0xabc",
		OperatorAddress:  "0x0000000000000000000000000000000000000004",
		OperatorWalletID: "w1",
		ApplicationID:    "app1",
		QueueID:          "q1",
	}
	if err := validateRequest(&req); !errors.Is(err, ErrSharedKeyForbidden) {
		t.Fatalf("want ErrSharedKeyForbidden, got %v", err)
	}
}

func TestOperatorPublishLockDoesNotDeadlockAcrossSequentialCalls(t *testing.T) {
	op := "0x00000000000000000000000000000000000000aa"
	if err := withOperatorPublishLock(op, func() error { return nil }); err != nil {
		t.Fatal(err)
	}
	if err := withOperatorPublishLock(op, func() error { return nil }); err != nil {
		t.Fatal(err)
	}
}