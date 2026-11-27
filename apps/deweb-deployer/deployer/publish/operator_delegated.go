package publish

import (
	"context"
	"encoding/hex"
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
	registry := p.req.SiteRegistry
	if registry == "" {
		registry = localSiteRegistry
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
	dataHex := "0x" + hex.EncodeToString(art.Bytes)
	shaArg := "0x" + art.SHA256Hex
	pf := PublishedFile{
		Path:        art.RelPath,
		ContentType: art.ContentType,
		Size:        int64(len(art.Bytes)),
		SHA256:      art.SHA256Hex,
	}
	tx, err := p.sendContractCall(ctx, registry,
		"putFile(address,string,string,bytes32,bytes)", "", container, art.RelPath, art.ContentType, shaArg, dataHex)
	pf.TxHash = tx
	if err != nil {
		pf.PublishErr = err.Error()
		return pf, fmt.Errorf("putFile %s: %w", art.RelPath, err)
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