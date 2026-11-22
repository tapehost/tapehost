package localfork

import (
	"fmt"
	"os"

	"tapeout/apps/shared/env"
	"tapeout/apps/shared/foundry"
)

// Start runs Anvil with chain ID 1952 while forking X Layer mainnet (196).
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
	if block := os.Getenv("ANVIL_FORK_BLOCK"); block != "" {
		args = append(args, "--fork-block-number", block)
	}

	fmt.Println("Starting Anvil")
	fmt.Printf("  local chain id:  %d (X Layer Testnet profile)\n", cfg.ChainID)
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