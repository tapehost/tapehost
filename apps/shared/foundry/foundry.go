package foundry

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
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
	args = append(args, "--confirmations", "1")
	out, err := CastOutput(bin, rpcURL, args...)
	return extractCastTxHash(out), err
}

// CastSendWithKeyTx broadcasts with a private key and returns a tx hash when present in cast output.
// Waits for one confirmation and retries on nonce races (common when publishing many chunks).
func CastSendWithKeyTx(bin, rpc, pk, contract, sig, valueWei string, callArgs ...string) (string, error) {
	const maxAttempts = 8
	var lastErr error
	var lastHash string
	for attempt := 0; attempt < maxAttempts; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Duration(attempt) * 2 * time.Second)
		}
		hash, err := castSendWithKeyOnce(bin, rpc, pk, contract, sig, valueWei, callArgs...)
		if err == nil {
			return hash, nil
		}
		lastErr = err
		lastHash = hash
		msg := strings.ToLower(err.Error())
		if !strings.Contains(msg, "nonce too low") &&
			!strings.Contains(msg, "already known") &&
			!strings.Contains(msg, "nonce too high") &&
			!strings.Contains(msg, "replacement transaction underpriced") {
			return hash, err
		}
	}
	if lastHash != "" && lastErr != nil {
		return lastHash, lastErr
	}
	return "", lastErr
}

func castSendWithKeyOnce(bin, rpc, pk, contract, sig, valueWei string, callArgs ...string) (string, error) {
	cast, err := Tool(bin, "cast")
	if err != nil {
		return "", err
	}
	pk = strings.TrimSpace(pk)
	if !strings.HasPrefix(pk, "0x") {
		pk = "0x" + pk
	}
	args := []string{
		"send", "--private-key", pk, "--rpc-url", rpc,
		"--confirmations", "1",
		contract, sig,
	}
	args = append(args, callArgs...)
	if valueWei != "" {
		args = append(args, "--value", valueWei)
	}
	cmd := exec.Command(cast, args...)
	cmd.Env = castSubprocessEnv()
	out, err := cmd.CombinedOutput()
	s := strings.TrimSpace(string(out))
	if err != nil {
		msg := strings.ToLower(s)
		if s != "" {
			// Keep hash only for nonce races where the tx may already be in the mempool.
			if strings.Contains(msg, "nonce too low") ||
				strings.Contains(msg, "already known") ||
				strings.Contains(msg, "nonce too high") ||
				strings.Contains(msg, "replacement transaction underpriced") {
				return extractCastTxHash(s), fmt.Errorf("%s", s)
			}
			return "", fmt.Errorf("%s", s)
		}
		return "", err
	}
	return extractCastTxHash(s), nil
}

func castSubprocessEnv() []string {
	env := os.Environ()
	out := make([]string, 0, len(env))
	for _, e := range env {
		if strings.HasPrefix(e, "CAST_ASYNC=") {
			continue
		}
		out = append(out, e)
	}
	return out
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