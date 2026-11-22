package publish

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"time"

	"tapeout/apps/shared/env"
	"tapeout/apps/shared/foundry"
	"tapeout/apps/shared/paths"
)

type harnessAddrs struct {
	Factory      string `json:"factory"`
	Opener       string `json:"opener"`
	SiteRegistry string `json:"siteRegistry"`
	Processor    string `json:"processor"`
}

type testnetHarnessPublisher struct {
	client ChainClient
	bin    string
	rpc    string
	req    PublishRequest
	addrs  harnessAddrs
	pk     string
}

func loadHarnessAddrs(root string) (harnessAddrs, error) {
	path := paths.TestnetAddressesJSON(root)
	data, err := os.ReadFile(path)
	if err != nil {
		return harnessAddrs{}, err
	}
	var t harnessAddrs
	if err := json.Unmarshal(data, &t); err != nil {
		return harnessAddrs{}, err
	}
	if t.SiteRegistry == "" || t.Opener == "" || t.Processor == "" {
		return harnessAddrs{}, fmt.Errorf("incomplete %s — run deploy-testnet first", path)
	}
	return t, nil
}

func (p *testnetHarnessPublisher) publish(ctx context.Context, arts []Artifact) (PublishResult, error) {
	chainID, err := p.client.ChainID(ctx)
	if err != nil {
		return PublishResult{}, err
	}
	if chainID != 1952 {
		return PublishResult{}, fmt.Errorf("%w: got %d want 1952", ErrChainIDMismatch, chainID)
	}

	txMint, err := p.client.SendWithKey(ctx, p.pk, p.addrs.Processor, "mint()", "")
	if err != nil {
		return PublishResult{}, fmt.Errorf("mint circuit: %w", err)
	}

	tokenRaw, err := p.client.Call(ctx, p.addrs.Processor, "nextTokenId()(uint256)")
	if err != nil {
		return PublishResult{}, fmt.Errorf("read token id: %w", err)
	}
	tid, err := parseUintDecimal(tokenRaw)
	if err != nil {
		return PublishResult{}, err
	}
	if tid == 0 {
		return PublishResult{}, fmt.Errorf("unexpected nextTokenId after mint")
	}
	tokenID := fmt.Sprintf("%d", tid-1)

	opened, err := p.client.Call(ctx, p.addrs.Opener, "isOpened(address,uint256)(bool)", p.addrs.Processor, tokenID)
	if err != nil {
		return PublishResult{}, err
	}
	container, err := p.client.Call(ctx, p.addrs.Opener, "accountOf(address,uint256)(address)", p.addrs.Processor, tokenID)
	if err != nil {
		return PublishResult{}, err
	}

	res := PublishResult{
		DeploymentID:      p.req.DeploymentID,
		Profile:           p.req.Profile,
		ChainID:           chainID,
		Processor:         p.addrs.Processor,
		TokenID:           tokenID,
		Container:         container,
		SiteRegistry:      p.addrs.SiteRegistry,
		Opener:            p.addrs.Opener,
		PublishedAt:       time.Now().UTC(),
		TransactionHashes: appendUnique(nil, txMint),
	}

	if opened == "false" {
		txOpen, err := p.client.SendWithKey(ctx, p.pk, p.addrs.Opener, "open(address,uint256)", "", p.addrs.Processor, tokenID)
		if err != nil {
			return res, err
		}
		res.TransactionHashes = appendUnique(res.TransactionHashes, txOpen)
		container, err = p.client.Call(ctx, p.addrs.Opener, "accountOf(address,uint256)(address)", p.addrs.Processor, tokenID)
		if err != nil {
			return res, err
		}
		res.Container = container
	}

	for _, art := range arts {
		pf, err := p.putOne(ctx, container, art)
		res.Files = append(res.Files, pf)
		if pf.TxHash != "" {
			res.TransactionHashes = appendUnique(res.TransactionHashes, pf.TxHash)
		}
		if err != nil {
			res.PartialFailure = true
			return res, &PartialPublishError{Result: res, Cause: err}
		}
		if !pf.Verified {
			res.PartialFailure = true
			return res, &PartialPublishError{Result: res, Cause: fmt.Errorf("verification failed for %s", art.RelPath)}
		}
	}

	if p.req.FallbackPath != "" {
		tx, err := p.client.SendWithKey(ctx, p.pk, p.addrs.SiteRegistry, "setFallback(address,string)", "", container, p.req.FallbackPath)
		if err != nil {
			res.PartialFailure = true
			return res, &PartialPublishError{Result: res, Cause: fmt.Errorf("setFallback: %w", err)}
		}
		res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
	}

	return res, nil
}

func (p *testnetHarnessPublisher) putOne(ctx context.Context, container string, art Artifact) (PublishedFile, error) {
	dataHex := "0x" + hex.EncodeToString(art.Bytes)
	shaArg := "0x" + art.SHA256Hex
	pf := PublishedFile{
		Path:        art.RelPath,
		ContentType: art.ContentType,
		Size:        int64(len(art.Bytes)),
		SHA256:      art.SHA256Hex,
	}
	tx, err := p.client.SendWithKey(ctx, p.pk, p.addrs.SiteRegistry,
		"putFile(address,string,string,bytes32,bytes)", "", container, art.RelPath, art.ContentType, shaArg, dataHex)
	pf.TxHash = tx
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, fmt.Errorf("putFile %s: %w", art.RelPath, err)
	}
	info, err := p.client.Call(ctx, p.addrs.SiteRegistry,
		"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, art.RelPath)
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, err
	}
	pf.Verified = VerifyFileOnChain(art.SHA256Hex, int64(len(art.Bytes)), info, 3, 1)
	return pf, nil
}

// resolveTestnetPrivateKey loads the signer for public testnet broadcasts.
func resolveTestnetPrivateKey(root, override string) (string, error) {
	if override != "" {
		return normalizePK(override), nil
	}
	return env.TestnetPrivateKey(root)
}

// WalletAddressFromKey is a helper for CLI logging (Foundry cast wallet address).
func WalletAddressFromKey(bin, pk string) (string, error) {
	return foundry.CastOutput(bin, "", "wallet", "address", "--private-key", normalizePK(pk))
}