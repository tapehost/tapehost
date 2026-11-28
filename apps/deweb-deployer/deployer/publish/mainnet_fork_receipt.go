package publish

import (
	"context"
	"encoding/json"
	"fmt"
	"math/big"
	"strings"

	"tapeout/apps/shared/foundry"
)

const erc721TransferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"

type castReceipt struct {
	Status string `json:"status"`
	Logs   []struct {
		Address string   `json:"address"`
		Topics  []string `json:"topics"`
	} `json:"logs"`
}

func highestContiguousProcessorTokenID(
	ctx context.Context,
	client ChainClient,
	processor string,
) (uint64, error) {
	_ = ctx
	// Token ids on the pinned processor are dense from 1..N on the fork.
	lo := uint64(1)
	hi := uint64(1)
	for {
		_, err := client.Call(ctx, processor, "ownerOf(uint256)(address)", fmt.Sprintf("%d", hi))
		if err != nil {
			break
		}
		lo = hi
		if hi >= 1_000_000 {
			break
		}
		hi *= 2
	}
	for lo < hi {
		mid := (lo + hi + 1) / 2
		_, err := client.Call(ctx, processor, "ownerOf(uint256)(address)", fmt.Sprintf("%d", mid))
		if err == nil {
			lo = mid
		} else {
			hi = mid - 1
		}
	}
	if lo == 0 {
		return 0, fmt.Errorf("no processor tokens found at %s", processor)
	}
	return lo, nil
}

func parseProcessorMintTokenID(bin, rpc, txHash, processor string) (uint64, error) {
	txHash = strings.TrimSpace(txHash)
	if txHash == "" {
		return 0, fmt.Errorf("empty tx hash")
	}
	out, err := foundry.CastOutput(bin, rpc, "receipt", "--json", txHash)
	if err != nil {
		return 0, err
	}
	start := strings.Index(out, "{")
	if start < 0 {
		return 0, fmt.Errorf("receipt json not found for %s", txHash)
	}
	var rec castReceipt
	if err := json.Unmarshal([]byte(out[start:]), &rec); err != nil {
		return 0, err
	}
	processor = strings.ToLower(strings.TrimSpace(processor))
	var best uint64
	for _, lg := range rec.Logs {
		if len(lg.Topics) < 4 {
			continue
		}
		if !strings.EqualFold(lg.Address, processor) {
			continue
		}
		if strings.ToLower(lg.Topics[0]) != erc721TransferTopic {
			continue
		}
		if !strings.EqualFold(lg.Topics[1], erc721MintFromTopic()) {
			continue
		}
		id, err := topicToUint64(lg.Topics[3])
		if err != nil {
			continue
		}
		if id > best {
			best = id
		}
	}
	if best == 0 {
		return 0, fmt.Errorf("no Transfer mint log on processor %s in tx %s", processor, txHash)
	}
	return best, nil
}

func erc721MintFromTopic() string {
	return "0x0000000000000000000000000000000000000000000000000000000000000000"
}

func topicToUint64(topic string) (uint64, error) {
	topic = strings.TrimPrefix(strings.ToLower(strings.TrimSpace(topic)), "0x")
	if topic == "" {
		return 0, fmt.Errorf("empty topic")
	}
	n := new(big.Int)
	if _, ok := n.SetString(topic, 16); !ok {
		return 0, fmt.Errorf("invalid topic %q", topic)
	}
	if !n.IsUint64() {
		return 0, fmt.Errorf("topic overflows uint64")
	}
	return n.Uint64(), nil
}