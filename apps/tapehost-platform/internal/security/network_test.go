package security

import "testing"

func TestMainnetRejected(t *testing.T) {
	if err := ValidateDeploymentNetwork("public-mainnet-196", 196); err == nil {
		t.Fatal("expected mainnet rejection")
	}
}

func TestAllowedTestnet(t *testing.T) {
	if err := ValidateDeploymentNetwork(AllowedNetworkProfile, 1952); err != nil {
		t.Fatal(err)
	}
}

func TestChainMismatch(t *testing.T) {
	if err := ValidateDeploymentNetwork(AllowedNetworkProfile, 196); err != ErrChainIDMismatch {
		t.Fatalf("got %v", err)
	}
}

func TestPublishTargetRequiresTestnetChain(t *testing.T) {
	if err := ValidatePublishTarget(AllowedNetworkProfile, 0); err != ErrChainIDMismatch {
		t.Fatalf("got %v", err)
	}
	if err := ValidatePublishTarget(AllowedNetworkProfile, AllowedChainID); err != nil {
		t.Fatal(err)
	}
}