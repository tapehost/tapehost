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
	mainnetForkExpectedChainIDDefault = uint64(196)
	mainnetForkTapeoutSig             = "tapeout(bytes,uint32,uint32)"
	mainnetForkTransistorMintSig      = "mint(uint256,uint256,bytes)"
	// NAND(2,3) — TapeOut u24 wire encoding (7 bytes); see TapeOut netlist docs.
	mainnetForkTapeoutNetlistHex = "0x00000002000003"
	mainnetForkTransferTokenIDsDefault  = "11,12,13,14"
	mainnetForkTapeoutNIn        = "2"
	mainnetForkTapeoutNOut       = "1"
	mainnetForkTapeoutMinNand    = "3"
	mainnetForkContractGas       = uint64(8_000_000)
	mainnetForkOpenFeeWei        = "80000000000000000"
	mainnetForkImpersonateBalanceWei = "0x3635C9ADC5DEA00000"
	mainnetForkAnvilMinter       = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
)

func resolveMainnetForkExpectedChainID() uint64 {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_CHAIN_ID"))
	if raw == "" {
		return mainnetForkExpectedChainIDDefault
	}
	n, err := strconv.ParseUint(raw, 10, 64)
	if err != nil || n == 0 {
		return mainnetForkExpectedChainIDDefault
	}
	return n
}

func mainnetForkChainIDHint() string {
	return "restart local Anvil with: anvil --optimism --chain-id 196 --fork-url https://rpc.xlayer.tech --host 127.0.0.1 --port 8545"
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
				"processor mint tx %s did not succeed on fork: %w",
				txHash,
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
	return foundry.CastSendUnlockedTx(bin, rpc, from, contract, sig, valueWei, gas, callArgs...)
}

func resolveMainnetForkMintMode() string {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_MINT_MODE"))
	if raw == "" {
		return "transfer"
	}
	return raw
}

func resolveMainnetForkTransferTokenIDs() []string {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_TRANSFER_TOKEN_IDS"))
	if raw == "" {
		if one := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_TRANSFER_TOKEN_ID")); one != "" {
			return []string{one}
		}
		raw = mainnetForkTransferTokenIDsDefault
	}
	var out []string
	for _, part := range strings.Split(raw, ",") {
		part = strings.TrimSpace(part)
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}

func mainnetForkTransistorMintValueWei(ctx context.Context, read *FoundryClient, transistors string) (string, error) {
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
	nNand, err := parseUintDecimal(mainnetForkTapeoutMinNand)
	if err != nil {
		return "", err
	}
	total := mintPrice*nNand + protoFee
	return fmt.Sprintf("%d", total), nil
}

// mintMainnetProcessorOnFork acquires an OrderGuard circuit NFT on a local mainnet fork.
// tokenID is set for transfer mode; tapeout leaves it empty for receipt parsing.
func mintMainnetProcessorOnFork(
	ctx context.Context,
	read *FoundryClient,
	processor, operatorAddress string,
) (processorOut, txHash, tokenID string, err error) {
	switch resolveMainnetForkMintMode() {
	case "transfer":
		return mintMainnetProcessorOnForkByTransfer(ctx, read, processor, operatorAddress)
	case "tapeout":
		processorOut, txHash, err = mintMainnetProcessorOnForkByTapeout(ctx, read, processor, operatorAddress)
		return processorOut, txHash, "", err
	default:
		return "", "", "", fmt.Errorf(
			"unsupported TAPEHOST_MAINNET_FORK_MINT_MODE %q (use transfer or tapeout)",
			resolveMainnetForkMintMode(),
		)
	}
}

func mintMainnetProcessorOnForkByTransfer(
	ctx context.Context,
	read *FoundryClient,
	processor, operatorAddress string,
) (processorOut, transferTx, tokenID string, err error) {
	processor, err = parseEthAddress(processor)
	if err != nil {
		return "", "", "", err
	}
	operatorAddress, err = parseEthAddress(operatorAddress)
	if err != nil {
		return "", "", "", err
	}
	var holder string
	tokenID, holder, err = pickMainnetForkTransferToken(ctx, read, processor, operatorAddress)
	if err != nil {
		return processor, "", "", err
	}
	if strings.EqualFold(holder, operatorAddress) {
		publishLog("mainnet fork: operator already holds processor token %s", tokenID)
		return processor, "", tokenID, nil
	}
	publishLog(
		"mainnet fork transfer mint: token %s from %s → operator %s (impersonation)",
		tokenID,
		holder,
		operatorAddress,
	)
	if err := read.Impersonate(ctx, holder); err != nil {
		return processor, "", tokenID, fmt.Errorf("impersonate holder %s: %w", holder, err)
	}
	defer func() { _ = read.StopImpersonate(ctx, holder) }()
	if err := read.SetBalance(ctx, holder, mainnetForkImpersonateBalanceWei); err != nil {
		return processor, "", tokenID, fmt.Errorf("fund holder on fork: %w", err)
	}
	transferTx, err = castSendUnlockedWithGas(
		read.Bin,
		read.RPC,
		holder,
		processor,
		"safeTransferFrom(address,address,uint256)",
		"",
		mainnetForkContractGas,
		holder,
		operatorAddress,
		tokenID,
	)
	if err != nil {
		return processor, transferTx, tokenID, fmt.Errorf("transfer circuit %s to operator: %w", tokenID, err)
	}
	return processor, transferTx, tokenID, nil
}

func pickMainnetForkTransferToken(
	ctx context.Context,
	read *FoundryClient,
	processor, operator string,
) (tokenID, holder string, err error) {
	operator = strings.ToLower(strings.TrimSpace(operator))
	var fallbackID, fallbackHolder string
	for _, id := range resolveMainnetForkTransferTokenIDs() {
		ownerRaw, err := read.Call(ctx, processor, "ownerOf(uint256)(address)", id)
		if err != nil {
			continue
		}
		owner, err := parseEthAddress(ownerRaw)
		if err != nil {
			continue
		}
		if strings.EqualFold(owner, operator) {
			if fallbackID == "" {
				fallbackID, fallbackHolder = id, owner
			}
			continue
		}
		return id, owner, nil
	}
	if fallbackID != "" {
		return fallbackID, fallbackHolder, nil
	}
	return "", "", fmt.Errorf(
		"no mainnet-fork transfer token available (set TAPEHOST_MAINNET_FORK_TRANSFER_TOKEN_IDS; default %s)",
		mainnetForkTransferTokenIDsDefault,
	)
}

func mintMainnetProcessorOnForkByTapeout(
	ctx context.Context,
	read *FoundryClient,
	processor, operatorAddress string,
) (processorOut, tapeoutTx string, err error) {
	chainID, err := read.ChainID(ctx)
	if err != nil {
		return "", "", err
	}
	want := resolveMainnetForkExpectedChainID()
	if chainID != want {
		return "", "", fmt.Errorf(
			"mainnet fork RPC chain id %d (need %d). Use an X Layer mainnet fork — %s",
			chainID,
			want,
			mainnetForkChainIDHint(),
		)
	}
	processor, err = parseEthAddress(processor)
	if err != nil {
		return "", "", err
	}

	minter := mainnetForkAnvilMinter
	if err := read.Impersonate(ctx, minter); err != nil {
		return "", "", fmt.Errorf("impersonate minter %s: %w", minter, err)
	}
	defer func() { _ = read.StopImpersonate(ctx, minter) }()
	if err := read.SetBalance(ctx, minter, mainnetForkImpersonateBalanceWei); err != nil {
		return "", "", fmt.Errorf("fund minter on fork: %w", err)
	}

	transistorsRaw, err := read.Call(ctx, processor, "transistors()(address)")
	if err != nil {
		return "", "", fmt.Errorf("processor transistors: %w", err)
	}
	transistors, err := parseEthAddress(strings.Fields(transistorsRaw)[0])
	if err != nil {
		return "", "", fmt.Errorf("processor transistors: %w", err)
	}
	tapeoutFeeRaw, err := read.Call(ctx, processor, "TAPEOUT_FEE()(uint256)")
	if err != nil {
		return "", "", fmt.Errorf("TAPEOUT_FEE: %w", err)
	}
	tapeoutFee, err := parseUintDecimal(strings.Fields(tapeoutFeeRaw)[0])
	if err != nil {
		return "", "", err
	}
	transistorMintWei, err := mainnetForkTransistorMintValueWei(ctx, read, transistors)
	if err != nil {
		return "", "", err
	}

	before, err := highestContiguousProcessorTokenID(ctx, read, processor)
	if err != nil {
		before = 0
	}

	publishLog("tapeout on mainnet fork processor %s (buy %s NAND + tapeout)…", processor, mainnetForkTapeoutMinNand)
	if _, err := castSendUnlockedWithGas(
		read.Bin,
		read.RPC,
		minter,
		transistors,
		mainnetForkTransistorMintSig,
		transistorMintWei,
		mainnetForkContractGas,
		"0",
		mainnetForkTapeoutMinNand,
		"0x",
	); err != nil {
		return processor, "", fmt.Errorf("transistor mint: %w", err)
	}

	tapeoutTx, err = castSendUnlockedWithGas(
		read.Bin,
		read.RPC,
		minter,
		processor,
		mainnetForkTapeoutSig,
		fmt.Sprintf("%d", tapeoutFee),
		mainnetForkContractGas,
		mainnetForkTapeoutNetlistHex,
		mainnetForkTapeoutNIn,
		mainnetForkTapeoutNOut,
	)
	if err != nil {
		return processor, tapeoutTx, fmt.Errorf("tapeout: %w", err)
	}
	if tapeoutTx == "" {
		return processor, "", fmt.Errorf("tapeout: no transaction hash from cast")
	}
	publishLog("tapeout tx %s", tapeoutTx)
	if err := foundry.TxReceiptSuccessful(read.Bin, read.RPC, tapeoutTx); err != nil {
		return processor, tapeoutTx, fmt.Errorf("tapeout reverted on fork: %w", err)
	}

	tokenID := fmt.Sprintf("%d", before+1)
	if id, perr := parseProcessorMintTokenID(read.Bin, read.RPC, tapeoutTx, processor); perr == nil && id > 0 {
		tokenID = fmt.Sprintf("%d", id)
	}

	operatorAddress, err = parseEthAddress(operatorAddress)
	if err != nil {
		return processor, tapeoutTx, err
	}
	if !strings.EqualFold(minter, operatorAddress) {
		publishLog("transferring circuit %s to operator %s…", tokenID, operatorAddress)
		_, err = castSendUnlockedWithGas(
			read.Bin,
			read.RPC,
			minter,
			processor,
			"safeTransferFrom(address,address,uint256)",
			"",
			mainnetForkContractGas,
			minter,
			operatorAddress,
			tokenID,
		)
		if err != nil {
			return processor, tapeoutTx, fmt.Errorf("transfer circuit to operator: %w", err)
		}
	}

	return processor, tapeoutTx, nil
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
		mainnetForkContractGas,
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

func ensureMainnetForkOperatorBalance(ctx context.Context, read *FoundryClient, operator string) error {
	operator, err := parseEthAddress(operator)
	if err != nil {
		return err
	}
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_OPERATOR_FUND_WEI"))
	if raw == "" {
		raw = mainnetForkImpersonateBalanceWei
	}
	if err := read.SetBalance(ctx, operator, raw); err != nil {
		return fmt.Errorf("fund operator on mainnet fork: %w", err)
	}
	publishLog("funded operator %s on mainnet fork for delegated uploads", operator)
	return nil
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