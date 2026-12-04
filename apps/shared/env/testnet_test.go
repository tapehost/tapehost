package env

import (
	"path/filepath"
	"testing"
)

func TestValidateTestnetAddressesRejectsZeroBinding(t *testing.T) {
	err := ValidateTestnetAddresses(TestnetAddresses{
		DeploymentMode: "tapekit-testnet-1952",
		ChainID:        1952,
		Factory:        "0x1111111111111111111111111111111111111111",
		Opener:         "0x2222222222222222222222222222222222222222",
		SiteRegistry:   "0x3333333333333333333333333333333333333333",
		DomainBinding:  "0x0000000000000000000000000000000000000000",
		Processor:      "0x4444444444444444444444444444444444444444",
	})
	if err == nil {
		t.Fatal("expected error for zero domainBinding")
	}
}

func TestValidateTestnetAddressesAcceptsComplete(t *testing.T) {
	err := ValidateTestnetAddresses(TestnetAddresses{
		DeploymentMode: "tapekit-testnet-1952",
		ChainID:        1952,
		Factory:        "0x1111111111111111111111111111111111111111",
		Opener:         "0x2222222222222222222222222222222222222222",
		SiteRegistry:   "0x3333333333333333333333333333333333333333",
		DomainBinding:  "0x5555555555555555555555555555555555555555",
		Processor:      "0x4444444444444444444444444444444444444444",
	})
	if err != nil {
		t.Fatal(err)
	}
}

func TestValidateTestnetAddressesParityRequiresTransistors(t *testing.T) {
	err := ValidateTestnetAddresses(TestnetAddresses{
		DeploymentMode: "tapekit-l2-parity-1952",
		ChainID:        1952,
		Factory:        "0x1111111111111111111111111111111111111111",
		Opener:         "0x2222222222222222222222222222222222222222",
		SiteRegistry:   "0x3333333333333333333333333333333333333333",
		DomainBinding:  "0x5555555555555555555555555555555555555555",
		Processor:      "0x4444444444444444444444444444444444444444",
	})
	if err == nil {
		t.Fatal("expected error for missing transistors in parity mode")
	}
}

func TestLoadTestnetAddressesMissing(t *testing.T) {
	_, err := LoadTestnetAddresses(filepath.Join(t.TempDir(), "nope"))
	if err == nil {
		t.Fatal("expected error")
	}
}