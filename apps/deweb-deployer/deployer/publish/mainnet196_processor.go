package publish

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"tapeout/apps/shared/foundry"
)

const (
	mainnet196ExpectedChainID = uint64(196)
	mainnet196TapeoutSig        = "tapeout(bytes,uint32,uint32)"
	mainnet196TransistorMintSig = "mint(uint256,uint256)"
	mainnet196TransistorCatalogIDDefault = "0"
	// NAND(2,3) — TapeOut u24 wire encoding (7 bytes); see TapeOut netlist docs.
	mainnet196TapeoutNetlistHex = "0x00000002000003"
	mainnet196TapeoutNIn        = "2"
	mainnet196TapeoutNOut       = "1"
	mainnet196TapeoutMinNand    = "3"
	mainnet196OpenFeeWeiDefault = "80000000000000000"
)

func resolveTapekitOpenFeeWeiForOpener(ctx context.Context, read *FoundryClient, opener string) string {
	if raw := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_OPEN_FEE_WEI")); raw != "" {
		return raw
	}
	for _, sig := range []string{"FEE()(uint256)", "OPEN_FEE()(uint256)"} {
		feeRaw, err := read.Call(ctx, opener, sig)
		if err == nil {
			if fee, perr := parseUintDecimal(strings.Fields(feeRaw)[0]); perr == nil && fee > 0 {
				return fmt.Sprintf("%d", fee)
			}
		}
	}
	return mainnet196OpenFeeWeiDefault
}

func tapekitTransistorMintValueWei(ctx context.Context, read *FoundryClient, transistors string) (string, error) {
	mintPriceRaw, err := read.Call(ctx, transistors, "mintPrice()(uint256)")
	if err != nil {
		return "", fmt.Errorf("transistor mintPrice: %w", err)
	}
	protoRaw, err := read.Call(ctx, transistors, "protocolFee()(uint256)")
	if err != nil {
		return "", fmt.Errorf("transistor protocolFee: %w", err)
	}
	mintPrice, err := parseUintDecimal(strings.Fields(mintPriceRaw)[0])
	if err != nil {
		return "", err
	}
	protoFee, err := parseUintDecimal(strings.Fields(protoRaw)[0])
	if err != nil {
		return "", err
	}
	nNand, err := parseUintDecimal(mainnet196TapeoutMinNand)
	if err != nil {
		return "", err
	}
	total := mintPrice*nNand + protoFee
	return fmt.Sprintf("%d", total), nil
}

func resolveMainnet196TransistorCatalogID() string {
	if raw := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_TRANSISTOR_CATALOG_ID")); raw != "" {
		return raw
	}
	return mainnet196TransistorCatalogIDDefault
}

// mintProcessorByTapeout mints a circuit via operator-signed transistor purchase + tapeout.
func mintProcessorByTapeout(
	ctx context.Context,
	chain ChainClient,
	read *FoundryClient,
	processor string,
	wantChainID uint64,
) (tapeoutTx string, err error) {
	chainID, err := read.ChainID(ctx)
	if err != nil {
		return "", err
	}
	if chainID != wantChainID {
		return "", fmt.Errorf(
			"%w: got %d want %d",
			ErrChainIDMismatch,
			chainID,
			wantChainID,
		)
	}
	processor, err = parseEthAddress(processor)
	if err != nil {
		return "", err
	}

	transistorsRaw, err := read.Call(ctx, processor, "transistors()(address)")
	if err != nil {
		return "", fmt.Errorf("processor transistors: %w", err)
	}
	transistors, err := parseEthAddress(strings.Fields(transistorsRaw)[0])
	if err != nil {
		return "", fmt.Errorf("processor transistors: %w", err)
	}
	tapeoutFeeRaw, err := read.Call(ctx, processor, "TAPEOUT_FEE()(uint256)")
	if err != nil {
		return "", fmt.Errorf("TAPEOUT_FEE: %w", err)
	}
	tapeoutFee, err := parseUintDecimal(strings.Fields(tapeoutFeeRaw)[0])
	if err != nil {
		return "", err
	}
	transistorMintWei, err := tapekitTransistorMintValueWei(ctx, read, transistors)
	if err != nil {
		return "", err
	}

	catalogID := resolveMainnet196TransistorCatalogID()
	publishLog(
		"tapeout on processor %s (buy catalog %s ×%s NAND + tapeout)…",
		processor,
		catalogID,
		mainnet196TapeoutMinNand,
	)
	transistorTx, transistorErr := chain.SendWithKey(ctx, "0x", transistors, mainnet196TransistorMintSig, transistorMintWei,
		catalogID, mainnet196TapeoutMinNand)
	if err := tolerateOperatorTxLag(transistorTx, transistorErr, "transistor mint"); err != nil {
		return transistorTx, err
	}

	tapeoutTx, tapeoutErr := chain.SendWithKey(ctx, "0x", processor, mainnet196TapeoutSig, fmt.Sprintf("%d", tapeoutFee),
		mainnet196TapeoutNetlistHex, mainnet196TapeoutNIn, mainnet196TapeoutNOut)
	if err := tolerateOperatorTxLag(tapeoutTx, tapeoutErr, "tapeout"); err != nil {
		return tapeoutTx, err
	}
	if tapeoutTx == "" {
		return "", fmt.Errorf("tapeout: no transaction hash from cast")
	}
	if tapeoutErr == nil {
		publishLog("tapeout tx %s", tapeoutTx)
	}
	return tapeoutTx, nil
}

func mintMainnet196ProcessorByTapeout(
	ctx context.Context,
	chain ChainClient,
	read *FoundryClient,
	processor string,
) (string, error) {
	return mintProcessorByTapeout(ctx, chain, read, processor, mainnet196ExpectedChainID)
}

func openTapekitProcessorIfNeeded(
	ctx context.Context,
	chain ChainClient,
	read *FoundryClient,
	addrs harnessAddrs,
	tokenID, operatorAddress string,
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
	if !strings.EqualFold(owner, operatorAddress) {
		return "", fmt.Errorf(
			"operator %s is not holder for token %s (owner %s)",
			operatorAddress,
			tokenID,
			owner,
		)
	}
	openFee := resolveTapekitOpenFeeWeiForOpener(ctx, read, addrs.Opener)
	publishLog("opening processor token %s (operator holder)…", tokenID)
	tx, openErr := chain.SendWithKey(ctx, "0x", addrs.Opener, "open(address,uint256)", openFee, addrs.Processor, tokenID)
	if err := tolerateOperatorTxLag(tx, openErr, fmt.Sprintf("open token %s", tokenID)); err != nil {
		return tx, err
	}
	return tx, nil
}

func processorTokenAfterTapeout(
	ctx context.Context,
	read *FoundryClient,
	processor string,
	before uint64,
) (string, bool) {
	raw, err := read.Call(ctx, processor, "nextTokenId()(uint256)")
	if err != nil {
		return "", false
	}
	tid, err := parseUintDecimal(strings.Fields(raw)[0])
	if err != nil || tid <= before {
		return "", false
	}
	return fmt.Sprintf("%d", tid), true
}

func waitNewProcessorTokenAfterMint(
	ctx context.Context,
	read *FoundryClient,
	processor string,
	txHash string,
	before uint64,
) (string, error) {
	if txHash != "" {
		if err := foundry.TryTxReceiptSuccessful(read.Bin, read.RPC, txHash); err == nil {
			if id, err := parseProcessorMintTokenID(read.Bin, read.RPC, txHash, processor); err == nil && id > before {
				tokenID := fmt.Sprintf("%d", id)
				publishLog("minted processor token %s (from receipt)", tokenID)
				return tokenID, nil
			}
			if tokenID, ok := processorTokenAfterTapeout(ctx, read, processor, before); ok {
				publishLog("minted processor token %s (from nextTokenId)", tokenID)
				return tokenID, nil
			}
		} else {
			publishLog("tapeout receipt not ready (%v); probing processor tokens", err)
		}
	}

	want := before + 1
	const attempts = 36
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		if tokenID, ok := processorTokenAfterTapeout(ctx, read, processor, before); ok {
			publishLog("minted processor token %s (from nextTokenId)", tokenID)
			return tokenID, nil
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
	if txHash != "" {
		if err := foundry.TryTxReceiptSuccessful(read.Bin, read.RPC, txHash); err != nil {
			return "", fmt.Errorf("tapeout %s", err)
		}
	}
	return "", fmt.Errorf("mint not visible on rpc (highest token still %d)", before)
}

func isOpenHardFailure(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "outoffunds") ||
		strings.Contains(msg, "insufficient funds") ||
		strings.Contains(msg, "insufficient operator") ||
		errors.Is(err, ErrInsufficientOperatorGas)
}

func openMainnet196ProcessorIfNeeded(
	ctx context.Context,
	chain ChainClient,
	read *FoundryClient,
	addrs harnessAddrs,
	tokenID, operatorAddress string,
) (string, error) {
	return openTapekitProcessorIfNeeded(ctx, chain, read, addrs, tokenID, operatorAddress)
}

const testnet1952ExpectedChainID = uint64(1952)

func processorSupportsTapekitTapeout(ctx context.Context, read *FoundryClient, processor string) (bool, error) {
	processor, err := parseEthAddress(processor)
	if err != nil {
		return false, err
	}
	_, err = read.Call(ctx, processor, "transistors()(address)")
	if err != nil {
		return false, nil
	}
	_, err = read.Call(ctx, processor, "TAPEOUT_FEE()(uint256)")
	return err == nil, nil
}

func resolveMainnet196ChainIDFromEnv() uint64 {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_CHAIN_ID"))
	if raw == "" {
		return mainnet196ExpectedChainID
	}
	n, err := strconv.ParseUint(raw, 10, 64)
	if err != nil || n == 0 {
		return mainnet196ExpectedChainID
	}
	return n
}