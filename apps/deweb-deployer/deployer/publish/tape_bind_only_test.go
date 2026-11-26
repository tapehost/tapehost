package publish

import (
	"context"
	"testing"
)

func TestPublishOperatorTapeBindOnlyRejectsNonOwner(t *testing.T) {
	mc := &bindingMockChain{
		mockChain: mockChain{chainID: 1952},
		processor: "0xf000000000000000000000000000000000000004",
	}
	req := PublishRequest{
		Profile:          ProfileOperatorTestnet1952,
		TapeBindOnly:     true,
		Container:        "0x000000000000000000000000000000000000c0ffee",
		Processor:        mc.processor,
		TokenID:          "1",
		OperatorAddress:  "0x000000000000000000000000000000000000dEaD",
		OperatorWalletID: "w",
		ApplicationID:    "a",
		QueueID:          "q",
		RepoRoot: t.TempDir(),
	}.WithChain(mc)
	writeHarnessConfig(t, req.RepoRoot)
	_, err := publishOperatorTapeBindOnly(context.Background(), req)
	if err == nil {
		t.Fatal("expected owner mismatch error")
	}
}