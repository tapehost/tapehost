package publish

import (
	"context"
	"fmt"

	"tapeout/apps/shared/env"
)

// PublishSite uploads build artifacts to DeWEB SiteRegistry for the given profile.
func PublishSite(ctx context.Context, req PublishRequest) (PublishResult, error) {
	if err := validateRequest(&req); err != nil {
		return PublishResult{}, err
	}

	var maxBytes int64
	switch req.Profile {
	case ProfileLocalFork:
		maxBytes = 0 // production SiteRegistry uses chunking; no in-repo byte cap for fork proofs
	case ProfilePublicTestnet1952:
		maxBytes = TestnetHarnessMaxFileBytes
	}

	artifacts, err := CollectArtifacts(req.ArtifactDir, maxBytes)
	if err != nil {
		return PublishResult{}, err
	}

	client := req.chain
	if client == nil {
		bin := req.FoundryBin
		rpc := req.RPC
		if bin == "" || rpc == "" {
			cfg, err := env.Load()
			if err != nil {
				return PublishResult{}, err
			}
			if bin == "" {
				bin = cfg.FoundryBin
			}
			if rpc == "" {
				switch req.Profile {
				case ProfileLocalFork:
					rpc = env.LocalAnvilRPC()
				case ProfilePublicTestnet1952:
					rpc = cfg.XLayerTestnetRPC
				}
			}
			if req.RepoRoot == "" {
				req.RepoRoot = cfg.RepoRoot
			}
		}
		client = &FoundryClient{Bin: bin, RPC: rpc}
	}

	switch req.Profile {
	case ProfileLocalFork:
		p := &localForkPublisher{client: client, bin: req.FoundryBin, req: req}
		res, err := p.publish(ctx, artifacts)
		return res, err
	case ProfilePublicTestnet1952:
		root := req.RepoRoot
		if root == "" {
			cfg, err := env.Load()
			if err != nil {
				return PublishResult{}, err
			}
			root = cfg.RepoRoot
		}
		pk, err := resolveTestnetPrivateKey(root, req.PrivateKey)
		if err != nil {
			return PublishResult{}, err
		}
		addrs, err := loadHarnessAddrs(root)
		if err != nil {
			return PublishResult{}, err
		}
		p := &testnetHarnessPublisher{
			client: client,
			bin:    req.FoundryBin,
			rpc:    req.RPC,
			req:    req,
			addrs:  addrs,
			pk:     pk,
		}
		res, err := p.publish(ctx, artifacts)
		if err == nil && req.PatchViewerDefaults {
			if warn := PatchTestnetViewerDefaults(root, res.Container, res.TokenID); warn != nil {
				return res, fmt.Errorf("published ok but viewer patch failed: %w", warn)
			}
		}
		return res, err
	default:
		return PublishResult{}, fmt.Errorf("%w: %q", ErrInvalidProfile, req.Profile)
	}
}

// WithChain returns a copy of req that uses the given ChainClient (tests).
func (req PublishRequest) WithChain(c ChainClient) PublishRequest {
	req.chain = c
	return req
}

func appendUnique(list []string, tx string) []string {
	if tx == "" {
		return list
	}
	for _, x := range list {
		if x == tx {
			return list
		}
	}
	return append(list, tx)
}