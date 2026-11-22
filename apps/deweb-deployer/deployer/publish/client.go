package publish

import (
	"context"
	"strings"

	"tapeout/apps/shared/foundry"
)

// ChainClient performs read-only and mutating RPC operations (mockable in tests).
type ChainClient interface {
	ChainID(ctx context.Context) (uint64, error)
	Call(ctx context.Context, contract, sig string, args ...string) (string, error)
	Send(ctx context.Context, from, contract, sig, valueWei string, args ...string) (txHash string, err error)
	SendWithKey(ctx context.Context, privateKey, contract, sig, valueWei string, args ...string) (txHash string, err error)
	Impersonate(ctx context.Context, address string) error
	StopImpersonate(ctx context.Context, address string) error
	SetBalance(ctx context.Context, address, weiHex string) error
}

// FoundryClient implements ChainClient using cast/anvil helpers.
type FoundryClient struct {
	Bin string
	RPC string
}

func (c *FoundryClient) ChainID(ctx context.Context) (uint64, error) {
	_ = ctx
	out, err := foundry.CastOutput(c.Bin, c.RPC, "chain-id")
	if err != nil {
		return 0, err
	}
	return parseUintDecimal(out)
}

func (c *FoundryClient) Call(ctx context.Context, contract, sig string, args ...string) (string, error) {
	_ = ctx
	callArgs := append([]string{"call", contract, sig}, args...)
	return foundry.CastOutput(c.Bin, c.RPC, callArgs...)
}

func (c *FoundryClient) Send(ctx context.Context, from, contract, sig, valueWei string, args ...string) (string, error) {
	_ = ctx
	return foundry.CastSendTx(c.Bin, c.RPC, from, contract, sig, valueWei, args...)
}

func (c *FoundryClient) SendWithKey(ctx context.Context, privateKey, contract, sig, valueWei string, args ...string) (string, error) {
	_ = ctx
	return foundry.CastSendWithKeyTx(c.Bin, c.RPC, privateKey, contract, sig, valueWei, args...)
}

func (c *FoundryClient) Impersonate(ctx context.Context, address string) error {
	_ = ctx
	return foundry.CastRPC(c.Bin, c.RPC, "anvil_impersonateAccount", address)
}

func (c *FoundryClient) StopImpersonate(ctx context.Context, address string) error {
	_ = ctx
	return foundry.CastRPC(c.Bin, c.RPC, "anvil_stopImpersonatingAccount", address)
}

func (c *FoundryClient) SetBalance(ctx context.Context, address, weiHex string) error {
	_ = ctx
	return foundry.CastRPC(c.Bin, c.RPC, "anvil_setBalance", address, weiHex)
}

func normalizePK(pk string) string {
	pk = strings.TrimSpace(pk)
	if strings.HasPrefix(pk, "0x") {
		return pk
	}
	return "0x" + pk
}