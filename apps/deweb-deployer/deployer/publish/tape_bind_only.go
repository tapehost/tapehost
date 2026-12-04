package publish

import (
	"context"
	"fmt"
	"strings"
	"time"

	"tapeout/apps/shared/env"
)

func applyTapeUrlReady(res *PublishResult) {
	if res == nil || res.TapeBinding == nil {
		return
	}
	switch res.TapeBinding.Status {
	case "bound", "already_live":
		res.TapeUrlReady = true
	}
}

func siteRegistryPathCount(ctx context.Context, client ChainClient, registry, container string) (uint64, error) {
	if strings.TrimSpace(registry) == "" {
		return 0, fmt.Errorf("site registry required")
	}
	raw, err := client.Call(ctx, registry, "pathCount(address)(uint256)", container)
	if err != nil {
		return 0, err
	}
	return parseUintDecimal(raw)
}

func publishOperatorTapeBindOnly(
	ctx context.Context,
	req PublishRequest,
) (PublishResult, error) {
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
			req.Profile = normalizePublishProfile(req.Profile)
			if req.Profile == ProfileOperatorMainnet196 {
				rpc = cfg.XLayerMainnetRPC
			} else {
				rpc = cfg.XLayerTestnetRPC
			}
		}
		if root == "" {
			root = cfg.RepoRoot
		}
	}
	read := req.chain
	if read == nil {
		read = &FoundryClient{Bin: bin, RPC: rpc}
	}

	container := strings.TrimSpace(req.Container)
	processor := strings.TrimSpace(req.Processor)
	tokenID := strings.TrimSpace(req.TokenID)
	if container == "" || processor == "" || tokenID == "" {
		return PublishResult{}, ErrOperatorReuseRequired
	}

	owner, err := read.Call(ctx, processor, "ownerOf(uint256)(address)", tokenID)
	if err != nil {
		return PublishResult{}, err
	}
	if !strings.EqualFold(parseAddressLoose(owner), strings.TrimSpace(req.OperatorAddress)) {
		return PublishResult{}, fmt.Errorf(
			"operator %s is not NFT holder for token %s (owner %s)",
			req.OperatorAddress,
			tokenID,
			owner,
		)
	}

	addrs, err := loadAddrsForOperatorProfile(root, req.Profile)
	if err != nil {
		return PublishResult{}, err
	}
	registry := strings.TrimSpace(req.SiteRegistry)
	if registry == "" {
		registry = addrs.SiteRegistry
	}
	pathCount, err := siteRegistryPathCount(ctx, read, registry, container)
	if err != nil {
		return PublishResult{}, fmt.Errorf("verify container paths: %w", err)
	}
	if pathCount == 0 {
		return PublishResult{}, fmt.Errorf("container %s has no published paths; cannot bind-only", container)
	}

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

	res := PublishResult{
		DeploymentID: req.DeploymentID,
		Profile:      req.Profile,
		ChainID:      chainID,
		Processor:    processor,
		TokenID:      tokenID,
		Container:    container,
		SiteRegistry: registry,
		Factory:      addrs.Factory,
		Opener:       addrs.Opener,
		PublishedAt:  time.Now().UTC(),
		Files:        []PublishedFile{{Path: "__bind_only__", Verified: true, Size: int64(pathCount)}},
	}
	res = finalizeOperatorTapeBinding(ctx, read, txSigner, req, addrs, res)
	applyTapeUrlReady(&res)
	return res, nil
}