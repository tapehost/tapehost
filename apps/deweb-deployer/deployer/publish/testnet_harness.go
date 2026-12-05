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
	Factory       string `json:"factory"`
	Opener        string `json:"opener"`
	SiteRegistry  string `json:"siteRegistry"`
	Processor     string `json:"processor"`
	DomainBinding string `json:"domainBinding"`
}

type testnetHarnessPublisher struct {
	client ChainClient
	bin    string
	rpc    string
	req    PublishRequest
	addrs  harnessAddrs
	pk     string
}

func (p *testnetHarnessPublisher) rpcURL() string {
	if p.rpc != "" {
		return p.rpc
	}
	if fc, ok := p.client.(*FoundryClient); ok && fc.RPC != "" {
		return fc.RPC
	}
	return ""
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

	publishLog("minting circuit on testnet (processor %s)…", p.addrs.Processor)
	txMint, sendErr := p.client.SendWithKey(ctx, p.pk, p.addrs.Processor, "mint()", "")
	tokenID, waitErr := p.waitMintedToken(ctx, beforeMint)
	if waitErr != nil {
		if sendErr != nil {
			return PublishResult{}, fmt.Errorf("mint circuit: %w", sendErr)
		}
		return PublishResult{}, waitErr
	}
	if sendErr != nil {
		publishLog(
			"mint confirmed on chain (receipt/indexer lag; broadcast tx %s)",
			txMint,
		)
	} else {
		publishLog("mint confirmed %s", txMint)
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
		Factory:      p.addrs.Factory,
		Opener:            p.addrs.Opener,
		PublishedAt:       time.Now().UTC(),
		TransactionHashes: appendUnique(nil, txMint),
	}

	if !castBoolTrue(opened) {
		ownerRaw, err := p.client.Call(ctx, p.addrs.Processor, "ownerOf(uint256)(address)", tokenID)
		if err != nil {
			return res, fmt.Errorf("ownerOf token %s: %w", tokenID, err)
		}
		signer, err := publisherSignerAddress(p.req.OperatorAddress, p.pk)
		if err != nil {
			return res, fmt.Errorf("signer address: %w", err)
		}
		owner, err := parseEthAddress(ownerRaw)
		if err != nil {
			return res, fmt.Errorf("ownerOf token %s: %w", tokenID, err)
		}
		publishLog("token %s owner %s signer %s", tokenID, owner, signer)
		if !strings.EqualFold(owner, signer) {
			return res, fmt.Errorf("signer %s does not own token %s (owner %s)", signer, tokenID, owner)
		}
		publishLog("opening processor token %s…", tokenID)
		txOpen, openErr := p.client.SendWithKey(ctx, p.pk, p.addrs.Opener, "open(address,uint256)", "", p.addrs.Processor, tokenID)
		if openErr != nil {
			publishLog("open broadcast issue: %v", openErr)
		}
		if txOpen != "" {
			res.TransactionHashes = appendUnique(res.TransactionHashes, txOpen)
			publishLog("open tx %s", txOpen)
		}
		if err := p.waitTokenOpened(ctx, tokenID); err != nil {
			if openErr != nil {
				return res, fmt.Errorf("open: %w", openErr)
			}
			return res, err
		}
		if openErr != nil {
			publishLog("processor token %s open confirmed on chain (receipt/indexer lag)", tokenID)
		}
	} else {
		publishLog("processor token %s already open", tokenID)
	}

	publishLog("waiting for site container for token %s…", tokenID)
	container, err := p.waitContainer(ctx, tokenID)
	if err != nil {
		return res, err
	}
	res.Container = container

	totalTxs := 0
	for _, art := range arts {
		totalTxs += chunkCountForBytes(len(art.Bytes))
	}
	if p.req.FallbackPath != "" {
		totalTxs++
	}
	progress := &publishProgress{
		started:  time.Now(),
		totalTxs: totalTxs,
		files:    len(arts),
	}
	publishLog(
		"uploading %d file(s) ≈ %d transaction(s) to container %s (~%ds if ~1.5s/tx)",
		len(arts),
		totalTxs,
		container,
		int(float64(totalTxs)*1.5),
	)

	for i, art := range arts {
		pf, err := p.putOne(ctx, container, art, i+1, progress)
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
		progress.logStep(fmt.Sprintf("setFallback → %s", p.req.FallbackPath))
		tx, err := p.client.SendWithKey(ctx, p.pk, p.addrs.SiteRegistry, "setFallback(address,string)", "", container, p.req.FallbackPath)
		if err != nil {
			if isBroadcastIndexerLag(err) {
				publishLog(
					"setFallback %s: tx %s broadcast; confirming on-chain (receipt/indexer lag)",
					p.req.FallbackPath,
					tx,
				)
				if verr := waitSiteFallback(ctx, p.client, p.addrs.SiteRegistry, container, p.req.FallbackPath); verr != nil {
					res.PartialFailure = true
					return res, &PartialPublishError{Result: res, Cause: fmt.Errorf("setFallback: %w", verr)}
				}
				publishLog("setFallback %s confirmed on chain (receipt/indexer lag)", p.req.FallbackPath)
			} else {
				res.PartialFailure = true
				return res, &PartialPublishError{Result: res, Cause: fmt.Errorf("setFallback: %w", err)}
			}
		}
		res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
		progress.doneTx()
	}

	publishLog(
		"upload complete — %d file(s), %d tx(s) in %s",
		len(arts),
		progress.done,
		time.Since(progress.started).Round(time.Second),
	)
	return res, nil
}

type publishProgress struct {
	started  time.Time
	totalTxs int
	done     int
	files    int
}

func chunkCountForBytes(n int) int {
	if n <= 0 {
		return 1
	}
	return (n + TestnetHarnessChunkBytes - 1) / TestnetHarnessChunkBytes
}

func (p *publishProgress) doneTx() {
	p.done++
}

func (p *publishProgress) eta() string {
	if p.done == 0 || p.totalTxs == 0 {
		return "estimating…"
	}
	remaining := p.totalTxs - p.done
	if remaining <= 0 {
		return "finishing…"
	}
	per := time.Since(p.started) / time.Duration(p.done)
	left := per * time.Duration(remaining)
	if left < time.Second {
		return "<1s left"
	}
	return fmt.Sprintf("~%s left", left.Round(time.Second))
}

func (p *publishProgress) logStep(detail string) {
	pct := 0
	if p.totalTxs > 0 {
		pct = (p.done * 100) / p.totalTxs
	}
	publishLog(
		"publish %d/%d txs (%d%%) — %s — %s",
		p.done,
		p.totalTxs,
		pct,
		detail,
		p.eta(),
	)
}

func (p *testnetHarnessPublisher) putOne(ctx context.Context, container string, art Artifact, fileIndex int, progress *publishProgress) (PublishedFile, error) {
	data := art.Bytes
	shaArg := "0x" + art.SHA256Hex
	chunks := chunkCountForBytes(len(data))
	pf := PublishedFile{
		Path:        art.RelPath,
		ContentType: art.ContentType,
		Size:        int64(len(data)),
		SHA256:      art.SHA256Hex,
	}
	progress.logStep(fmt.Sprintf(
		"file %d/%d %s (%s, %d chunk(s))",
		fileIndex,
		progress.files,
		art.RelPath,
		fmtBytes(len(data)),
		chunks,
	))
	first := data
	if len(first) > TestnetHarnessChunkBytes {
		first = data[:TestnetHarnessChunkBytes]
	}
	receiptLag := false
	tx, err := p.client.SendWithKey(ctx, p.pk, p.addrs.SiteRegistry,
		"putFile(address,string,string,bytes32,bytes)", "",
		container, art.RelPath, art.ContentType, shaArg, "0x"+hex.EncodeToString(first))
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
	progress.doneTx()
	progress.logStep(fmt.Sprintf("file %d/%d %s chunk 1/%d", fileIndex, progress.files, art.RelPath, chunks))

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
			if isBroadcastIndexerLag(err) {
				receiptLag = true
				publishLog(
					"appendChunk %s@%d: tx %s broadcast; confirming via site registry (receipt/indexer lag)",
					art.RelPath,
					expect,
					tx,
				)
			} else {
				pf.PublishErr = err.Error()
				return pf, fmt.Errorf("appendChunk %s@%d: %w", art.RelPath, expect, err)
			}
		}
		if pf.TxHash == "" {
			pf.TxHash = tx
		}
		progress.doneTx()
		progress.logStep(fmt.Sprintf(
			"file %d/%d %s chunk %d/%d",
			fileIndex,
			progress.files,
			art.RelPath,
			expect+1,
			chunks,
		))
	}
	if receiptLag {
		pf.Verified, err = p.waitVerifyFilePublished(ctx, container, art)
	} else {
		pf.Verified, err = p.verifyFile(ctx, container, art)
	}
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, err
	}
	if !pf.Verified {
		err = fmt.Errorf(
			"putFile %s: not indexed on site registry after upload (tx %s)",
			art.RelPath,
			pf.TxHash,
		)
		pf.PublishErr = err.Error()
		return pf, err
	}
	publishLog("verified %s", art.RelPath)
	return pf, nil
}

func fmtBytes(n int) string {
	switch {
	case n < 1024:
		return fmt.Sprintf("%d B", n)
	case n < 1024*1024:
		return fmt.Sprintf("%.1f KB", float64(n)/1024)
	default:
		return fmt.Sprintf("%.2f MB", float64(n)/(1024*1024))
	}
}

func publishLog(format string, args ...any) {
	line := fmt.Sprintf(format, args...)
	fmt.Fprintln(os.Stderr, line)
	if externalLog != nil {
		externalLog(line)
	}
}

func (p *testnetHarnessPublisher) waitMintedToken(ctx context.Context, before uint64) (string, error) {
	const attempts = 24
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		raw, err := p.client.Call(ctx, p.addrs.Processor, "nextTokenId()(uint256)")
		if err != nil {
			publishLog("waiting for mint indexing (%d/%d): %v", i+1, attempts, err)
			continue
		}
		tid, err := parseUintDecimal(raw)
		if err != nil || tid <= before {
			publishLog("waiting for mint indexing (%d/%d) nextTokenId=%s", i+1, attempts, strings.TrimSpace(raw))
			continue
		}
		tokenID := fmt.Sprintf("%d", tid-1)
		publishLog("minted token %s", tokenID)
		return tokenID, nil
	}
	return "", fmt.Errorf("mint not visible on rpc (nextTokenId still %d)", before)
}

func (p *testnetHarnessPublisher) waitTokenOpened(ctx context.Context, tokenID string) error {
	const attempts = 36
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		opened, err := p.client.Call(ctx, p.addrs.Opener, "isOpened(address,uint256)(bool)", p.addrs.Processor, tokenID)
		if err != nil {
			publishLog("waiting for opener (%d/%d): %v", i+1, attempts, err)
			continue
		}
		if castBoolTrue(opened) {
			publishLog("opener confirmed token %s open", tokenID)
			return nil
		}
		publishLog("waiting for opener isOpened token %s (%d/%d) raw=%q", tokenID, i+1, attempts, strings.Join(strings.Fields(opened), " "))
	}
	return fmt.Errorf("opener never marked token %s open after open tx", tokenID)
}

func (p *testnetHarnessPublisher) waitContainer(ctx context.Context, tokenID string) (string, error) {
	const attempts = 36
	var lastErr error
	var lastOpened, lastContainer, lastReg string
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		opened, err := p.client.Call(ctx, p.addrs.Opener, "isOpened(address,uint256)(bool)", p.addrs.Processor, tokenID)
		if err != nil {
			lastErr = err
			publishLog("container wait (%d/%d) isOpened call: %v", i+1, attempts, err)
			continue
		}
		lastOpened = strings.TrimSpace(opened)
		if !castBoolTrue(opened) {
			publishLog("container wait (%d/%d) opener not open yet", i+1, attempts)
			continue
		}
		raw, err := p.client.Call(ctx, p.addrs.Opener, "accountOf(address,uint256)(address)", p.addrs.Processor, tokenID)
		if err != nil {
			lastErr = err
			publishLog("container wait (%d/%d) accountOf: %v", i+1, attempts, err)
			continue
		}
		container, err := parseEthAddress(raw)
		if err != nil {
			lastErr = err
			publishLog("container wait (%d/%d) accountOf parse: %v", i+1, attempts, err)
			continue
		}
		lastContainer = container
		if container == "" || isZeroAddress(container) {
			publishLog("container wait (%d/%d) account address not set", i+1, attempts)
			continue
		}
		regOpen, err := p.client.Call(ctx, p.addrs.SiteRegistry, "isOpenedContainer(address)(bool)", container)
		if err != nil {
			lastErr = err
			publishLog("container wait (%d/%d) site registry: %v", i+1, attempts, err)
			continue
		}
		lastReg = strings.TrimSpace(regOpen)
		if castBoolTrue(regOpen) {
			publishLog("site container ready %s (token %s)", container, tokenID)
			return container, nil
		}
		publishLog("container wait (%d/%d) registry not open for %s", i+1, attempts, container)
	}
	if lastErr != nil {
		return "", fmt.Errorf(
			"container not ready for token %s (isOpened=%s account=%s regOpen=%s): %w",
			tokenID, lastOpened, lastContainer, lastReg, lastErr,
		)
	}
	return "", fmt.Errorf(
		"container not ready for token %s (isOpened=%s account=%s regOpen=%s); testnet RPC may be lagging — retry deploy in a minute",
		tokenID, lastOpened, lastContainer, lastReg,
	)
}

func isZeroAddress(addr string) bool {
	addr = strings.ToLower(strings.TrimSpace(addr))
	return addr == "0x0000000000000000000000000000000000000000"
}

func (p *testnetHarnessPublisher) waitVerifyFilePublished(ctx context.Context, container string, art Artifact) (bool, error) {
	const attempts = 48
	var lastInfo string
	var lastErr error
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		info, err := p.client.Call(ctx, p.addrs.SiteRegistry,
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

func normalizeCastString(raw string) string {
	raw = strings.TrimSpace(raw)
	if i := strings.IndexByte(raw, '\n'); i >= 0 {
		raw = raw[:i]
	}
	return strings.Trim(raw, "\"")
}

func waitSiteFallback(ctx context.Context, client ChainClient, registry, container, want string) error {
	const attempts = 48
	want = strings.TrimSpace(want)
	for i := 0; i < attempts; i++ {
		if i > 0 {
			time.Sleep(2 * time.Second)
		}
		raw, err := client.Call(ctx, registry, "fallbackPath(address)(string)", container)
		if err != nil {
			publishLog("waiting for setFallback %q (%d/%d): %v", want, i+1, attempts, err)
			continue
		}
		got := normalizeCastString(raw)
		if got == want {
			return nil
		}
		if got != "" {
			publishLog("waiting for setFallback %q (registry has %q) (%d/%d)", want, got, i+1, attempts)
			continue
		}
		publishLog("waiting for setFallback %q (%d/%d)", want, i+1, attempts)
	}
	return fmt.Errorf(
		"fallback %q not set on registry after ~%ds (receipt/indexer lag)",
		want,
		attempts*2,
	)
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