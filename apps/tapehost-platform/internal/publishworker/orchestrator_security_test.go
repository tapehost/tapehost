package publishworker

import (
	"testing"

	"tapeout/apps/tapehost-platform/internal/security"
)

func TestPublishRejectsMainnetProfile(t *testing.T) {
	if err := security.ValidatePublishTarget("public-mainnet-196", 196); err == nil {
		t.Fatal("expected mainnet rejection")
	}
	if err := security.ValidatePublishTarget(security.AllowedNetworkProfile, 196); err != security.ErrChainIDMismatch {
		t.Fatalf("got %v", err)
	}
}