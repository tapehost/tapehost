package foundry

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func Tool(foundryBin, name string) (string, error) {
	if foundryBin != "" {
		p := filepath.Join(foundryBin, name)
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			return p, nil
		}
	}
	p, err := exec.LookPath(name)
	if err != nil {
		return "", fmt.Errorf("%s not found (install Foundry or set FOUNDRY_BIN): %w", name, err)
	}
	return p, nil
}

func CastOutput(bin, rpcURL string, args ...string) (string, error) {
	cast, err := Tool(bin, "cast")
	if err != nil {
		return "", err
	}
	full := append([]string{}, args...)
	if rpcURL != "" {
		full = append(full, "--rpc-url", rpcURL)
	}
	cmd := exec.Command(cast, full...)
	cmd.Env = os.Environ()
	out, err := cmd.CombinedOutput()
	s := strings.TrimSpace(string(out))
	if err != nil {
		if s != "" {
			return s, fmt.Errorf("cast %v: %w: %s", args, err, s)
		}
		return "", fmt.Errorf("cast %v: %w", args, err)
	}
	return s, nil
}

func CastRPC(bin, rpcURL, method string, params ...string) error {
	args := append([]string{"rpc", method}, params...)
	_, err := CastOutput(bin, rpcURL, args...)
	return err
}

func CastSend(bin, rpcURL, from, contract, sig, valueWei string, callArgs ...string) error {
	args := []string{"send", "--from", from, "--unlocked", contract, sig}
	args = append(args, callArgs...)
	if valueWei != "" {
		args = append(args, "--value", valueWei)
	}
	_, err := CastOutput(bin, rpcURL, args...)
	return err
}

func RunAnvil(bin string, args ...string) error {
	anvil, err := Tool(bin, "anvil")
	if err != nil {
		return err
	}
	cmd := exec.Command(anvil, args...)
	cmd.Env = os.Environ()
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	return cmd.Run()
}