package main

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

func runDeployTestnet() error {
	cfg, err := loadEnv()
	if err != nil {
		return err
	}
	pk, err := testnetPrivateKey(cfg.RepoRoot)
	if err != nil {
		return err
	}

	chainID, err := castOutput(cfg.FoundryBin, cfg.XLayerTestnetRPC, "chain-id")
	if err != nil {
		return fmt.Errorf("testnet rpc: %w", err)
	}
	if chainID != strconv.FormatUint(cfg.ChainID, 10) {
		return fmt.Errorf("rpc chain id %s, expected %d", chainID, cfg.ChainID)
	}

	from, err := castOutput(cfg.FoundryBin, "", "wallet", "address", "--private-key", normalizePK(pk))
	if err != nil {
		return fmt.Errorf("wallet: %w", err)
	}
	bal, err := castOutput(cfg.FoundryBin, cfg.XLayerTestnetRPC, "balance", from)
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
				bal, err = castOutput(cfg.FoundryBin, cfg.XLayerTestnetRPC, "balance", from)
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

	forge, err := foundryTool(cfg.FoundryBin, "forge")
	if err != nil {
		return err
	}
	cmd := exec.Command(forge, "script", "script/DeployTestnet.s.sol:DeployTestnet",
		"--rpc-url", cfg.XLayerTestnetRPC,
		"--private-key", normalizePK(pk),
		"--broadcast",
		"--slow",
		"-vvv",
	)
	cmd.Dir = cfg.RepoRoot
	cmd.Env = os.Environ()
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("forge script: %w", err)
	}

	outPath := filepath.Join(cfg.RepoRoot, "broadcast", "DeployTestnet.s.sol", strconv.FormatUint(cfg.ChainID, 10), "run-latest.json")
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
	out := filepath.Join(cfg.RepoRoot, "config", "addresses.testnet.json")
	if err := os.WriteFile(out, data, 0o644); err != nil {
		return err
	}
	fmt.Printf("wrote %s\n", out)
	return nil
}

func normalizePK(pk string) string {
	pk = strings.TrimSpace(pk)
	if strings.HasPrefix(pk, "0x") {
		return pk
	}
	return "0x" + pk
}

func parseDeployBroadcast(path string) (map[string]string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	re := regexp.MustCompile(`"contractName":\s*"TapeoutTestnet(\w+)"[^}]*"contractAddress":\s*"(0x[0-9a-fA-F]{40})"`)
	matches := re.FindAllStringSubmatch(string(data), -1)
	out := map[string]string{}
	keyFor := map[string]string{
		"SiteRegistry": "siteRegistry",
		"Factory":      "factory",
		"Processor":    "processor",
		"Opener":       "opener",
	}
	for _, m := range matches {
		if k, ok := keyFor[m[1]]; ok {
			out[k] = m[2]
		}
	}
	if out["siteRegistry"] == "" || out["opener"] == "" {
		return nil, fmt.Errorf("missing contracts in %s", path)
	}
	return out, nil
}