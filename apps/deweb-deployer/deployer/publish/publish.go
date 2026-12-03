package publish

import (
	"context"
	"fmt"
	"os"
	"strings"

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
	case ProfilePublicTestnet1952, ProfileOperatorTestnet1952:
		maxBytes = TestnetHarnessMaxFileBytes
	case ProfileOperatorMainnetFork:
		maxBytes = 0
	}

	var artifacts []Artifact
	if req.TapeBindOnly {
		if req.Profile != ProfileOperatorTestnet1952 && req.Profile != ProfileOperatorMainnetFork {
			return PublishResult{}, fmt.Errorf("%w: tape bind only supports operator profiles", ErrPolicyMismatch)
		}
	} else {
		var err error
		artifacts, err = CollectArtifacts(req.ArtifactDir, maxBytes)
		if err != nil {
			return PublishResult{}, err
		}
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
				case ProfilePublicTestnet1952, ProfileOperatorTestnet1952:
					rpc = cfg.XLayerTestnetRPC
				case ProfileOperatorMainnetFork:
					rpc = env.LocalAnvilRPC()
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
	case ProfileOperatorTestnet1952:
		root := req.RepoRoot
		if root == "" {
			cfg, err := env.Load()
			if err != nil {
				return PublishResult{}, err
			}
			root = cfg.RepoRoot
			req.RepoRoot = root
		}
		if req.FoundryBin == "" || req.RPC == "" {
			cfg, err := env.Load()
			if err != nil {
				return PublishResult{}, err
			}
			if req.FoundryBin == "" {
				req.FoundryBin = cfg.FoundryBin
			}
			if req.RPC == "" {
				req.RPC = cfg.XLayerTestnetRPC
			}
		}
		if req.TapeBindOnly {
			if req.chain == nil {
				req.chain = client
			}
			return publishOperatorTapeBindOnly(ctx, req)
		}
		return publishOperatorTestnet1952(ctx, req, artifacts)
	case ProfileOperatorMainnetFork:
		root := req.RepoRoot
		if root == "" {
			cfg, err := env.Load()
			if err != nil {
				return PublishResult{}, err
			}
			root = cfg.RepoRoot
			req.RepoRoot = root
		}
		if req.FoundryBin == "" || req.RPC == "" {
			cfg, err := env.Load()
			if err != nil {
				return PublishResult{}, err
			}
			if req.FoundryBin == "" {
				req.FoundryBin = cfg.FoundryBin
			}
			if req.RPC == "" {
				req.RPC = env.LocalAnvilRPC()
			}
		}
		if req.TapeBindOnly {
			if req.chain == nil {
				req.chain = client
			}
			return publishOperatorTapeBindOnly(ctx, req)
		}
		return publishOperatorMainnetFork(ctx, req, artifacts)
	case ProfileOperatorDelegatedFork:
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
				rpc = env.LocalAnvilRPC()
			}
		}
		signing := resolveOperatorSigningClient(&req)
		if signing == nil {
			return PublishResult{}, fmt.Errorf("%w: TAPEHOST_API_URL and signing token required", ErrOperatorPublishMeta)
		}
		txSigner := newOperatorTxSigner(req, bin, rpc, signing)
		p := &operatorDelegatedPublisher{
			client:   client,
			req:      req,
			txSigner: txSigner,
		}
		return p.publish(ctx, artifacts)
	case ProfilePublicTestnet1952:
		if strings.TrimSpace(os.Getenv("TAPEHOST_LEGACY_MIGRATION_TOOL")) != "1" {
			return PublishResult{}, fmt.Errorf(
				"%w: public-testnet-1952 disabled; use %s",
				ErrSharedKeyForbidden,
				ProfileOperatorTestnet1952,
			)
		}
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