package publish

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"time"
)

type operatorDelegatedPublisher struct {
	client   ChainClient
	req      PublishRequest
	txSigner *operatorTxSigner
	chainID  uint64
}

func (p *operatorDelegatedPublisher) sendContractCall(
	ctx context.Context,
	to, sig, valueWei string,
	callArgs ...string,
) (string, error) {
	return p.txSigner.sendContractCall(ctx, to, sig, valueWei, callArgs...)
}

func resolveOperatorSigningClient(req *PublishRequest) OperatorSigningClient {
	if req.signing != nil {
		return req.signing
	}
	base := strings.TrimSpace(os.Getenv("TAPEHOST_API_URL"))
	token := strings.TrimSpace(os.Getenv("TAPEHOST_OPERATOR_SIGNING_TOKEN"))
	if token == "" {
		token = strings.TrimSpace(os.Getenv("DEPLOYMENT_WORKER_TOKEN"))
	}
	if base == "" || token == "" {
		return nil
	}
	return NewHTTPOperatorSigningClient(base, token)
}

func (p *operatorDelegatedPublisher) publish(ctx context.Context, arts []Artifact) (PublishResult, error) {
	registry := strings.TrimSpace(p.req.SiteRegistry)
	if registry == "" {
		root := strings.TrimSpace(p.req.RepoRoot)
		if root == "" {
			return PublishResult{}, fmt.Errorf("%w: siteRegistry required", ErrOperatorPublishMeta)
		}
		addrs, err := loadAddrsForOperatorProfile(root, p.req.Profile)
		if err != nil {
			return PublishResult{}, err
		}
		registry = addrs.SiteRegistry
	}
	container := p.req.Container
	if container == "" {
		return PublishResult{}, ErrOperatorReuseRequired
	}
	processor := p.req.Processor
	tokenID := p.req.TokenID
	if processor == "" || tokenID == "" {
		return PublishResult{}, ErrOperatorReuseRequired
	}

	chainID, err := p.client.ChainID(ctx)
	if err != nil {
		return PublishResult{}, err
	}
	p.chainID = chainID

	owner, err := p.client.Call(ctx, processor, "ownerOf(uint256)(address)", tokenID)
	if err != nil {
		return PublishResult{}, err
	}
	publishLog("operator publish container=%s holder=%s operator=%s", container, owner, p.req.OperatorAddress)

	res := PublishResult{
		DeploymentID: p.req.DeploymentID,
		Profile:      p.req.Profile,
		ChainID:      chainID,
		Processor:    processor,
		TokenID:      tokenID,
		Container:    container,
		SiteRegistry: registry,
		Opener:       p.req.Opener,
		PublishedAt:  time.Now().UTC(),
	}

	err = withOperatorPublishLock(p.req.OperatorAddress, func() error {
		for _, art := range arts {
			pf, err := p.putOne(ctx, container, registry, art)
			res.Files = append(res.Files, pf)
			if pf.TxHash != "" {
				res.TransactionHashes = appendUnique(res.TransactionHashes, pf.TxHash)
			}
			if err != nil {
				res.PartialFailure = true
				return err
			}
			if !pf.Verified {
				res.PartialFailure = true
				return fmt.Errorf("verification failed for %s", art.RelPath)
			}
		}
		if p.req.FallbackPath != "" {
			tx, err := p.sendContractCall(ctx, registry, "setFallback(address,string)", "", container, p.req.FallbackPath)
			if err != nil {
				if isBroadcastIndexerLag(err) {
					publishLog(
						"setFallback %s: tx %s broadcast; confirming on-chain (receipt/indexer lag)",
						p.req.FallbackPath,
						tx,
					)
					if verr := waitSiteFallback(ctx, p.client, registry, container, p.req.FallbackPath); verr != nil {
						res.PartialFailure = true
						return fmt.Errorf("setFallback: %w", verr)
					}
					publishLog("setFallback %s confirmed on chain (receipt/indexer lag)", p.req.FallbackPath)
				} else {
					res.PartialFailure = true
					return fmt.Errorf("setFallback: %w", err)
				}
			}
			res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
		}
		if err := p.pruneStaleFiles(ctx, container, registry, arts, &res); err != nil {
			publishLog("warning: prune stale files on %s: %v", container, err)
		}
		return nil
	})
	if err != nil {
		if len(res.Files) > 0 {
			return res, &PartialPublishError{Result: res, Cause: err}
		}
		return res, err
	}
	return res, nil
}

func (p *operatorDelegatedPublisher) putOne(ctx context.Context, container, registry string, art Artifact) (PublishedFile, error) {
	data := art.Bytes
	shaArg := "0x" + art.SHA256Hex
	pf := PublishedFile{
		Path:        art.RelPath,
		ContentType: art.ContentType,
		Size:        int64(len(data)),
		SHA256:      art.SHA256Hex,
	}
	chunks := chunkCountForBytes(len(data))
	publishLog("putFile %s (%s, %d chunk(s))", art.RelPath, fmtBytes(len(data)), chunks)
	first := data
	if len(first) > TestnetHarnessChunkBytes {
		first = data[:TestnetHarnessChunkBytes]
	}
	receiptLag := false
	tx, err := p.sendContractCall(ctx, registry,
		"putFile(address,string,string,bytes32,bytes)", "", container, art.RelPath, art.ContentType, shaArg, "0x"+hex.EncodeToString(first))
	pf.TxHash = tx
	if err != nil {
		if isBroadcastIndexerLag(err) {
			receiptLag = true
			publishLog("putFile %s: tx %s broadcast; confirming via site registry (receipt/indexer lag)", art.RelPath, tx)
		} else {
			pf.PublishErr = err.Error()
			return pf, fmt.Errorf("putFile %s: %w", art.RelPath, err)
		}
	}
	for off, expect := TestnetHarnessChunkBytes, uint64(1); off < len(data); off, expect = off+TestnetHarnessChunkBytes, expect+1 {
		end := off + TestnetHarnessChunkBytes
		if end > len(data) {
			end = len(data)
		}
		chunkTx, err := p.sendContractCall(ctx, registry,
			"appendChunk(address,string,uint256,bytes)", "", container, art.RelPath, fmt.Sprintf("%d", expect), "0x"+hex.EncodeToString(data[off:end]))
		if err != nil {
			if isBroadcastIndexerLag(err) {
				receiptLag = true
				publishLog(
					"appendChunk %s@%d: tx %s broadcast; confirming via site registry (receipt/indexer lag)",
					art.RelPath,
					expect,
					chunkTx,
				)
			} else {
				pf.PublishErr = err.Error()
				return pf, fmt.Errorf("appendChunk %s@%d: %w", art.RelPath, expect, err)
			}
		}
		if pf.TxHash == "" {
			pf.TxHash = chunkTx
		}
	}
	if receiptLag {
		var waitErr error
		pf.Verified, waitErr = waitOperatorFileOnRegistry(ctx, p.client, registry, container, art)
		if waitErr != nil {
			pf.PublishErr = waitErr.Error()
			return pf, waitErr
		}
		return pf, nil
	}
	info, err := p.client.Call(ctx, registry,
		"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, art.RelPath)
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, err
	}
	pf.Verified = VerifyFileOnChain(art.SHA256Hex, int64(len(art.Bytes)), info, 3, 1)
	return pf, nil
}

func waitOperatorFileOnRegistry(
	ctx context.Context,
	client ChainClient,
	registry, container string,
	art Artifact,
) (bool, error) {
	const attempts = 48
	var lastInfo string
	var lastErr error
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		info, err := client.Call(ctx, registry,
			"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, art.RelPath)
		if err != nil {
			lastErr = err
			publishLog("waiting for %s on registry (%d/%d): %v", art.RelPath, i+1, attempts, err)
			continue
		}
		lastInfo = info
		if VerifyFileOnChain(art.SHA256Hex, int64(len(art.Bytes)), info, 3, 1) {
			return true, nil
		}
		publishLog("waiting for %s indexed (%d/%d)", art.RelPath, i+1, attempts)
	}
	if lastErr != nil {
		return false, fmt.Errorf(
			"putFile %s: rpc fileInfo failed after upload: %w",
			art.RelPath,
			lastErr,
		)
	}
	_ = lastInfo
	return false, fmt.Errorf(
		"putFile %s: not visible on site registry after ~%ds (receipt/indexer lag)",
		art.RelPath,
		attempts*2,
	)
}

func (p *operatorDelegatedPublisher) pruneStaleFiles(
	ctx context.Context,
	container, registry string,
	arts []Artifact,
	res *PublishResult,
) error {
	count, err := siteRegistryPathCount(ctx, p.client, registry, container)
	if err != nil || count == 0 {
		return err
	}
	existing := make([]string, 0, count)
	const pageSize = uint64(64)
	for from := uint64(0); from < count; from += pageSize {
		n := pageSize
		if from+n > count {
			n = count - from
		}
		raw, err := p.client.Call(ctx, registry,
			"pathsRange(address,uint256,uint256)(string[])",
			container, fmt.Sprintf("%d", from), fmt.Sprintf("%d", n))
		if err != nil {
			return err
		}
		existing = append(existing, parseCastStringArray(raw)...)
	}
	stale := findStalePaths(existing, arts)
	for _, oldPath := range stale {
		publishLog("removing stale file %s from container %s", oldPath, container)
		tx, err := p.sendContractCall(ctx, registry, "removeFile(address,string)", "", container, oldPath)
		if err != nil && !isBroadcastIndexerLag(err) {
			return fmt.Errorf("removeFile %s: %w", oldPath, err)
		}
		if tx != "" {
			res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
		}
	}
	return nil
}

func findStalePaths(existing []string, arts []Artifact) []string {
	keep := make(map[string]struct{}, len(arts))
	for _, a := range arts {
		keep[a.RelPath] = struct{}{}
	}
	var stale []string
	seen := make(map[string]struct{})
	for _, p := range existing {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		if _, ok := keep[p]; ok {
			continue
		}
		if _, dup := seen[p]; dup {
			continue
		}
		seen[p] = struct{}{}
		stale = append(stale, p)
	}
	return stale
}

func parseCastStringArray(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == "[]" {
		return nil
	}
	var out []string
	if err := json.Unmarshal([]byte(trimmed), &out); err == nil {
		return out
	}
	// Fallback for unquoted cast output like [index.html, assets/app.js]
	trimmed = strings.TrimPrefix(trimmed, "[")
	trimmed = strings.TrimSuffix(trimmed, "]")
	for _, part := range strings.Split(trimmed, ",") {
		s := strings.Trim(strings.TrimSpace(part), "\"'")
		if s != "" {
			out = append(out, s)
		}
	}
	return out
}