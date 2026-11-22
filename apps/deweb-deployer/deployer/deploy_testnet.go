package deployer

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strconv"
	"time"

	"tapeout/apps/shared/env"
	"tapeout/apps/shared/foundry"
	"tapeout/apps/shared/paths"
)

// DeployTestnet broadcasts the minimal harness to public X Layer testnet (1952).
func DeployTestnet() error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	pk, err := env.TestnetPrivateKey(cfg.RepoRoot)
	if err != nil {
		return err
	}

	chainID, err := foundry.CastOutput(cfg.FoundryBin, cfg.XLayerTestnetRPC, "chain-id")
	if err != nil {
		return fmt.Errorf("testnet rpc: %w", err)
	}
	if chainID != strconv.FormatUint(cfg.ChainID, 10) {
		return fmt.Errorf("rpc chain id %s, expected %d", chainID, cfg.ChainID)
	}

	from, err := foundry.CastOutput(cfg.FoundryBin, "", "wallet", "address", "--private-key", normalizePK(pk))
	if err != nil {
		return fmt.Errorf("wallet: %w", err)
	}
	bal, err := foundry.CastOutput(cfg.FoundryBin, cfg.XLayerTestnetRPC, "balance", from)
	if err != nil {
		return err
	}
	fmt.Printf("deployer: %s\nbalance:  %s wei\n", from, bal)
	if bal == "0" {
		waitSec := 0
		if s := os.Getenv("WAIT_FOR_FUNDS_SEC"); s != "" {
			waitSec, _ = strconv.Atoi(s)
		}
		if waitSec > 0 {
			fmt.Printf("waiting up to %ds for faucet funds — https://web3.okx.com/xlayer/faucet\n", waitSec)
			deadline := time.Now().Add(time.Duration(waitSec) * time.Second)
			for time.Now().Before(deadline) {
				time.Sleep(10 * time.Second)
				bal, err = foundry.CastOutput(cfg.FoundryBin, cfg.XLayerTestnetRPC, "balance", from)
				if err != nil {
					return err
				}
				if bal != "0" {
					fmt.Printf("funded: %s wei\n", bal)
					break
				}
			}
		}
		if bal == "0" {
			return fmt.Errorf("deployer has 0 balance — send testnet OKB to %s (faucet: https://web3.okx.com/xlayer/faucet)", from)
		}
	}

	forge, err := foundry.Tool(cfg.FoundryBin, "forge")
	if err != nil {
		return err
	}
	contractsRoot := paths.TestnetContractsDir(cfg.RepoRoot)
	cmd := exec.Command(forge, "script", "script/DeployTestnet.s.sol:DeployTestnet",
		"--rpc-url", cfg.XLayerTestnetRPC,
		"--private-key", normalizePK(pk),
		"--broadcast",
		"--slow",
		"-vvv",
	)
	cmd.Dir = contractsRoot
	cmd.Env = os.Environ()
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("forge script: %w", err)
	}

	outPath := paths.DeployBroadcast(cfg.RepoRoot, cfg.ChainID)
	addrs, err := parseDeployBroadcast(outPath)
	if err != nil {
		return fmt.Errorf("parse broadcast (check logs above for addresses): %w", err)
	}

	doc := map[string]string{
		"description":    "Minimal DeWEB harness on X Layer testnet 1952 (not TapeOut production).",
		"factory":        addrs["factory"],
		"opener":         addrs["opener"],
		"siteRegistry":   addrs["siteRegistry"],
		"domainBinding":  "0x0000000000000000000000000000000000000000",
		"processor":      addrs["processor"],
		"deployer":       from,
		"deployedAt":     outPath,
		"deploymentMode": "testnet-minimal",
	}
	data, _ := json.MarshalIndent(doc, "", "  ")
	out := paths.TestnetAddressesJSON(cfg.RepoRoot)
	if err := os.WriteFile(out, data, 0o644); err != nil {
		return err
	}
	fmt.Printf("wrote %s\n", out)
	return nil
}