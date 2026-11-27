package publish

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	tapeBindSelector      = "bind(string,address,uint256)"
	operatorSigningBindOp   = "deweb_testnet_bind"
	defaultTapeBindMonths = 1
)

// TapeBindingOutcome is persisted on PublishResult after upload verification.
type TapeBindingOutcome struct {
	Status          string    `json:"status"` // skipped, bound, already_live, binding_failed
	TapeName        string    `json:"tapeName,omitempty"`
	CpuIndex        uint64    `json:"cpuIndex,omitempty"`
	DomainBinding   string    `json:"domainBinding,omitempty"`
	BindTxHash      string    `json:"bindTxHash,omitempty"`
	PaidUntilUnix   uint64    `json:"paidUntilUnix,omitempty"`
	BindMonths      uint64    `json:"bindMonths,omitempty"`
	BindValueWei    string    `json:"bindValueWei,omitempty"`
	Error           string    `json:"error,omitempty"`
	AttemptedAt     time.Time `json:"attemptedAt,omitempty"`
}

func publishFilesVerified(res PublishResult) bool {
	if len(res.Files) == 0 {
		return false
	}
	for _, f := range res.Files {
		if !f.Verified || f.PublishErr != "" {
			return false
		}
	}
	return !res.PartialFailure
}

// siteReadyForBind is true when uploads verified in memory OR SiteRegistry lists paths (indexer lag).
func siteReadyForBind(ctx context.Context, client ChainClient, registry string, res PublishResult) bool {
	if publishFilesVerified(res) {
		return true
	}
	if res.Container == "" {
		return false
	}
	reg := strings.TrimSpace(registry)
	if reg == "" {
		reg = strings.TrimSpace(res.SiteRegistry)
	}
	if reg == "" {
		return false
	}
	n, err := siteRegistryPathCount(ctx, client, reg, res.Container)
	return err == nil && n > 0
}

func resolveTapeBindMonths() uint64 {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_TAPE_BIND_MONTHS"))
	if raw == "" {
		return defaultTapeBindMonths
	}
	n, err := strconv.ParseUint(raw, 10, 64)
	if err != nil || n < 1 || n > 120 {
		return defaultTapeBindMonths
	}
	return n
}

func finalizeOperatorTapeBinding(
	ctx context.Context,
	client ChainClient,
	txSigner *operatorTxSigner,
	req PublishRequest,
	addrs harnessAddrs,
	res PublishResult,
) PublishResult {
	if isZeroAddress(addrs.DomainBinding) {
		res.TapeBinding = &TapeBindingOutcome{Status: "skipped", Error: "domainBinding not configured (legacy harness)"}
		return res
	}
	if res.Container == "" || res.Processor == "" || res.TokenID == "" {
		res.TapeBinding = &TapeBindingOutcome{Status: "binding_failed", Error: "missing publish identity for binding"}
		return res
	}
	if !siteReadyForBind(ctx, client, addrs.SiteRegistry, res) {
		res.TapeBinding = &TapeBindingOutcome{Status: "binding_failed", Error: "cannot bind before files verified"}
		return res
	}

	tapeName, cpuIndex, err := deriveCanonicalTapeName(ctx, client, addrs.Factory, res.Processor, res.TokenID)
	if err != nil {
		res.TapeBinding = &TapeBindingOutcome{
			Status:        "binding_failed",
			DomainBinding: addrs.DomainBinding,
			Error:         err.Error(),
			AttemptedAt:   time.Now().UTC(),
		}
		return res
	}

	liveRaw, err := client.Call(ctx, addrs.DomainBinding, "isLive(string,address)(bool)", tapeName, res.Container)
	if err == nil && castBoolTrue(liveRaw) {
		paidUntil, _ := readContainerPaidUntil(ctx, client, addrs.DomainBinding, res.Container)
		res.TapeBinding = &TapeBindingOutcome{
			Status:        "already_live",
			TapeName:      tapeName,
			CpuIndex:      cpuIndex,
			DomainBinding: addrs.DomainBinding,
			PaidUntilUnix: paidUntil,
			AttemptedAt:   time.Now().UTC(),
		}
		return res
	}

	months := resolveTapeBindMonths()
	feeRaw, err := client.Call(ctx, addrs.DomainBinding, "monthlyFee()(uint256)")
	if err != nil {
		res.TapeBinding = &TapeBindingOutcome{
			Status:        "binding_failed",
			TapeName:      tapeName,
			CpuIndex:      cpuIndex,
			DomainBinding: addrs.DomainBinding,
			Error:         fmt.Sprintf("monthlyFee: %v", err),
			AttemptedAt:   time.Now().UTC(),
		}
		return res
	}
	monthlyFee, err := parseUintDecimal(feeRaw)
	if err != nil {
		res.TapeBinding = &TapeBindingOutcome{
			Status:        "binding_failed",
			TapeName:      tapeName,
			CpuIndex:      cpuIndex,
			DomainBinding: addrs.DomainBinding,
			Error:         fmt.Sprintf("parse monthlyFee: %v", err),
			AttemptedAt:   time.Now().UTC(),
		}
		return res
	}
	valueWei := monthlyFee * months
	valueStr := strconv.FormatUint(valueWei, 10)

	intent := OperatorBindIntent{
		TapeName:          tapeName,
		Container:         res.Container,
		TokenID:           res.TokenID,
		CpuIndex:          cpuIndex,
		Months:            months,
		DomainBinding:     addrs.DomainBinding,
		ExpectedValueWei:  valueStr,
		Processor:         res.Processor,
		OperatorAddress:   req.OperatorAddress,
	}

	tx, err := txSigner.sendBindContractCall(
		ctx,
		req,
		intent,
		addrs.DomainBinding,
		tapeBindSelector,
		valueStr,
		tapeName,
		res.Container,
		strconv.FormatUint(months, 10),
	)
	if err != nil {
		res.TapeBinding = &TapeBindingOutcome{
			Status:        "binding_failed",
			TapeName:      tapeName,
			CpuIndex:      cpuIndex,
			DomainBinding: addrs.DomainBinding,
			BindMonths:    months,
			BindValueWei:  valueStr,
			Error:         err.Error(),
			AttemptedAt:   time.Now().UTC(),
		}
		return res
	}
	if tx != "" {
		res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
	}

	if verr := waitTapeLive(ctx, client, addrs.DomainBinding, tapeName, res.Container); verr != nil {
		res.TapeBinding = &TapeBindingOutcome{
			Status:        "binding_failed",
			TapeName:      tapeName,
			CpuIndex:      cpuIndex,
			DomainBinding: addrs.DomainBinding,
			BindTxHash:    tx,
			BindMonths:    months,
			BindValueWei:  valueStr,
			Error:         verr.Error(),
			AttemptedAt:   time.Now().UTC(),
		}
		return res
	}

	paidUntil, _ := readContainerPaidUntil(ctx, client, addrs.DomainBinding, res.Container)
	res.TapeBinding = &TapeBindingOutcome{
		Status:          "bound",
		TapeName:        tapeName,
		CpuIndex:        cpuIndex,
		DomainBinding:   addrs.DomainBinding,
		BindTxHash:      tx,
		PaidUntilUnix:   paidUntil,
		BindMonths:      months,
		BindValueWei:    valueStr,
		AttemptedAt:     time.Now().UTC(),
	}
	publishLog("tape bound %s → %s (paid until %d)", tapeName, res.Container, paidUntil)
	return res
}

func waitTapeLive(ctx context.Context, client ChainClient, binding, tapeName, container string) error {
	deadline := time.Now().Add(90 * time.Second)
	for time.Now().Before(deadline) {
		live, err := client.Call(ctx, binding, "isLive(string,address)(bool)", tapeName, container)
		if err == nil && castBoolTrue(live) {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(2 * time.Second):
		}
	}
	return fmt.Errorf("isLive not true after bind for %s", tapeName)
}

func readContainerPaidUntil(ctx context.Context, client ChainClient, binding, container string) (uint64, error) {
	raw, err := client.Call(ctx, binding, "containerPaidUntil(address)(uint40)", container)
	if err != nil {
		return 0, err
	}
	return parseUintDecimal(raw)
}