package publish

import (
	"context"
	"fmt"
	"time"
)

// publishMainnetForkOperatorNew mints an OrderGuard on a local mainnet fork, delegates upload
// to the customer operator EOA, then binds tape metadata.
func publishMainnetForkOperatorNew(
	ctx context.Context,
	req PublishRequest,
	arts []Artifact,
	chain ChainClient,
	read *FoundryClient,
	txSigner *operatorTxSigner,
	addrs harnessAddrs,
) (PublishResult, error) {
	chainID, err := read.ChainID(ctx)
	if err != nil {
		return PublishResult{}, err
	}
	wantChain := resolveMainnetForkExpectedChainID()
	if chainID != wantChain {
		return PublishResult{}, fmt.Errorf(
			"%w: got %d want %d (%s)",
			ErrChainIDMismatch,
			chainID,
			wantChain,
			mainnetForkChainIDHint(),
		)
	}

	if addrs.Processor == "" {
		return PublishResult{}, fmt.Errorf("mainnet fork: processor address missing in %s", "config/addresses.mainnet-fork.json")
	}
	before, err := highestContiguousProcessorTokenID(ctx, read, addrs.Processor)
	if err != nil {
		before = 0
	}
	_, txMint, tokenID, err := mintMainnetProcessorOnFork(ctx, read, addrs.Processor, req.OperatorAddress)
	if err != nil {
		return PublishResult{}, err
	}
	if tokenID == "" {
		tokenID, err = waitNewProcessorTokenAfterMint(ctx, read, addrs.Processor, txMint, before)
		if err != nil {
			return PublishResult{}, err
		}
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

	txOpen, openErr := openMainnetProcessorIfNeeded(ctx, read, addrs, tokenID)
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

	holderRaw, err := read.Call(ctx, addrs.Processor, "ownerOf(uint256)(address)", tokenID)
	if err != nil {
		return res, err
	}
	txOp, err := ensureOperatorOnContainerFork(ctx, read, addrs, holderRaw, container, req.OperatorAddress)
	if err != nil {
		return res, err
	}
	if txOp != "" {
		res.TransactionHashes = appendUnique(res.TransactionHashes, txOp)
	}

	req.Container = container
	req.Processor = addrs.Processor
	req.TokenID = tokenID
	req.SiteRegistry = addrs.SiteRegistry
	req.Opener = addrs.Opener

	if err := ensureMainnetForkOperatorBalance(ctx, read, req.OperatorAddress); err != nil {
		return res, err
	}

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