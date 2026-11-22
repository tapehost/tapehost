package deployer

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"tapeout/apps/shared/env"
)

// DewebPublishLocal runs vendor deweb-publish.sh with CHAIN_ID=1952 against local Anvil.
func DewebPublishLocal(args []string) error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	upstream := filepath.Join(cfg.RepoRoot, "vendor", "tapeout-forge", "tools", "deweb-publish", "deweb-publish.sh")
	if _, err := os.Stat(upstream); err != nil {
		return fmt.Errorf("ABORT: missing %s (run git submodule update --init): %w", upstream, err)
	}

	rpc := env.LocalAnvilRPC()
	if os.Getenv("FORGE_RPC_URL") == "" {
		_ = os.Setenv("FORGE_RPC_URL", rpc)
	}
	pathEnv := os.Getenv("PATH")
	if cfg.FoundryBin != "" {
		pathEnv = pathEnv + string(os.PathListSeparator) + cfg.FoundryBin
	}

	body, err := os.ReadFile(upstream)
	if err != nil {
		return err
	}
	patched := strings.Replace(string(body), "CHAIN_ID=196", "CHAIN_ID=1952", 1)
	wrapper := filepath.Join(filepath.Dir(upstream), ".deweb-publish-1952.sh")
	if err := os.WriteFile(wrapper, []byte(patched), 0o700); err != nil {
		return err
	}

	cmd := exec.Command("bash", append([]string{wrapper}, args...)...)
	cmd.Env = append(os.Environ(), "FORGE_RPC_URL="+env.LocalAnvilRPC(), "PATH="+pathEnv)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	return cmd.Run()
}