package verify

import (
	"context"
	"flag"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/ethclient"

	"tapeout/apps/shared/env"
)

// Env runs read-only RPC and protocol bytecode checks.
func Env(args []string) error {
	fs := flag.NewFlagSet("verify-env", flag.ExitOnError)
	rpcFlag := fs.String("rpc", "", "JSON-RPC URL (optional)")
	_ = fs.Parse(args)

	cfg, err := env.Load()
	if err != nil {
		return err
	}

	target := os.Getenv("VERIFY_TARGET")
	rpc := *rpcFlag
	if target == "" {
		if rpc != "" {
			target = "local-fork"
		} else {
			target = "public"
		}
	}
	switch target {
	case "public":
		if rpc == "" {
			rpc = cfg.XLayerTestnetRPC
		}
	case "local-fork":
		if rpc == "" {
			rpc = cfg.LocalRPC
		}
	default:
		return fmt.Errorf("VERIFY_TARGET must be 'public' or 'local-fork', got %q", target)
	}

	allowEmpty := os.Getenv("ALLOW_EMPTY_PROTOCOL") == "1"

	expectChainID := cfg.ChainID
	if target == "local-fork" {
		if s := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_CHAIN_ID")); s != "" {
			if n, err := strconv.ParseUint(s, 10, 64); err == nil && n > 0 {
				expectChainID = n
			}
		}
	}

	fmt.Println("== verify-env ==")
	fmt.Printf("target: %s\n", target)
	fmt.Printf("rpc:    %s\n", rpc)
	fmt.Printf("expect chainId: %d\n", expectChainID)
	fmt.Printf("fork source (for local): %s (mainnet chain 196)\n", cfg.AnvilForkURL)
	fmt.Println()

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	client, err := ethclient.DialContext(ctx, rpc)
	if err != nil {
		return fmt.Errorf("dial rpc: %w", err)
	}
	defer client.Close()

	fail := 0
	warn := 0
	pass := func(msg string) { fmt.Println("PASS:", msg) }
	failf := func(msg string) { fmt.Println("FAIL:", msg); fail++ }
	warnf := func(msg string) { fmt.Println("WARN:", msg); warn++ }

	chainID, err := client.ChainID(ctx)
	if err != nil {
		failf("chain id: rpc error")
	} else if chainID.Uint64() == expectChainID {
		pass(fmt.Sprintf("chain id == %d", expectChainID))
	} else {
		failf(fmt.Sprintf("chain id == %s, expected %d", chainID.String(), expectChainID))
	}

	block, err := client.BlockNumber(ctx)
	if err != nil {
		failf("could not read block number from RPC")
	} else {
		pass(fmt.Sprintf("eth_blockNumber == %d", block))
	}

	gas, err := client.SuggestGasPrice(ctx)
	if err != nil {
		failf("could not read gas price")
	} else {
		pass(fmt.Sprintf("gas price readable (%s wei)", gas.String()))
	}

	hasCode := func(addr string) bool {
		code, err := client.CodeAt(ctx, common.HexToAddress(addr), nil)
		return err == nil && len(code) > 0
	}

	checkProto := func(label, addr string) {
		if hasCode(addr) {
			pass(fmt.Sprintf("%s has code at %s", label, addr))
			return
		}
		if target == "local-fork" {
			failf(fmt.Sprintf("%s has no code at %s (start local Anvil with fork — see README)", label, addr))
		} else if allowEmpty {
			warnf(fmt.Sprintf("%s has no code at %s (expected on bare public 1952 until protocol deploy)", label, addr))
		} else {
			failf(fmt.Sprintf("%s has no code at %s (bare public 1952; set ALLOW_EMPTY_PROTOCOL=1 to warn-only)", label, addr))
		}
	}

	a := cfg.Addresses
	checkProto("factory", a.Factory)
	checkProto("opener", a.Opener)
	checkProto("siteRegistry", a.SiteRegistry)
	checkProto("domainBinding", a.DomainBinding)

	if hasCode(a.Create2Deployer) {
		pass("CREATE2 deployer present at " + a.Create2Deployer)
	} else {
		warnf("CREATE2 deployer missing at " + a.Create2Deployer + " (TapeKit hub deterministic deploy unavailable)")
	}
	if hasCode(a.Multicall3) {
		pass("Multicall3 present at " + a.Multicall3)
	} else {
		warnf("Multicall3 missing at " + a.Multicall3)
	}

	fmt.Println()
	if fail == 0 {
		if warn > 0 {
			fmt.Println("CHECKS PASSED WITH WARNINGS")
		} else {
			fmt.Println("ALL CHECKS PASS")
		}
		return nil
	}
	fmt.Println("ONE OR MORE CHECKS FAILED")
	return fmt.Errorf("%d check(s) failed", fail)
}

// CastCheck is a read-only RPC helper (chain-id, block-number, gas-price, code).
func CastCheck(args []string) error {
	if len(args) < 2 {
		return fmt.Errorf("usage: cast-check <rpc-url> <chain-id|block-number|gas-price|code> [address]")
	}
	rpc := args[0]
	cmd := args[1]
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	client, err := ethclient.DialContext(ctx, rpc)
	if err != nil {
		return err
	}
	defer client.Close()

	switch cmd {
	case "chain-id":
		id, err := client.ChainID(ctx)
		if err != nil {
			return err
		}
		fmt.Println(id.String())
	case "block-number":
		n, err := client.BlockNumber(ctx)
		if err != nil {
			return err
		}
		fmt.Println(n)
	case "gas-price":
		g, err := client.SuggestGasPrice(ctx)
		if err != nil {
			return err
		}
		fmt.Println(g.String())
	case "code":
		if len(args) < 3 {
			return fmt.Errorf("address required for code")
		}
		code, err := client.CodeAt(ctx, common.HexToAddress(args[2]), nil)
		if err != nil {
			return err
		}
		if len(code) == 0 {
			fmt.Println("0x")
			return nil
		}
		fmt.Println("0x" + strings.ToLower(common.Bytes2Hex(code)))
	default:
		return fmt.Errorf("unknown command: %s", cmd)
	}
	return nil
}