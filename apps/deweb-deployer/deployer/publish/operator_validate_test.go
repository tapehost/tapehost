package publish

import (
	"errors"
	"testing"
)

func TestValidateOperatorMainnet196RequiresMetadata(t *testing.T) {
	req := PublishRequest{
		Profile:          ProfileOperatorMainnet196,
		ArtifactDir:      t.TempDir(),
		OperatorAddress:  "0x0000000000000000000000000000000000000004",
		OperatorWalletID: "w1",
		ApplicationID:    "app1",
		QueueID:          "q1",
	}
	if err := validateRequest(&req); err != nil {
		t.Fatal(err)
	}
}

func TestValidateOperatorMainnet196RejectsPrivateKey(t *testing.T) {
	req := PublishRequest{
		Profile:          ProfileOperatorMainnet196,
		ArtifactDir:      t.TempDir(),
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