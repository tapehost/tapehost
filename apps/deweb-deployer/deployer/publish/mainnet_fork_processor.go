package publish

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"tapeout/apps/shared/foundry"
)

const (
	mainnetForkCreateOrderGuardSig     = "createOrderGuard()(uint256)"
	mainnetForkCreateOrderGuardFeeWei  = "80000000000000000" // match open fee; 0.01 OKB often reverts on fork
	mainnetForkCreateOrderGuardGas     = uint64(5_000_000)
	mainnetForkOpenFeeWei            = "80000000000000000"
	mainnetForkImpersonateBalanceWei = "0x3635C9ADC5DEA00000"
)

func resolveMainnetForkMintFeeWei() string {
	if v := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_MINT_FEE_WEI")); v != "" {
		return v
	}
	return mainnetForkCreateOrderGuardFeeWei
}

func waitNewProcessorTokenAfterMint(
	ctx context.Context,
	read *FoundryClient,
	processor string,
	txHash string,
	before uint64,
) (string, error) {
	if txHash != "" {
		if err := foundry.TxReceiptSuccessful(read.Bin, read.RPC, txHash); err != nil {
			return "", fmt.Errorf(
				"createOrderGuard tx %s did not succeed on fork (increase %s or fund factory owner): %w",
				txHash,
				"TAPEHOST_MAINNET_FORK_MINT_FEE_WEI",
				err,
			)
		}
		if id, err := parseProcessorMintTokenID(read.Bin, read.RPC, txHash, processor); err == nil && id > before {
			tokenID := fmt.Sprintf("%d", id)
			publishLog("minted processor token %s (from receipt)", tokenID)
			return tokenID, nil
		}
	}

	want := before + 1
	const attempts = 36
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		if txHash != "" && i < 8 {
			if id, err := parseProcessorMintTokenID(read.Bin, read.RPC, txHash, processor); err == nil && id >= want {
				tokenID := fmt.Sprintf("%d", id)
				publishLog("minted processor token %s (from receipt)", tokenID)
				return tokenID, nil
			}
		}
		for probe := want; probe <= want+16; probe++ {
			_, err := read.Call(ctx, processor, "ownerOf(uint256)(address)", fmt.Sprintf("%d", probe))
			if err == nil {
				tokenID := fmt.Sprintf("%d", probe)
				publishLog("minted processor token %s", tokenID)
				return tokenID, nil
			}
		}
		maxID, err := highestContiguousProcessorTokenID(ctx, read, processor)
		if err == nil && maxID > before {
			tokenID := fmt.Sprintf("%d", maxID)
			publishLog("minted processor token %s", tokenID)
			return tokenID, nil
		}
		publishLog("waiting for processor token > %d (%d/%d)", before, i+1, attempts)
	}
	return "", fmt.Errorf("mint not visible on rpc (highest token still %d)", before)
}

func castSendUnlockedWithGas(
	bin, rpc, from, contract, sig, valueWei string,
	gas uint64,
	callArgs ...string,
) (string, error) {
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
	out, err := foundry.CastOutput(bin, rpc, args...)
	return foundry.ExtractCastTxHash(out), err
}

func mintMainnetOrderGuardOnFork(
	ctx context.Context,
	read *FoundryClient,
	factory string,
) (string, error) {
	ownerRaw, err := read.Call(ctx, factory, "owner()(address)")
	if err != nil {
		return "", fmt.Errorf("factory owner: %w", err)
	}
	owner, err := parseEthAddress(ownerRaw)
	if err != nil {
		return "", fmt.Errorf("factory owner: %w", err)
	}
	if err := read.Impersonate(ctx, owner); err != nil {
		return "", fmt.Errorf("impersonate factory owner: %w", err)
	}
	defer func() { _ = read.StopImpersonate(ctx, owner) }()
	if err := read.SetBalance(ctx, owner, mainnetForkImpersonateBalanceWei); err != nil {
		return "", fmt.Errorf("fund factory owner on fork: %w", err)
	}
	fee := resolveMainnetForkMintFeeWei()
	publishLog("minting OrderGuard on mainnet fork (factory %s)…", factory)
	tx, err := castSendUnlockedWithGas(
		read.Bin,
		read.RPC,
		owner,
		factory,
		mainnetForkCreateOrderGuardSig,
		fee,
		mainnetForkCreateOrderGuardGas,
	)
	if err != nil {
		return "", fmt.Errorf("createOrderGuard: %w", err)
	}
	if tx == "" {
		return "", fmt.Errorf("createOrderGuard: no transaction hash from cast")
	}
	publishLog("createOrderGuard tx %s", tx)
	if err := foundry.TxReceiptSuccessful(read.Bin, read.RPC, tx); err != nil {
		return tx, fmt.Errorf(
			"createOrderGuard reverted on fork (try TAPEHOST_MAINNET_FORK_MINT_FEE_WEI=80000000000000000): %w",
			err,
		)
	}
	return tx, nil
}

func openMainnetProcessorIfNeeded(
	ctx context.Context,
	read *FoundryClient,
	addrs harnessAddrs,
	tokenID string,
) (string, error) {
	opened, err := read.Call(ctx, addrs.Opener, "isOpened(address,uint256)(bool)", addrs.Processor, tokenID)
	if err != nil {
		return "", err
	}
	if castBoolTrue(opened) {
		publishLog("processor token %s already open", tokenID)
		return "", nil
	}
	ownerRaw, err := read.Call(ctx, addrs.Processor, "ownerOf(uint256)(address)", tokenID)
	if err != nil {
		return "", fmt.Errorf("ownerOf token %s: %w", tokenID, err)
	}
	owner, err := parseEthAddress(ownerRaw)
	if err != nil {
		return "", err
	}
	if err := read.Impersonate(ctx, owner); err != nil {
		return "", fmt.Errorf("impersonate holder %s: %w", owner, err)
	}
	defer func() { _ = read.StopImpersonate(ctx, owner) }()
	if err := read.SetBalance(ctx, owner, mainnetForkImpersonateBalanceWei); err != nil {
		return "", fmt.Errorf("fund holder on fork: %w", err)
	}
	publishLog("opening processor token %s (holder %s)…", tokenID, owner)
	tx, err := castSendUnlockedWithGas(
		read.Bin,
		read.RPC,
		owner,
		addrs.Opener,
		"open(address,uint256)",
		mainnetForkOpenFeeWei,
		mainnetForkCreateOrderGuardGas,
		addrs.Processor,
		tokenID,
	)
	if err != nil {
		return tx, fmt.Errorf("open token %s: %w", tokenID, err)
	}
	return tx, nil
}

func resolveOperatorTTLSeconds() string {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_TAPEKIT_OPERATOR_TTL_DEFAULT_SECONDS"))
	if raw == "" {
		raw = "604800"
	}
	return raw
}

func ensureOperatorOnContainerFork(
	ctx context.Context,
	read *FoundryClient,
	addrs harnessAddrs,
	holder, container, operator string,
) (string, error) {
	operator = strings.TrimSpace(operator)
	if operator == "" {
		return "", fmt.Errorf("operator address required")
	}
	holder, err := parseEthAddress(holder)
	if err != nil {
		return "", err
	}
	publishLog(
		"granting operator %s on container %s (holder %s, fork impersonation)…",
		operator,
		container,
		holder,
	)
	if err := read.Impersonate(ctx, holder); err != nil {
		return "", fmt.Errorf("impersonate holder %s: %w", holder, err)
	}
	defer func() { _ = read.StopImpersonate(ctx, holder) }()
	if err := read.SetBalance(ctx, holder, mainnetForkImpersonateBalanceWei); err != nil {
		return "", fmt.Errorf("fund holder on fork: %w", err)
	}
	tx, err := read.Send(ctx, holder, addrs.SiteRegistry,
		"setOperator(address,address,uint256)",
		"",
		container, operator, resolveOperatorTTLSeconds())
	if err != nil {
		return tx, fmt.Errorf("setOperator: %w", err)
	}
	return tx, nil
}