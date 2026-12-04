package verify

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/ethclient"

	"tapeout/apps/shared/env"
)

// TestnetStack validates Tapehost 1952 addresses from addresses.testnet.json (read-only).
func TestnetStack(args []string) error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	addrs, err := env.LoadTestnetAddresses(cfg.RepoRoot)
	if err != nil {
		return fmt.Errorf("read testnet addresses: %w", err)
	}
	if err := env.ValidateTestnetAddresses(addrs); err != nil {
		return err
	}

	rpc := cfg.XLayerTestnetRPC
	if len(args) > 0 && strings.TrimSpace(args[0]) != "" {
		rpc = strings.TrimSpace(args[0])
	}

	fmt.Println("== verify-testnet-stack ==")
	fmt.Printf("rpc:    %s\n", rpc)
	fmt.Printf("mode:   %s\n", addrs.DeploymentMode)
	fmt.Println()

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	client, err := ethclient.DialContext(ctx, rpc)
	if err != nil {
		return fmt.Errorf("dial rpc: %w", err)
	}
	defer client.Close()

	chainID, err := client.ChainID(ctx)
	if err != nil {
		return err
	}
	if chainID.Uint64() != 1952 {
		return fmt.Errorf("chain id %s, want 1952", chainID.String())
	}

	hasCode := func(label, addr string) error {
		code, err := client.CodeAt(ctx, common.HexToAddress(addr), nil)
		if err != nil {
			return fmt.Errorf("%s: %w", label, err)
		}
		if len(code) == 0 {
			return fmt.Errorf("%s has no code at %s", label, addr)
		}
		fmt.Printf("PASS: %s has code (%d bytes) at %s\n", label, len(code), addr)
		return nil
	}

	for label, addr := range map[string]string{
		"factory":       addrs.Factory,
		"opener":        addrs.Opener,
		"siteRegistry":  addrs.SiteRegistry,
		"domainBinding": addrs.DomainBinding,
		"processor":     addrs.Processor,
	} {
		if err := hasCode(label, addr); err != nil {
			return err
		}
	}
	if strings.TrimSpace(addrs.Transistors) != "" {
		if err := hasCode("transistors", addrs.Transistors); err != nil {
			return err
		}
	}

	if err := checkMainnetPinSeparation(cfg, client, ctx, addrs); err != nil {
		return err
	}

	fmt.Println("\nALL CHECKS PASS")
	return nil
}

func checkMainnetPinSeparation(cfg *env.Config, client *ethclient.Client, ctx context.Context, test env.TestnetAddresses) error {
	main := cfg.Addresses
	pairs := []struct {
		label string
		test  string
		main  string
	}{
		{"siteRegistry", test.SiteRegistry, main.SiteRegistry},
		{"domainBinding", test.DomainBinding, main.DomainBinding},
	}
	for _, p := range pairs {
		if strings.EqualFold(strings.TrimSpace(p.test), strings.TrimSpace(p.main)) {
			return fmt.Errorf("%s: testnet address equals mainnet-fork pin %s (forbidden on public 1952)", p.label, p.main)
		}
	}
	return nil
}