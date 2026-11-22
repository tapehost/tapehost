package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// testnetPrivateKey reads TESTNET_PRIVATE_KEY or testnet-wallet.txt (gitignored) in repo root.
func testnetPrivateKey(repoRoot string) (string, error) {
	if pk := strings.TrimSpace(os.Getenv("TESTNET_PRIVATE_KEY")); pk != "" {
		return pk, nil
	}
	path := filepath.Join(repoRoot, "testnet-wallet.txt")
	data, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("TESTNET_PRIVATE_KEY required (or fund + write %s — see README)", path)
	}
	lines := strings.Split(strings.TrimSpace(string(data)), "\n")
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "0x") && len(line) >= 66 {
			return line, nil
		}
		if !strings.HasPrefix(line, "0x") && len(line) == 64 {
			return "0x" + line, nil
		}
	}
	return "", fmt.Errorf("no private key line in %s", path)
}