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

// DeployTestnet broadcasts the TapeKit-compatible testnet stack to public X Layer (1952).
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

	if addrs["processor"] == "" {
		return fmt.Errorf("broadcast missing processor")
	}
	mode := "tapekit-testnet-1952"
	if addrs["transistors"] != "" {
		mode = "tapekit-l2-parity-1952"
	}
	tapeAddrs := env.TestnetAddresses{
		DeploymentMode: mode,
		ChainID:        cfg.ChainID,
		Factory:        addrs["factory"],
		Opener:         addrs["opener"],
		SiteRegistry:   addrs["siteRegistry"],
		DomainBinding:  addrs["domainBinding"],
		Processor:      addrs["processor"],
		Transistors:    addrs["transistors"],
		Deployer:       from,
		DeployedAt:     outPath,
	}
	if err := env.ValidateTestnetAddresses(tapeAddrs); err != nil {
		return fmt.Errorf("deployed stack validation: %w", err)
	}
	type addrFile struct {
		env.TestnetAddresses
		Description string `json:"description"`
	}
	doc := addrFile{
		TestnetAddresses: tapeAddrs,
		Description:      "TapeKit L2 fee-parity DeWEB stack on X Layer testnet 1952 (operator publish matches mainnet steps).",
	}
	data, _ := json.MarshalIndent(doc, "", "  ")
	out := paths.TestnetAddressesJSON(cfg.RepoRoot)
	if err := os.WriteFile(out, data, 0o644); err != nil {
		return err
	}
	fmt.Printf("wrote %s\n", out)
	return nil
}