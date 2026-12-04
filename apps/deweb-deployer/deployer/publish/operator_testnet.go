package publish

import (
	"context"
	"fmt"
	"strings"

	"tapeout/apps/shared/env"
)

func publishOperatorTestnet1952(ctx context.Context, req PublishRequest, arts []Artifact) (PublishResult, error) {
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
			rpc = cfg.XLayerTestnetRPC
		}
		if root == "" {
			root = cfg.RepoRoot
		}
	}
	read := &FoundryClient{Bin: bin, RPC: rpc}

	if req.ContainerPolicy == ContainerReuseExisting && req.chain != nil {
		txSigner := &operatorTxSigner{req: req, testChain: req.chain}
		return publishOperatorReuse(ctx, req, arts, read, txSigner)
	}

	signing := resolveOperatorSigningClient(&req)
	if req.signing != nil {
		signing = req.signing
	}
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

	addrs, err := loadHarnessAddrs(root)
	if err != nil {
		return PublishResult{}, err
	}
	if tapekit, err := processorSupportsTapekitTapeout(ctx, read, addrs.Processor); err != nil {
		return PublishResult{}, err
	} else if tapekit {
		res, err := publishOperatorTestnetTapekitNew(ctx, req, arts, chain, read, txSigner, addrs)
		if err != nil {
			return res, err
		}
		if req.PatchViewerDefaults {
			if warn := PatchTestnetViewerDefaults(root, res.Container, res.TokenID); warn != nil {
				return res, fmt.Errorf("published ok but viewer patch failed: %w", warn)
			}
		}
		res = operatorFinalizeTapeBinding(ctx, read, txSigner, req, addrs, res)
		return res, nil
	}
	p := &testnetHarnessPublisher{
		client: chain,
		bin:    bin,
		rpc:    rpc,
		req:    req,
		addrs:  addrs,
		pk:     "0x",
	}
	res, err := p.publish(ctx, arts)
	if err != nil {
		return res, err
	}
	if req.PatchViewerDefaults {
		if warn := PatchTestnetViewerDefaults(root, res.Container, res.TokenID); warn != nil {
			return res, fmt.Errorf("published ok but viewer patch failed: %w", warn)
		}
	}
	res = operatorFinalizeTapeBinding(ctx, read, txSigner, req, addrs, res)
	return res, nil
}

func publishOperatorReuse(
	ctx context.Context,
	req PublishRequest,
	arts []Artifact,
	read *FoundryClient,
	txSigner *operatorTxSigner,
) (PublishResult, error) {
	root := req.RepoRoot
	if root == "" {
		cfg, err := env.Load()
		if err != nil {
			return PublishResult{}, err
		}
		root = cfg.RepoRoot
	}
	registry := req.SiteRegistry
	if registry == "" {
		addrs, err := loadAddrsForOperatorProfile(root, req.Profile)
		if err != nil {
			return PublishResult{}, err
		}
		registry = addrs.SiteRegistry
	}
	processor := req.Processor
	tokenID := req.TokenID

	chainReader := ChainClient(read)
	if req.chain != nil {
		chainReader = req.chain
	}
	chainID, err := chainReader.ChainID(ctx)
	if err != nil {
		return PublishResult{}, err
	}
	txSigner.chainID = chainID
	if req.Profile == ProfileOperatorTestnet1952 && chainID != 1952 {
		return PublishResult{}, fmt.Errorf("%w: got %d want 1952", ErrChainIDMismatch, chainID)
	}

	callClient := ChainClient(read)
	if req.chain != nil {
		callClient = req.chain
	}
	owner, err := callClient.Call(ctx, processor, "ownerOf(uint256)(address)", tokenID)
	if err != nil {
		return PublishResult{}, err
	}
	if !strings.EqualFold(strings.TrimSpace(parseAddressLoose(owner)), strings.TrimSpace(req.OperatorAddress)) {
		return PublishResult{}, fmt.Errorf(
			"operator %s is not NFT holder for token %s (owner %s); run legacy site migration",
			req.OperatorAddress,
			tokenID,
			owner,
		)
	}

	addrs, err := loadAddrsForOperatorProfile(root, req.Profile)
	if err != nil {
		return PublishResult{}, err
	}
	req.SiteRegistry = registry
	publishClient := ChainClient(read)
	if req.chain != nil {
		publishClient = req.chain
	}
	res, err := (&operatorDelegatedPublisher{
		client:   publishClient,
		req:      req,
		txSigner: txSigner,
		chainID:  chainID,
	}).publish(ctx, arts)
	if err != nil {
		return res, err
	}
	res = operatorFinalizeTapeBinding(ctx, read, txSigner, req, addrs, res)
	return res, nil
}

func parseAddressLoose(raw string) string {
	addr, err := parseEthAddress(raw)
	if err != nil {
		return strings.TrimSpace(raw)
	}
	return addr
}