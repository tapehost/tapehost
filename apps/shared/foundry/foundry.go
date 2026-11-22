package foundry

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
)

var castTxHashRE = regexp.MustCompile(`0x[a-fA-F0-9]{64}`)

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
	_, err := CastSendTx(bin, rpcURL, from, contract, sig, valueWei, callArgs...)
	return err
}

// CastSendTx sends a transaction from an unlocked Anvil account and returns a tx hash when present in cast output.
func CastSendTx(bin, rpcURL, from, contract, sig, valueWei string, callArgs ...string) (string, error) {
	args := []string{"send", "--from", from, "--unlocked", contract, sig}
	args = append(args, callArgs...)
	if valueWei != "" {
		args = append(args, "--value", valueWei)
	}
	out, err := CastOutput(bin, rpcURL, args...)
	return extractCastTxHash(out), err
}

// CastSendWithKeyTx broadcasts with a private key and returns a tx hash when present in cast output.
func CastSendWithKeyTx(bin, rpc, pk, contract, sig, valueWei string, callArgs ...string) (string, error) {
	cast, err := Tool(bin, "cast")
	if err != nil {
		return "", err
	}
	pk = strings.TrimSpace(pk)
	if !strings.HasPrefix(pk, "0x") {
		pk = "0x" + pk
	}
	args := []string{"send", "--private-key", pk, "--rpc-url", rpc, contract, sig}
	args = append(args, callArgs...)
	if valueWei != "" {
		args = append(args, "--value", valueWei)
	}
	cmd := exec.Command(cast, args...)
	cmd.Env = os.Environ()
	out, err := cmd.CombinedOutput()
	s := strings.TrimSpace(string(out))
	if err != nil {
		if s != "" {
			return extractCastTxHash(s), fmt.Errorf("%s", s)
		}
		return "", err
	}
	return extractCastTxHash(s), nil
}

func extractCastTxHash(output string) string {
	all := castTxHashRE.FindAllString(output, -1)
	if len(all) == 0 {
		return ""
	}
	return all[len(all)-1]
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