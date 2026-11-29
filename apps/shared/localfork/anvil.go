package localfork

import (
	"fmt"
	"os"

	"tapeout/apps/shared/env"
	"tapeout/apps/shared/foundry"
)

// Start runs Anvil forking X Layer mainnet (default local chain id 1952; use CHAIN_ID=196 for mainnet-fork deploys).
func Start() error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	if _, err := foundry.Tool(cfg.FoundryBin, "anvil"); err != nil {
		fmt.Fprintln(os.Stderr, "ABORT:", err)
		fmt.Fprintln(os.Stderr, "Install Foundry only with your approval — see README.md")
		return err
	}

	host := cfg.AnvilHost
	port := cfg.AnvilPort
	listen := fmt.Sprintf("http://%s:%d", host, port)

	args := []string{
		"--chain-id", fmt.Sprintf("%d", cfg.ChainID),
		"--fork-url", cfg.AnvilForkURL,
		"--host", host,
		"--port", fmt.Sprintf("%d", port),
	}
	if cfg.ChainID == 196 {
		args = append(args, "--optimism")
	}
	if block := os.Getenv("ANVIL_FORK_BLOCK"); block != "" {
		args = append(args, "--fork-block-number", block)
	}

	profile := "X Layer testnet harness (chain 1952)"
	if cfg.ChainID == 196 {
		profile = "X Layer mainnet fork (Tapehost Mainnet deploys)"
	}
	fmt.Println("Starting Anvil")
	fmt.Printf("  local chain id:  %d (%s)\n", cfg.ChainID, profile)
	fmt.Printf("  fork URL:        %s (X Layer mainnet)\n", cfg.AnvilForkURL)
	fmt.Printf("  listen:          %s\n", listen)
	fmt.Println()
	fmt.Println("Forking will fetch chain data from the fork URL. Stop with Ctrl+C.")
	fmt.Println("Default Anvil accounts are prefunded — no real or testnet OKB required.")
	fmt.Println("After start, run:")
	fmt.Printf("  VERIFY_TARGET=local-fork FORGE_RPC_URL=%s go run ./apps/shared/cmd/tapeout verify-env --rpc %s\n", listen, listen)
	fmt.Println()

	return foundry.RunAnvil(cfg.FoundryBin, args...)
}