package env

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"tapeout/apps/shared/paths"
)

// TestnetAddresses is the Tapehost 1952 stack (addresses.testnet.json).
type TestnetAddresses struct {
	DeploymentMode string   `json:"deploymentMode"`
	ChainID        uint64   `json:"chainId"`
	Factory        string   `json:"factory"`
	Opener         string   `json:"opener"`
	SiteRegistry   string   `json:"siteRegistry"`
	DomainBinding  string   `json:"domainBinding"`
	Processor      string   `json:"processor"`
	Transistors    string   `json:"transistors,omitempty"`
	Deployer       string   `json:"deployer,omitempty"`
	DeployedAt     string   `json:"deployedAt,omitempty"`
	DeployTxHashes []string `json:"deployTxHashes,omitempty"`
}

// LoadTestnetAddresses reads apps/testnet-contracts/config/addresses.testnet.json.
func LoadTestnetAddresses(repoRoot string) (TestnetAddresses, error) {
	data, err := os.ReadFile(paths.TestnetAddressesJSON(repoRoot))
	if err != nil {
		return TestnetAddresses{}, err
	}
	var out TestnetAddresses
	if err := json.Unmarshal(data, &out); err != nil {
		return TestnetAddresses{}, err
	}
	return out, nil
}

// ValidateTestnetAddresses ensures the documented stack is configured for 1952 checks.
func ValidateTestnetAddresses(a TestnetAddresses) error {
	wantChain := uint64(1952)
	if a.ChainID != 0 && a.ChainID != wantChain {
		return fmt.Errorf("testnet chainId %d, want %d", a.ChainID, wantChain)
	}
	check := func(label, addr string) error {
		addr = strings.TrimSpace(addr)
		if addr == "" || strings.EqualFold(addr, "0x0000000000000000000000000000000000000000") {
			return fmt.Errorf("%s address missing or zero", label)
		}
		return nil
	}
	if mode := strings.ToLower(strings.TrimSpace(a.DeploymentMode)); strings.Contains(mode, "tapekit-l2") ||
		strings.Contains(mode, "parity") {
		if err := check("transistors", a.Transistors); err != nil {
			return err
		}
	}
	for label, addr := range map[string]string{
		"factory":       a.Factory,
		"opener":        a.Opener,
		"siteRegistry":  a.SiteRegistry,
		"domainBinding": a.DomainBinding,
		"processor":     a.Processor,
	} {
		if err := check(label, addr); err != nil {
			return err
		}
	}
	if strings.Contains(strings.ToLower(a.DeploymentMode), "mainnet") {
		return fmt.Errorf("deploymentMode must not reference mainnet pins on public testnet")
	}
	return nil
}

// TestnetAddressesPath returns the absolute path for tooling.
func TestnetAddressesPath(repoRoot string) string {
	return paths.TestnetAddressesJSON(repoRoot)
}