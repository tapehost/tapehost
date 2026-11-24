package foundry

import (
	"fmt"
	"math/big"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"tapeout/apps/shared/env"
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
	cmd.Env = castSubprocessEnv()
	cmd.Dir = castWorkingDir()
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

func castProgress(format string, args ...any) {
	fmt.Fprintln(os.Stderr, fmt.Sprintf(format, args...))
}

// CastSendWithKeyTx broadcasts with a private key and returns a tx hash when present in cast output.
// Sends async for immediate feedback, polls the receipt with heartbeats, and bumps fees on
// replacement-underpriced / mempool races (common on public testnet RPCs).
func CastSendWithKeyTx(bin, rpc, pk, contract, sig, valueWei string, callArgs ...string) (string, error) {
	const maxAttempts = 10
	var lastErr error
	var lastHash string
	for attempt := 0; attempt < maxAttempts; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Duration(attempt) * time.Second)
		}
		gasPrice, priority, err := feeHints(bin, rpc, attempt)
		if err != nil {
			castProgress("fee hint failed (attempt %d): %v — sending with node defaults", attempt+1, err)
		}
		if attempt > 0 {
			castProgress(
				"retry %s (attempt %d/%d)%s…",
				sig,
				attempt+1,
				maxAttempts,
				feeHintSuffix(gasPrice, priority),
			)
		}
		hash, err := castSendWithKeyAsync(bin, rpc, pk, contract, sig, valueWei, gasPrice, priority, callArgs...)
		if hash != "" {
			lastHash = hash
		}
		if err != nil {
			lastErr = err
			msg := strings.ToLower(err.Error())
			if strings.Contains(msg, "replacement transaction underpriced") ||
				strings.Contains(msg, "already known") ||
				strings.Contains(msg, "nonce too low") ||
				strings.Contains(msg, "nonce too high") {
				castProgress("mempool race on %s: %s — bumping fees / waiting", sig, shortErr(err))
				if lastHash != "" && (strings.Contains(msg, "already known") || strings.Contains(msg, "nonce too low")) {
					if waitErr := waitReceiptWithHeartbeat(bin, rpc, lastHash, 90*time.Second); waitErr == nil {
						return lastHash, nil
					}
				}
				continue
			}
			return hash, err
		}
		if err := waitReceiptWithHeartbeat(bin, rpc, hash, 3*time.Minute); err != nil {
			lastErr = err
			msg := strings.ToLower(err.Error())
			if strings.Contains(msg, "timeout") || strings.Contains(msg, "not mined") {
				castProgress("confirmation slow for %s — retrying with higher fees", hash)
				continue
			}
			return hash, err
		}
		return hash, nil
	}
	if lastHash != "" && lastErr != nil {
		return lastHash, lastErr
	}
	return "", lastErr
}

func feeHintSuffix(gasPrice, priority string) string {
	if gasPrice == "" && priority == "" {
		return ""
	}
	if priority != "" {
		return fmt.Sprintf(" gasPrice=%s priority=%s", gasPrice, priority)
	}
	return fmt.Sprintf(" gasPrice=%s", gasPrice)
}

func shortErr(err error) string {
	s := err.Error()
	s = strings.ReplaceAll(s, "\n", " ")
	if len(s) > 160 {
		return s[:160] + "…"
	}
	return s
}

func feeHints(bin, rpc string, attempt int) (gasPrice, priority string, err error) {
	raw, err := CastOutput(bin, rpc, "gas-price")
	if err != nil {
		return "", "", err
	}
	base := new(big.Int)
	if _, ok := base.SetString(strings.TrimSpace(raw), 10); !ok {
		return "", "", fmt.Errorf("parse gas-price %q", raw)
	}
	// Attempt 0: slight bump over tip. Later attempts: +25% each (replacement needs ≥10%).
	mult := 110 + attempt*25
	if mult > 400 {
		mult = 400
	}
	maxFee := new(big.Int).Mul(base, big.NewInt(int64(mult)))
	maxFee.Div(maxFee, big.NewInt(100))
	// Priority tip: 10% of max fee, at least 1 gwei-ish floor of 1_000_000 wei.
	prio := new(big.Int).Div(maxFee, big.NewInt(10))
	if prio.Cmp(big.NewInt(1_000_000)) < 0 {
		prio = big.NewInt(1_000_000)
	}
	return maxFee.String(), prio.String(), nil
}

func castSendWithKeyAsync(bin, rpc, pk, contract, sig, valueWei, gasPrice, priority string, callArgs ...string) (string, error) {
	cast, err := Tool(bin, "cast")
	if err != nil {
		return "", err
	}
	pk = strings.TrimSpace(pk)
	if !strings.HasPrefix(pk, "0x") {
		pk = "0x" + pk
	}
	args := []string{
		"send", "--async",
		"--private-key", pk, "--rpc-url", rpc,
		contract, sig,
	}
	args = append(args, callArgs...)
	if valueWei != "" {
		args = append(args, "--value", valueWei)
	}
	if gasPrice != "" {
		args = append(args, "--gas-price", gasPrice)
	}
	if priority != "" {
		args = append(args, "--priority-gas-price", priority)
	}
	cmd := exec.Command(cast, args...)
	cmd.Env = castSubprocessEnv()
	cmd.Dir = castWorkingDir()
	out, err := cmd.CombinedOutput()
	s := strings.TrimSpace(string(out))
	hash := extractCastTxHash(s)
	if err != nil {
		if s != "" {
			return hash, fmt.Errorf("%s", s)
		}
		return hash, err
	}
	if hash == "" {
		return "", fmt.Errorf("cast send --async returned no tx hash: %q", s)
	}
	return hash, nil
}

func waitReceiptWithHeartbeat(bin, rpc, txHash string, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	started := time.Now()
	for i := 0; ; i++ {
		if time.Now().After(deadline) {
			return fmt.Errorf("tx %s not mined within %s", txHash, timeout)
		}
		out, err := CastOutput(bin, rpc, "receipt", txHash, "status")
		if err == nil {
			ok, parseErr := ParseReceiptSuccessful(out)
			if parseErr != nil {
				return fmt.Errorf("receipt %s status: %w (%q)", txHash, parseErr, out)
			}
			if !ok {
				return fmt.Errorf("tx %s reverted", txHash)
			}
			elapsed := time.Since(started)
			if elapsed >= 3*time.Second {
				castProgress("tx confirmed %s (%s)", txHash, elapsed.Round(time.Second))
			}
			return nil
		}
		if time.Since(started) >= 4*time.Second && (i == 0 || i%3 == 0) {
			castProgress(
				"waiting for tx %s… %ds elapsed",
				txHash,
				int(time.Since(started).Seconds()),
			)
		}
		time.Sleep(2 * time.Second)
	}
}

// WalletAddress returns the checksummed address for a private key.
func WalletAddress(bin, privateKey string) (string, error) {
	pk := strings.TrimSpace(privateKey)
	if !strings.HasPrefix(pk, "0x") {
		pk = "0x" + pk
	}
	out, err := CastOutput(bin, "", "wallet", "address", "--private-key", pk)
	if err != nil {
		return "", err
	}
	fields := strings.Fields(strings.TrimSpace(out))
	for _, line := range strings.Split(out, "\n") {
		line = strings.TrimSpace(line)
		lower := strings.ToLower(line)
		if strings.HasPrefix(lower, "warning") || strings.HasPrefix(lower, "error:") {
			continue
		}
		f := strings.Fields(line)
		if len(f) > 0 && strings.HasPrefix(f[0], "0x") {
			return f[0], nil
		}
	}
	if len(fields) > 0 && strings.HasPrefix(fields[0], "0x") {
		return fields[0], nil
	}
	return "", fmt.Errorf("no address in cast output: %q", out)
}

// TxReceiptSuccessful reports whether a mined transaction succeeded (status 1).
func TxReceiptSuccessful(bin, rpcURL, txHash string) error {
	txHash = strings.TrimSpace(txHash)
	if txHash == "" {
		return fmt.Errorf("empty tx hash")
	}
	out, err := CastOutput(bin, rpcURL, "receipt", txHash, "status")
	if err != nil {
		return fmt.Errorf("receipt %s: %w", txHash, err)
	}
	ok, err := ParseReceiptSuccessful(out)
	if err != nil {
		return fmt.Errorf("receipt %s status: %w (%q)", txHash, err, out)
	}
	if !ok {
		return fmt.Errorf("tx %s reverted", txHash)
	}
	return nil
}

func castWorkingDir() string {
	root, err := env.FindRepoRoot()
	if err != nil {
		return ""
	}
	return root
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