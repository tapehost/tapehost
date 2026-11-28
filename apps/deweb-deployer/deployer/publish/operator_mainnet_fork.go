package publish

import (
	"context"
	"fmt"

	"tapeout/apps/shared/env"
)

func publishOperatorMainnetFork(ctx context.Context, req PublishRequest, arts []Artifact) (PublishResult, error) {
	bin := req.FoundryBin
	rpc := req.RPC
	root := req.RepoRoot
	if bin == "" || rpc == "" || root == "" {
		cfg, err := env.Load()
		if err != nil {
			return PublishResult{}, err
		}
		if bin == "" {
			bin = cfg.FoundryBin
		}
		if rpc == "" {
			rpc = env.LocalAnvilRPC()
		}
		if root == "" {
			root = cfg.RepoRoot
		}
	}
	read := &FoundryClient{Bin: bin, RPC: rpc}
	signing := resolveOperatorSigningClient(&req)
	if signing == nil {
		return PublishResult{}, fmt.Errorf("%w: TAPEHOST_API_URL and signing token required", ErrOperatorPublishMeta)
	}
	txSigner := newOperatorTxSigner(req, bin, rpc, signing)
	chainID, err := read.ChainID(ctx)
	if err != nil {
		return PublishResult{}, err
	}
	txSigner.chainID = chainID

	chain := newOperatorSigningChain(read, txSigner)

	if req.ContainerPolicy == ContainerReuseExisting {
		return publishOperatorReuse(ctx, req, arts, read, txSigner)
	}

	addrs, err := loadMainnetForkAddrs(root)
	if err != nil {
		return PublishResult{}, err
	}
	res, err := publishMainnetForkOperatorNew(ctx, req, arts, chain, read, txSigner, addrs)
	if err != nil {
		return res, err
	}
	res = operatorFinalizeTapeBinding(ctx, read, txSigner, req, addrs, res)
	return res, nil
}