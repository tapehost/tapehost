package publish

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"strings"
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

	nextBefore, err := p.client.Call(ctx, p.addrs.Processor, "nextTokenId()(uint256)")
	if err != nil {
		return PublishResult{}, fmt.Errorf("read nextTokenId: %w", err)
	}
	beforeMint, err := parseUintDecimal(nextBefore)
	if err != nil {
		return PublishResult{}, err
	}

	txMint, err := p.client.SendWithKey(ctx, p.pk, p.addrs.Processor, "mint()", "")
	if err != nil {
		return PublishResult{}, fmt.Errorf("mint circuit: %w", err)
	}

	tokenID, err := p.waitMintedToken(ctx, beforeMint)
	if err != nil {
		return PublishResult{}, err
	}

	opened, err := p.client.Call(ctx, p.addrs.Opener, "isOpened(address,uint256)(bool)", p.addrs.Processor, tokenID)
	if err != nil {
		return PublishResult{}, err
	}

	res := PublishResult{
		DeploymentID:      p.req.DeploymentID,
		Profile:           p.req.Profile,
		ChainID:           chainID,
		Processor:         p.addrs.Processor,
		TokenID:      tokenID,
		SiteRegistry: p.addrs.SiteRegistry,
		Opener:            p.addrs.Opener,
		PublishedAt:       time.Now().UTC(),
		TransactionHashes: appendUnique(nil, txMint),
	}

	if !isCastTrue(opened) {
		txOpen, err := p.client.SendWithKey(ctx, p.pk, p.addrs.Opener, "open(address,uint256)", "", p.addrs.Processor, tokenID)
		if err != nil {
			return res, err
		}
		res.TransactionHashes = appendUnique(res.TransactionHashes, txOpen)
	}

	container, err := p.waitContainer(ctx, tokenID)
	if err != nil {
		return res, err
	}
	res.Container = container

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
	data := art.Bytes
	shaArg := "0x" + art.SHA256Hex
	pf := PublishedFile{
		Path:        art.RelPath,
		ContentType: art.ContentType,
		Size:        int64(len(data)),
		SHA256:      art.SHA256Hex,
	}
	first := data
	if len(first) > TestnetHarnessChunkBytes {
		first = data[:TestnetHarnessChunkBytes]
	}
	tx, err := p.client.SendWithKey(ctx, p.pk, p.addrs.SiteRegistry,
		"putFile(address,string,string,bytes32,bytes)", "",
		container, art.RelPath, art.ContentType, shaArg, "0x"+hex.EncodeToString(first))
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, fmt.Errorf("putFile %s: %w", art.RelPath, err)
	}
	pf.TxHash = tx
	for off, expect := TestnetHarnessChunkBytes, uint64(1); off < len(data); off, expect = off+TestnetHarnessChunkBytes, expect+1 {
		end := off + TestnetHarnessChunkBytes
		if end > len(data) {
			end = len(data)
		}
		chunkHex := "0x" + hex.EncodeToString(data[off:end])
		tx, err := p.client.SendWithKey(ctx, p.pk, p.addrs.SiteRegistry,
			"appendChunk(address,string,uint256,bytes)", "",
			container, art.RelPath, fmt.Sprintf("%d", expect), chunkHex)
		if err != nil {
			pf.PublishErr = err.Error()
			return pf, fmt.Errorf("appendChunk %s@%d: %w", art.RelPath, expect, err)
		}
		if pf.TxHash == "" {
			pf.TxHash = tx
		}
	}
	pf.Verified, err = p.verifyFile(ctx, container, art)
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, err
	}
	return pf, nil
}

func (p *testnetHarnessPublisher) waitMintedToken(ctx context.Context, before uint64) (string, error) {
	const attempts = 12
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(time.Duration(i) * 300 * time.Millisecond)
		}
		raw, err := p.client.Call(ctx, p.addrs.Processor, "nextTokenId()(uint256)")
		if err != nil {
			continue
		}
		tid, err := parseUintDecimal(raw)
		if err != nil || tid <= before {
			continue
		}
		return fmt.Sprintf("%d", tid-1), nil
	}
	return "", fmt.Errorf("mint not visible on rpc (nextTokenId still %d)", before)
}

func (p *testnetHarnessPublisher) waitContainer(ctx context.Context, tokenID string) (string, error) {
	const attempts = 12
	var lastErr error
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(time.Duration(i) * 400 * time.Millisecond)
		}
		opened, err := p.client.Call(ctx, p.addrs.Opener, "isOpened(address,uint256)(bool)", p.addrs.Processor, tokenID)
		if err != nil {
			lastErr = err
			continue
		}
		if !isCastTrue(opened) {
			continue
		}
		raw, err := p.client.Call(ctx, p.addrs.Opener, "accountOf(address,uint256)(address)", p.addrs.Processor, tokenID)
		if err != nil {
			lastErr = err
			continue
		}
		container := normalizeEthAddress(raw)
		if container == "" || isZeroAddress(container) {
			continue
		}
		regOpen, err := p.client.Call(ctx, p.addrs.SiteRegistry, "isOpenedContainer(address)(bool)", container)
		if err != nil {
			lastErr = err
			continue
		}
		if isCastTrue(regOpen) {
			return container, nil
		}
	}
	if lastErr != nil {
		return "", fmt.Errorf("container not ready for token %s: %w", tokenID, lastErr)
	}
	return "", fmt.Errorf("container not ready for token %s", tokenID)
}

func isCastTrue(s string) bool {
	f := strings.Fields(strings.ToLower(strings.TrimSpace(s)))
	return len(f) > 0 && f[0] == "true"
}

func normalizeEthAddress(s string) string {
	f := strings.Fields(strings.Trim(strings.TrimSpace(s), `"`))
	if len(f) == 0 {
		return ""
	}
	return f[0]
}

func isZeroAddress(addr string) bool {
	addr = strings.ToLower(strings.TrimSpace(addr))
	return addr == "0x0000000000000000000000000000000000000000"
}

func (p *testnetHarnessPublisher) verifyFile(ctx context.Context, container string, art Artifact) (bool, error) {
	const attempts = 10
	var lastInfo string
	var lastErr error
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(time.Duration(i) * 400 * time.Millisecond)
		}
		info, err := p.client.Call(ctx, p.addrs.SiteRegistry,
			"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, art.RelPath)
		if err != nil {
			lastErr = err
			continue
		}
		lastInfo = info
		if VerifyFileOnChain(art.SHA256Hex, int64(len(art.Bytes)), info, 3, 1) {
			return true, nil
		}
		// Lagging RPCs often return zeroed fileInfo briefly after a confirmed write.
		if strings.HasPrefix(strings.TrimSpace(info), "0\n") || strings.Contains(info, "0x0000000000000000000000000000000000000000000000000000000000000000") {
			continue
		}
	}
	if lastErr != nil {
		return false, lastErr
	}
	_ = lastInfo
	return false, nil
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