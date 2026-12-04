package publish

import (
	"context"
	"fmt"
	"time"
)

// publishOperatorTapekitNew provisions a container (tapeout + open) then uploads via operator.
func publishOperatorTapekitNew(
	ctx context.Context,
	req PublishRequest,
	arts []Artifact,
	chain ChainClient,
	read *FoundryClient,
	txSigner *operatorTxSigner,
	addrs harnessAddrs,
	wantChainID uint64,
) (PublishResult, error) {
	chainID, err := read.ChainID(ctx)
	if err != nil {
		return PublishResult{}, err
	}
	if chainID != wantChainID {
		return PublishResult{}, fmt.Errorf(
			"%w: got %d want %d",
			ErrChainIDMismatch,
			chainID,
			wantChainID,
		)
	}

	if addrs.Processor == "" {
		return PublishResult{}, fmt.Errorf("tapekit: processor address missing in deploy config")
	}
	before, err := highestContiguousProcessorTokenID(ctx, read, addrs.Processor)
	if err != nil {
		before = 0
	}
	txMint, err := mintProcessorByTapeout(ctx, chain, read, addrs.Processor, wantChainID)
	if err != nil {
		return PublishResult{}, err
	}
	tokenID, err := waitNewProcessorTokenAfterMint(ctx, read, addrs.Processor, txMint, before)
	if err != nil {
		return PublishResult{}, err
	}

	res := PublishResult{
		DeploymentID:      req.DeploymentID,
		Profile:           req.Profile,
		ChainID:           chainID,
		Processor:         addrs.Processor,
		TokenID:           tokenID,
		SiteRegistry:      addrs.SiteRegistry,
		Factory:           addrs.Factory,
		Opener:            addrs.Opener,
		PublishedAt:       time.Now().UTC(),
		TransactionHashes: appendUnique(nil, txMint),
	}

	txOpen, openErr := openTapekitProcessorIfNeeded(ctx, chain, read, addrs, tokenID, req.OperatorAddress)
	if txOpen != "" {
		res.TransactionHashes = appendUnique(res.TransactionHashes, txOpen)
	}
	wait := &testnetHarnessPublisher{
		client: read,
		bin:    read.Bin,
		rpc:    read.RPC,
		req:    req,
		addrs:  addrs,
		pk:     "0x",
	}
	if openErr != nil {
		if isOpenHardFailure(openErr) {
			return res, fmt.Errorf("open: %w", openErr)
		}
		publishLog("open broadcast issue: %v", openErr)
	}
	if err := wait.waitTokenOpened(ctx, tokenID); err != nil {
		if openErr != nil {
			return res, fmt.Errorf("open: %w", openErr)
		}
		return res, err
	}

	container, err := wait.waitContainer(ctx, tokenID)
	if err != nil {
		return res, err
	}
	res.Container = container

	req.Container = container
	req.Processor = addrs.Processor
	req.TokenID = tokenID
	req.SiteRegistry = addrs.SiteRegistry
	req.Opener = addrs.Opener

	delegated, err := (&operatorDelegatedPublisher{
		client:   chain,
		req:      req,
		txSigner: txSigner,
		chainID:  chainID,
	}).publish(ctx, arts)
	if err != nil {
		if len(delegated.Files) > 0 || delegated.Container != "" {
			res = mergePublishProgress(res, delegated)
		}
		return res, err
	}
	res = mergePublishProgress(res, delegated)
	return res, nil
}

func publishMainnet196OperatorNew(
	ctx context.Context,
	req PublishRequest,
	arts []Artifact,
	chain ChainClient,
	read *FoundryClient,
	txSigner *operatorTxSigner,
	addrs harnessAddrs,
) (PublishResult, error) {
	return publishOperatorTapekitNew(ctx, req, arts, chain, read, txSigner, addrs, resolveMainnet196ChainIDFromEnv())
}

func publishOperatorTestnetTapekitNew(
	ctx context.Context,
	req PublishRequest,
	arts []Artifact,
	chain ChainClient,
	read *FoundryClient,
	txSigner *operatorTxSigner,
	addrs harnessAddrs,
) (PublishResult, error) {
	return publishOperatorTapekitNew(ctx, req, arts, chain, read, txSigner, addrs, testnet1952ExpectedChainID)
}

func mergePublishProgress(base, extra PublishResult) PublishResult {
	out := base
	if extra.Container != "" {
		out.Container = extra.Container
	}
	if len(extra.Files) > 0 {
		out.Files = extra.Files
	}
	for _, h := range extra.TransactionHashes {
		out.TransactionHashes = appendUnique(out.TransactionHashes, h)
	}
	out.PartialFailure = extra.PartialFailure
	out.TapeBinding = extra.TapeBinding
	out.TapeUrlReady = extra.TapeUrlReady
	return out
}