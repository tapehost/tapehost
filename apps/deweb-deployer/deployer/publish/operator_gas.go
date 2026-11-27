package publish

import (
	"context"
	"fmt"
	"math/big"
	"os"
	"strconv"
	"strings"

	"tapeout/apps/shared/foundry"
)

func operatorGasMarginBps() int64 {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_OPERATOR_GAS_MARGIN_BPS"))
	if raw == "" {
		return 1500
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n < 0 {
		return 1500
	}
	return n
}

func operatorMinBalanceWei() *big.Int {
	raw := strings.TrimSpace(os.Getenv("TAPEHOST_OPERATOR_MIN_BALANCE_WEI"))
	if raw == "" {
		return big.NewInt(1_000_000_000_000_000) // 0.001 ETH/OKB
	}
	v, ok := new(big.Int).SetString(raw, 10)
	if !ok {
		return big.NewInt(1_000_000_000_000_000)
	}
	return v
}

func assertOperatorGasBudget(ctx context.Context, bin, rpc, operator string, estimatedGas uint64) error {
	_ = ctx
	balRaw, err := foundry.CastOutput(bin, rpc, "balance", operator)
	if err != nil {
		return err
	}
	bal := new(big.Int)
	if _, ok := bal.SetString(strings.TrimSpace(strings.Fields(balRaw)[0]), 10); !ok {
		return fmt.Errorf("parse operator balance: %q", balRaw)
	}
	min := operatorMinBalanceWei()
	if bal.Cmp(min) < 0 {
		return fmt.Errorf("%w: balance %s below minimum %s", ErrInsufficientOperatorGas, bal.String(), min.String())
	}
	gasPriceRaw, err := foundry.CastOutput(bin, rpc, "gas-price")
	if err != nil {
		return err
	}
	gasPrice := new(big.Int)
	if _, ok := gasPrice.SetString(strings.TrimSpace(gasPriceRaw), 10); !ok {
		return fmt.Errorf("parse gas price: %q", gasPriceRaw)
	}
	need := new(big.Int).Mul(gasPrice, big.NewInt(int64(estimatedGas)))
	margin := big.NewInt(10000 + operatorGasMarginBps())
	need.Mul(need, margin)
	need.Div(need, big.NewInt(10000))
	if bal.Cmp(need) < 0 {
		return fmt.Errorf("%w: need ≥%s wei, have %s", ErrInsufficientOperatorGas, need.String(), bal.String())
	}
	return nil
}