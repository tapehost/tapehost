package foundry

import (
	"context"
	"fmt"
	"math/big"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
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

func receiptCastPollTimeout() time.Duration {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_CAST_RECEIPT_POLL_TIMEOUT_SEC"))
	if raw != "" {
		if sec, err := strconv.Atoi(raw); err == nil && sec > 0 {
			return time.Duration(sec) * time.Second
		}
	}
	return 15 * time.Second
}

func castOutputTimeout(args []string, rpcURL string) time.Duration {
	if len(args) > 0 {
		switch args[0] {
		case "receipt":
			return receiptCastPollTimeout()
		}
	}
	if v := strings.TrimSpace(os.Getenv("TAPEHOST_CAST_RPC_TIMEOUT_SEC")); v != "" {
		if sec, err := strconv.Atoi(v); err == nil && sec > 0 {
			return time.Duration(sec) * time.Second
		}
	}
	if len(args) > 0 {
		switch args[0] {
		case "estimate":
			return 90 * time.Second
		}
	}
	if rpcURL != "" {
		return 90 * time.Second
	}
	return 5 * time.Minute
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
	ctx, cancel := context.WithTimeout(context.Background(), castOutputTimeout(args, rpcURL))
	defer cancel()
	cmd := exec.CommandContext(ctx, cast, full...)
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

// CastPublishRaw broadcasts a signed raw transaction and returns the tx hash.
func CastPublishRaw(bin, rpcURL, signedHex string) (string, error) {
	signedHex = strings.TrimSpace(signedHex)
	if signedHex == "" {
		return "", fmt.Errorf("empty signed transaction")
	}
	expectedHash := txHashFromSignedRaw(bin, signedHex)

	raw, err := CastOutput(bin, rpcURL, append([]string{"rpc", "eth_sendRawTransaction"}, signedHex)...)
	hash := strings.Trim(strings.TrimSpace(raw), `"`)
	if !IsLikelyTxHash(hash) {
		hash = expectedHash
	}
	if err != nil {
		msg := strings.ToLower(err.Error() + " " + raw)
		if strings.Contains(msg, "already known") && hash != "" && TxKnownOnChain(bin, rpcURL, hash) {
			return hash, nil
		}
		if hash != "" && TxKnownOnChain(bin, rpcURL, hash) {
			return hash, nil
		}
		return hash, fmt.Errorf("eth_sendRawTransaction: %w", err)
	}
	if hash == "" {
		return "", fmt.Errorf("no tx hash from eth_sendRawTransaction: %q", raw)
	}
	if visErr := waitTxVisibleOnRPC(bin, rpcURL, hash, 25*time.Second); visErr != nil {
		return hash, visErr
	}
	return hash, nil
}

func txHashFromSignedRaw(bin, signedHex string) string {
	out, err := CastOutput(bin, "", "decode-transaction", signedHex)
	if err != nil {
		return ""
	}
	if h := ExtractCastTxHash(out); IsLikelyTxHash(h) {
		return h
	}
	for _, line := range strings.Split(out, "\n") {
		lower := strings.ToLower(line)
		if !strings.Contains(lower, "hash") {
			continue
		}
		for _, field := range strings.Fields(line) {
			if IsLikelyTxHash(field) {
				return field
			}
		}
	}
	return ""
}

func waitTxVisibleOnRPC(bin, rpc, hash string, maxWait time.Duration) error {
	hash = strings.TrimSpace(hash)
	if hash == "" {
		return fmt.Errorf("empty tx hash")
	}
	deadline := time.Now().Add(maxWait)
	for {
		if TxKnownOnChain(bin, rpc, hash) {
			return nil
		}
		if time.Now().After(deadline) {
			return fmt.Errorf("transaction %s not found on rpc after broadcast", hash)
		}
		time.Sleep(2 * time.Second)
	}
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
	hash := ExtractCastTxHash(out)
	if st, ok := ParseCastSendMinedStatus(out); ok && st == 0 {
		if reason := ExtractCastRevertReason(out); reason != "" {
			return hash, fmt.Errorf("transaction reverted: %s", reason)
		}
		return hash, fmt.Errorf("transaction reverted on chain")
	}
	if hash == "" && err == nil {
		err = fmt.Errorf("no transaction hash in cast output")
	}
	return hash, err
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

// FeeHints returns a bumped legacy gasPrice for operator-signed publishes (attempt 0 = +10%).
func FeeHints(bin, rpc string, attempt int) (gasPrice string, err error) {
	gp, _, err := feeHints(bin, rpc, attempt)
	return gp, err
}

// FeeHintsPair returns maxFeePerGas and maxPriorityFeePerGas (matches cast send --gas-price --priority-gas-price).
func FeeHintsPair(bin, rpc string, attempt int) (maxFeePerGas, maxPriorityFeePerGas string, err error) {
	return feeHints(bin, rpc, attempt)
}

// WaitReceiptWithHeartbeat polls until txHash is mined or timeout elapses.
func WaitReceiptWithHeartbeat(bin, rpc, txHash string, timeout time.Duration) error {
	return waitReceiptWithHeartbeat(bin, rpc, txHash, timeout)
}

// OperatorTxReceiptTimeout is per broadcast attempt (not total deployment time).
func OperatorTxReceiptTimeout() time.Duration {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_OPERATOR_TX_CONFIRM_TIMEOUT_SEC"))
	if raw != "" {
		if sec, err := strconv.Atoi(raw); err == nil && sec > 0 {
			return time.Duration(sec) * time.Second
		}
	}
	return 90 * time.Second
}

// OperatorTxPublishMaxAttempts is resign/rebroadcast tries per contract call (fee bump + replacement).
func OperatorTxPublishMaxAttempts() int {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_OPERATOR_TX_PUBLISH_ATTEMPTS"))
	if raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 && n <= 20 {
			return n
		}
	}
	return 4
}

func TxProgress(format string, args ...any) {
	castProgress(format, args...)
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
	hash := ExtractCastTxHash(s)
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

func isReceiptNotYetAvailable(err error, out string) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error() + " " + out)
	return strings.Contains(msg, "not found") ||
		strings.Contains(msg, "tx not found") ||
		strings.Contains(msg, "pending") ||
		strings.Contains(msg, "unknown receipt") ||
		strings.Contains(msg, "receipt not found") ||
		strings.Contains(msg, "null")
}

func lookupTxReceiptOnce(bin, rpc, txHash string) error {
	// --async: return immediately when the indexer has no receipt (cast receipt otherwise blocks).
	out, err := CastOutput(bin, rpc, "receipt", "--async", txHash, "status")
	if err == nil {
		ok, parseErr := ParseReceiptSuccessful(out)
		if parseErr != nil {
			return fmt.Errorf("receipt %s status: %w (%q)", txHash, parseErr, out)
		}
		if !ok {
			return fmt.Errorf("tx %s reverted", txHash)
		}
		return nil
	}
	if isReceiptNotYetAvailable(err, out) {
		return fmt.Errorf("tx %s pending", txHash)
	}

	jsonOut, rpcErr := CastOutput(bin, rpc, "rpc", "eth_getTransactionReceipt", txHash)
	if rpcErr != nil {
		return fmt.Errorf("receipt %s: %w", txHash, err)
	}
	trim := strings.TrimSpace(jsonOut)
	if trim == "" || strings.EqualFold(trim, "null") {
		return fmt.Errorf("tx %s pending", txHash)
	}
	lower := strings.ToLower(trim)
	if strings.Contains(lower, `"status":"0x1"`) || strings.Contains(lower, `"status": "0x1"`) {
		return nil
	}
	if strings.Contains(lower, `"status":"0x0"`) || strings.Contains(lower, `"status": "0x0"`) {
		return fmt.Errorf("tx %s reverted", txHash)
	}
	return fmt.Errorf("receipt %s: %w", txHash, err)
}

// TryTxReceiptSuccessful returns nil when the tx is mined successfully.
func TryTxReceiptSuccessful(bin, rpc, txHash string) error {
	return lookupTxReceiptOnce(bin, rpc, txHash)
}

// TxKnownOnChain is true when eth_getTransactionByHash returns a non-null payload.
func TxKnownOnChain(bin, rpc, txHash string) bool {
	txHash = strings.TrimSpace(txHash)
	if txHash == "" {
		return false
	}
	out, err := CastOutput(bin, rpc, "rpc", "eth_getTransactionByHash", txHash)
	if err != nil {
		return false
	}
	trim := strings.TrimSpace(out)
	return trim != "" && !strings.EqualFold(trim, "null")
}

func isLocalForkRPC(rpc string) bool {
	lower := strings.ToLower(strings.TrimSpace(rpc))
	return strings.Contains(lower, "127.0.0.1") || strings.Contains(lower, "localhost")
}

func maybeMineLocalFork(bin, rpc string) {
	if !isLocalForkRPC(rpc) {
		return
	}
	_ = CastRPC(bin, rpc, "anvil_mine")
}

func waitReceiptWithHeartbeat(bin, rpc, txHash string, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	started := time.Now()
	for i := 0; ; i++ {
		if time.Now().After(deadline) {
			if err := lookupTxReceiptOnce(bin, rpc, txHash); err == nil {
				elapsed := time.Since(started)
				castProgress("tx confirmed %s (%s)", txHash, elapsed.Round(time.Second))
				return nil
			}
			return fmt.Errorf("tx %s not mined within %s", txHash, timeout)
		}
		err := lookupTxReceiptOnce(bin, rpc, txHash)
		if err == nil {
			elapsed := time.Since(started)
			if elapsed >= 3*time.Second {
				castProgress("tx confirmed %s (%s)", txHash, elapsed.Round(time.Second))
			}
			return nil
		}
		if strings.Contains(err.Error(), "pending") {
			if i%3 == 2 {
				maybeMineLocalFork(bin, rpc)
			}
		} else if !strings.Contains(err.Error(), "pending") {
			return err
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

// TxReceiptSuccessful waits until txHash is mined and returns an error if it reverted.
func TxReceiptSuccessful(bin, rpcURL, txHash string) error {
	return waitReceiptWithHeartbeat(bin, rpcURL, txHash, 3*time.Minute)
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

// IsLikelyTxHash rejects ABI revert blobs that match the 32-byte hex pattern.
func IsLikelyTxHash(hash string) bool {
	if len(hash) != 66 || !strings.HasPrefix(hash, "0x") {
		return false
	}
	lower := strings.ToLower(hash)
	switch {
	case strings.HasPrefix(lower, "0x08c379a0"): // Error(string)
	case strings.HasPrefix(lower, "0x4e487b71"): // Panic(uint256)
	case strings.HasPrefix(lower, "0x00000000"):
		return false
	default:
		return true
	}
	return false
}

// ExtractCastRevertReason returns the revertReason line from cast send output when present.
func ExtractCastRevertReason(output string) string {
	for _, line := range strings.Split(output, "\n") {
		trim := strings.TrimSpace(line)
		lower := strings.ToLower(trim)
		if strings.HasPrefix(lower, "revertreason") {
			if i := strings.Index(trim, "revertReason"); i >= 0 {
				return strings.TrimSpace(trim[i+len("revertReason"):])
			}
			return trim
		}
	}
	return ""
}

// ParseCastSendMinedStatus returns receipt status from cast send when already mined (1 ok, 0 reverted).
func ParseCastSendMinedStatus(output string) (status int, ok bool) {
	for _, line := range strings.Split(output, "\n") {
		fields := strings.Fields(strings.TrimSpace(line))
		if len(fields) >= 2 && strings.EqualFold(fields[0], "status") {
			if strings.HasPrefix(fields[1], "1") {
				return 1, true
			}
			if strings.HasPrefix(fields[1], "0") {
				return 0, true
			}
		}
	}
	return 0, false
}

// ExtractCastTxHash prefers the transactionHash field; falls back to the last plausible 32-byte hash.
func ExtractCastTxHash(output string) string {
	for _, line := range strings.Split(output, "\n") {
		fields := strings.Fields(strings.TrimSpace(line))
		if len(fields) >= 2 && strings.EqualFold(fields[0], "transactionHash") {
			if IsLikelyTxHash(fields[1]) {
				return fields[1]
			}
		}
	}
	all := castTxHashRE.FindAllString(output, -1)
	for i := len(all) - 1; i >= 0; i-- {
		if IsLikelyTxHash(all[i]) {
			return all[i]
		}
	}
	return ""
}

// CastSendUnlockedTx sends from an unlocked Anvil account and fails fast when cast reports a revert.
func CastSendUnlockedTx(bin, rpcURL, from, contract, sig, valueWei string, gas uint64, callArgs ...string) (string, error) {
	args := []string{
		"send",
		"--from", from,
		"--unlocked",
		"--gas-limit", strconv.FormatUint(gas, 10),
		contract, sig,
	}
	args = append(args, callArgs...)
	if valueWei != "" {
		args = append(args, "--value", valueWei)
	}
	args = append(args, "--confirmations", "1")
	out, err := CastOutput(bin, rpcURL, args...)
	hash := ExtractCastTxHash(out)
	if st, ok := ParseCastSendMinedStatus(out); ok && st == 0 {
		if reason := ExtractCastRevertReason(out); reason != "" {
			return hash, fmt.Errorf("transaction reverted: %s", reason)
		}
		return hash, fmt.Errorf("transaction reverted on chain")
	}
	if err != nil {
		return hash, err
	}
	if hash == "" {
		return "", fmt.Errorf("no transaction hash in cast output: %q", out)
	}
	return hash, nil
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