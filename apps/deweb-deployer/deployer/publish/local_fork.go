package publish

import (
	"context"
	"encoding/hex"
	"fmt"
	"time"
)

// Local fork uses TapeKit L2 pins on an Anvil fork (chain 1952).
//
// Limitation: ContainerReuseFixedCircuit does not mint per deployment. Hosting that
// needs arbitrary per-deployment containers on a fork would require impersonating or
// holding distinct circuit NFTs and is not implemented here.
const (
	localDefaultProcessor  = "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355"
	localDefaultTokenID    = "6"
	localDefaultOpenFeeWei = "80000000000000000"
	localOpener            = "0x536add8f30f03b69f6fbF29d425A816A0dC50106"
	localSiteRegistry      = "0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6"
	localExpectedChainID   = uint64(1952)
)

type localForkPublisher struct {
	client ChainClient
	bin    string
	req    PublishRequest
}

func (p *localForkPublisher) publish(ctx context.Context, arts []Artifact) (PublishResult, error) {
	processor := p.req.Processor
	if processor == "" {
		processor = localDefaultProcessor
	}
	tokenID := p.req.TokenID
	if tokenID == "" {
		tokenID = localDefaultTokenID
	}
	openFee := p.req.OpenFeeWei
	if openFee == "" {
		openFee = localDefaultOpenFeeWei
	}

	chainID, err := p.client.ChainID(ctx)
	if err != nil {
		return PublishResult{}, err
	}
	if chainID != localExpectedChainID {
		return PublishResult{}, fmt.Errorf("%w: got %d want %d", ErrChainIDMismatch, chainID, localExpectedChainID)
	}

	owner, err := p.client.Call(ctx, processor, "ownerOf(uint256)(address)", tokenID)
	if err != nil {
		return PublishResult{}, err
	}
	container, err := p.client.Call(ctx, localOpener, "accountOf(address,uint256)(address)", processor, tokenID)
	if err != nil {
		return PublishResult{}, err
	}

	if err := p.client.Impersonate(ctx, owner); err != nil {
		return PublishResult{}, fmt.Errorf("impersonate holder: %w", err)
	}
	defer func() { _ = p.client.StopImpersonate(ctx, owner) }()

	if err := p.client.SetBalance(ctx, owner, "0x3635C9ADC5DEA00000"); err != nil {
		return PublishResult{}, fmt.Errorf("fund holder on fork: %w", err)
	}

	res := PublishResult{
		DeploymentID: p.req.DeploymentID,
		Profile:      p.req.Profile,
		ChainID:      chainID,
		Processor:    processor,
		TokenID:      tokenID,
		Container:    container,
		SiteRegistry: localSiteRegistry,
		Opener:       localOpener,
		PublishedAt:  time.Now().UTC(),
	}

	opened, err := p.client.Call(ctx, localOpener, "isOpened(address,uint256)(bool)", processor, tokenID)
	if err != nil {
		return PublishResult{}, err
	}
	if opened == "false" {
		tx, err := p.client.Send(ctx, owner, localOpener, "open(address,uint256)", openFee, processor, tokenID)
		if err != nil {
			return PublishResult{}, err
		}
		res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
		opened, err = p.client.Call(ctx, localOpener, "isOpened(address,uint256)(bool)", processor, tokenID)
		if err != nil || opened != "true" {
			return PublishResult{}, fmt.Errorf("container still not opened after open()")
		}
	}

	var partial bool
	for _, art := range arts {
		pf, err := p.putOne(ctx, owner, container, art, true)
		res.Files = append(res.Files, pf)
		if tx := pf.TxHash; tx != "" {
			res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
		}
		if err != nil {
			partial = len(res.Files) > 0
			res.PartialFailure = partial
			return res, &PartialPublishError{Result: res, Cause: err}
		}
		if !pf.Verified {
			partial = true
			res.PartialFailure = true
			return res, &PartialPublishError{Result: res, Cause: fmt.Errorf("verification failed for %s", art.RelPath)}
		}
	}

	if p.req.FallbackPath != "" {
		tx, err := p.client.Send(ctx, owner, localSiteRegistry, "setFallback(address,string)", "", container, p.req.FallbackPath)
		if err != nil {
			res.PartialFailure = true
			return res, &PartialPublishError{Result: res, Cause: fmt.Errorf("setFallback: %w", err)}
		}
		res.TransactionHashes = appendUnique(res.TransactionHashes, tx)
	}

	return res, nil
}

func (p *localForkPublisher) putOne(ctx context.Context, from, container string, art Artifact, localSHAWithout0x bool) (PublishedFile, error) {
	dataHex := "0x" + hex.EncodeToString(art.Bytes)
	shaArg := art.SHA256Hex
	if !localSHAWithout0x {
		shaArg = "0x" + art.SHA256Hex
	}
	pf := PublishedFile{
		Path:        art.RelPath,
		ContentType: art.ContentType,
		Size:        int64(len(art.Bytes)),
		SHA256:      art.SHA256Hex,
	}
	tx, err := p.client.Send(ctx, from, localSiteRegistry,
		"putFile(address,string,string,bytes32,bytes)", "", container, art.RelPath, art.ContentType, shaArg, dataHex)
	pf.TxHash = tx
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, fmt.Errorf("putFile %s: %w", art.RelPath, err)
	}
	info, err := p.client.Call(ctx, localSiteRegistry,
		"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, art.RelPath)
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, err
	}
	pf.Verified = VerifyFileOnChain(art.SHA256Hex, int64(len(art.Bytes)), info, 3, 1)
	return pf, nil
}