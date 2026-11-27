package publish

import (
	"context"
	"fmt"
	"os"
	"strings"
	"time"

	"tapeout/apps/shared/foundry"
)

const operatorSigningOp = "deweb_testnet_publish"

// operatorTxSigner signs publish txs via Tapehost API (no private keys in workers).
type operatorTxSigner struct {
	bin     string
	rpc     string
	req     PublishRequest
	signing OperatorSigningClient
	nonce   *operatorNonceTracker
	chainID uint64
}

func newOperatorTxSigner(
	req PublishRequest,
	bin, rpc string,
	signing OperatorSigningClient,
) *operatorTxSigner {
	return &operatorTxSigner{
		bin:     bin,
		rpc:     rpc,
		req:     req,
		signing: signing,
		nonce:   newOperatorNonceTracker(bin, rpc, req.OperatorAddress),
		chainID: 0,
	}
}

func operatorUseLegacyTx() bool {
	return strings.TrimSpace(os.Getenv("TAPEHOST_OPERATOR_USE_LEGACY_TX")) == "1"
}

func isMempoolRace(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "replacement transaction underpriced") ||
		strings.Contains(msg, "already known") ||
		strings.Contains(msg, "nonce too low") ||
		strings.Contains(msg, "nonce too high")
}

func (s *operatorTxSigner) sendContractCall(
	ctx context.Context,
	to, sig, valueWei string,
	callArgs ...string,
) (string, error) {
	operator := s.req.OperatorAddress
	if err := assertOperatorGasBudget(ctx, s.bin, s.rpc, operator, 500_000); err != nil {
		return "", err
	}
	nonce, err := s.nonce.acquire(ctx)
	if err != nil {
		return "", err
	}

	estArgs := append([]string{"estimate", to, sig}, callArgs...)
	estArgs = append(estArgs, "--from", operator)
	if valueWei != "" {
		estArgs = append(estArgs, "--value", valueWei)
	}
	gasRaw, err := foundry.CastOutput(s.bin, s.rpc, estArgs...)
	if err != nil {
		return "", fmt.Errorf("gas estimate: %w", err)
	}
	gasLimit, err := parseUintDecimal(gasRaw)
	if err != nil {
		return "", err
	}
	if gasLimit < 21_000 {
		gasLimit = 21_000
	}
	calldata, err := foundry.CastOutput(s.bin, "", append([]string{"calldata", sig}, callArgs...)...)
	if err != nil {
		return "", err
	}
	calldata = strings.TrimSpace(strings.Fields(calldata)[0])

	maxAttempts := foundry.OperatorTxPublishMaxAttempts()
	receiptWait := foundry.OperatorTxReceiptTimeout()
	useLegacy := operatorUseLegacyTx()
	var lastErr error
	var lastHash string

	for attempt := 0; attempt < maxAttempts; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Duration(attempt) * time.Second)
			publishLog(
				"operator tx retry %s (attempt %d/%d)",
				sig,
				attempt+1,
				maxAttempts,
			)
		}

		tx := map[string]any{
			"chainId": int(s.chainID),
			"nonce":   int(nonce),
			"to":      to,
			"data":    calldata,
			"value":   valueWeiOrZero(valueWei),
			"gas":     fmt.Sprintf("%d", gasLimit),
		}

		if useLegacy {
			gasPrice, err := foundry.FeeHints(s.bin, s.rpc, attempt)
			if err != nil {
				return "", err
			}
			tx["type"] = "legacy"
			tx["gasPrice"] = gasPrice
		} else {
			maxFee, priority, err := foundry.FeeHintsPair(s.bin, s.rpc, attempt)
			if err != nil {
				return "", err
			}
			tx["type"] = "eip1559"
			tx["maxFeePerGas"] = maxFee
			tx["maxPriorityFeePerGas"] = priority
		}

		signed, _, err := s.signing.SignLegacy(ctx, OperatorSignRequest{
			QueueID:          s.req.QueueID,
			DeploymentID:     s.req.DeploymentID,
			ApplicationID:    s.req.ApplicationID,
			OperatorWalletID: s.req.OperatorWalletID,
			ChainID:          int(s.chainID),
			OperationType:    operatorSigningOp,
			Transaction:      tx,
			BindIntent:       nil,
		})
		if err != nil {
			if strings.Contains(strings.ToLower(err.Error()), "nonce") {
				_ = s.nonce.noteNonceConflict(ctx)
			}
			return "", err
		}

		hash, err := foundry.CastPublishRaw(s.bin, s.rpc, signed)
		if hash != "" {
			lastHash = hash
		}
		if err == nil && hash != "" {
			s.nonce.commitAfterBroadcast(nonce)
		}
		if err != nil {
			lastErr = err
			if isMempoolRace(err) {
				msg := strings.ToLower(err.Error())
				if strings.Contains(msg, "nonce too low") || strings.Contains(msg, "nonce too high") {
					_ = s.nonce.noteNonceConflict(ctx)
					if fresh, acqErr := s.nonce.acquire(ctx); acqErr == nil {
						nonce = fresh
					}
				} else if lastHash != "" {
					s.nonce.commitAfterBroadcast(nonce)
				}
				if lastHash != "" {
					if waitErr := foundry.WaitReceiptWithHeartbeat(s.bin, s.rpc, lastHash, receiptWait); waitErr == nil {
						return lastHash, nil
					}
					if foundry.TryTxReceiptSuccessful(s.bin, s.rpc, lastHash) == nil {
						return lastHash, nil
					}
				}
				continue
			}
			if strings.Contains(strings.ToLower(err.Error()), "nonce") {
				_ = s.nonce.noteNonceConflict(ctx)
			}
			return hash, err
		}

		if err := foundry.WaitReceiptWithHeartbeat(s.bin, s.rpc, hash, receiptWait); err != nil {
			lastErr = err
			if foundry.TryTxReceiptSuccessful(s.bin, s.rpc, hash) == nil {
				return hash, nil
			}
			// Do not resign/rebroadcast when the tx may already be mined — RPC/indexer lag is common on 1952.
			if strings.Contains(err.Error(), "not mined within") && hash != "" {
				s.nonce.commitAfterBroadcast(nonce)
				return hash, fmt.Errorf("%w (broadcast ok; chain/indexer lag)", err)
			}
			if strings.Contains(err.Error(), "not mined within") && attempt+1 < maxAttempts {
				continue
			}
			return hash, err
		}
		return hash, nil
	}
	if lastHash != "" && lastErr != nil {
		return lastHash, lastErr
	}
	if lastErr != nil {
		return lastHash, lastErr
	}
	return "", fmt.Errorf("operator publish exhausted %d attempts for %s", maxAttempts, sig)
}

func (s *operatorTxSigner) sendBindContractCall(
	ctx context.Context,
	req PublishRequest,
	intent OperatorBindIntent,
	to, sig, valueWei string,
	callArgs ...string,
) (string, error) {
	return s.sendContractCallWithOp(ctx, operatorSigningBindOp, &intent, to, sig, valueWei, callArgs...)
}

func (s *operatorTxSigner) sendContractCallWithOp(
	ctx context.Context,
	operationType string,
	bindIntent *OperatorBindIntent,
	to, sig, valueWei string,
	callArgs ...string,
) (string, error) {
	operator := s.req.OperatorAddress
	if err := assertOperatorGasBudget(ctx, s.bin, s.rpc, operator, 500_000); err != nil {
		return "", err
	}
	nonce, err := s.nonce.acquire(ctx)
	if err != nil {
		return "", err
	}

	estArgs := append([]string{"estimate", to, sig}, callArgs...)
	estArgs = append(estArgs, "--from", operator)
	if valueWei != "" {
		estArgs = append(estArgs, "--value", valueWei)
	}
	gasRaw, err := foundry.CastOutput(s.bin, s.rpc, estArgs...)
	if err != nil {
		return "", fmt.Errorf("gas estimate: %w", err)
	}
	gasLimit, err := parseUintDecimal(gasRaw)
	if err != nil {
		return "", err
	}
	if gasLimit < 21_000 {
		gasLimit = 21_000
	}
	calldata, err := foundry.CastOutput(s.bin, "", append([]string{"calldata", sig}, callArgs...)...)
	if err != nil {
		return "", err
	}
	calldata = strings.TrimSpace(strings.Fields(calldata)[0])

	maxAttempts := foundry.OperatorTxPublishMaxAttempts()
	receiptWait := foundry.OperatorTxReceiptTimeout()
	useLegacy := operatorUseLegacyTx()
	var lastErr error
	var lastHash string

	for attempt := 0; attempt < maxAttempts; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Duration(attempt) * time.Second)
			publishLog("operator tx retry %s (attempt %d/%d)", sig, attempt+1, maxAttempts)
		}

		tx := map[string]any{
			"chainId": int(s.chainID),
			"nonce":   int(nonce),
			"to":      to,
			"data":    calldata,
			"value":   valueWeiOrZero(valueWei),
			"gas":     fmt.Sprintf("%d", gasLimit),
		}

		if useLegacy {
			gasPrice, err := foundry.FeeHints(s.bin, s.rpc, attempt)
			if err != nil {
				return "", err
			}
			tx["type"] = "legacy"
			tx["gasPrice"] = gasPrice
		} else {
			maxFee, priority, err := foundry.FeeHintsPair(s.bin, s.rpc, attempt)
			if err != nil {
				return "", err
			}
			tx["type"] = "eip1559"
			tx["maxFeePerGas"] = maxFee
			tx["maxPriorityFeePerGas"] = priority
		}

		signReq := OperatorSignRequest{
			QueueID:          s.req.QueueID,
			DeploymentID:     s.req.DeploymentID,
			ApplicationID:    s.req.ApplicationID,
			OperatorWalletID: s.req.OperatorWalletID,
			ChainID:          int(s.chainID),
			OperationType:    operationType,
			Transaction:      tx,
			BindIntent:       bindIntent,
		}
		signed, _, err := s.signing.SignLegacy(ctx, signReq)
		if err != nil {
			if strings.Contains(strings.ToLower(err.Error()), "nonce") {
				_ = s.nonce.noteNonceConflict(ctx)
			}
			return "", err
		}

		hash, err := foundry.CastPublishRaw(s.bin, s.rpc, signed)
		if hash != "" {
			lastHash = hash
		}
		if err == nil && hash != "" {
			s.nonce.commitAfterBroadcast(nonce)
		}
		if err != nil {
			lastErr = err
			if isMempoolRace(err) {
				if lastHash != "" {
					if waitErr := foundry.WaitReceiptWithHeartbeat(s.bin, s.rpc, lastHash, receiptWait); waitErr == nil {
						return lastHash, nil
					}
					if foundry.TryTxReceiptSuccessful(s.bin, s.rpc, lastHash) == nil {
						return lastHash, nil
					}
				}
				continue
			}
			return hash, err
		}

		if err := foundry.WaitReceiptWithHeartbeat(s.bin, s.rpc, hash, receiptWait); err != nil {
			lastErr = err
			if foundry.TryTxReceiptSuccessful(s.bin, s.rpc, hash) == nil {
				return hash, nil
			}
			if strings.Contains(err.Error(), "not mined within") && hash != "" {
				s.nonce.commitAfterBroadcast(nonce)
				return hash, fmt.Errorf("%w (broadcast ok; chain/indexer lag)", err)
			}
			if strings.Contains(err.Error(), "not mined within") && attempt+1 < maxAttempts {
				continue
			}
			return hash, err
		}
		return hash, nil
	}
	if lastHash != "" && lastErr != nil {
		return lastHash, lastErr
	}
	if lastErr != nil {
		return lastHash, lastErr
	}
	return "", fmt.Errorf("operator publish exhausted %d attempts for %s", maxAttempts, sig)
}

func valueWeiOrZero(valueWei string) string {
	if strings.TrimSpace(valueWei) == "" {
		return "0"
	}
	return valueWei
}