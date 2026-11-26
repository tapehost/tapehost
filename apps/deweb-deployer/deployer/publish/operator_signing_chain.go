package publish

import "context"

// operatorSigningChain implements ChainClient using RPC reads + operator-signed sends.
type operatorSigningChain struct {
	read   *FoundryClient
	signer *operatorTxSigner
}

func newOperatorSigningChain(read *FoundryClient, signer *operatorTxSigner) *operatorSigningChain {
	return &operatorSigningChain{read: read, signer: signer}
}

func (c *operatorSigningChain) ChainID(ctx context.Context) (uint64, error) {
	return c.read.ChainID(ctx)
}

func (c *operatorSigningChain) Call(ctx context.Context, contract, sig string, args ...string) (string, error) {
	return c.read.Call(ctx, contract, sig, args...)
}

func (c *operatorSigningChain) Send(ctx context.Context, from, contract, sig, valueWei string, args ...string) (string, error) {
	_ = from
	return c.signer.sendContractCall(ctx, contract, sig, valueWei, args...)
}

func (c *operatorSigningChain) SendWithKey(
	ctx context.Context,
	_privateKey, contract, sig, valueWei string,
	args ...string,
) (string, error) {
	_ = _privateKey
	return c.signer.sendContractCall(ctx, contract, sig, valueWei, args...)
}

func (c *operatorSigningChain) Impersonate(ctx context.Context, address string) error {
	return c.read.Impersonate(ctx, address)
}

func (c *operatorSigningChain) StopImpersonate(ctx context.Context, address string) error {
	return c.read.StopImpersonate(ctx, address)
}

func (c *operatorSigningChain) SetBalance(ctx context.Context, address, weiHex string) error {
	return c.read.SetBalance(ctx, address, weiHex)
}