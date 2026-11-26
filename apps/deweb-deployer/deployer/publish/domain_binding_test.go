package publish

import (
	"context"
	"fmt"
	"testing"
)

func TestSiteReadyForBindOnChainPaths(t *testing.T) {
	container := "0x000000000000000000000000000000000000c0ffee"
	mc := &bindingMockChain{
		mockChain: mockChain{chainID: 1952},
		pathCount: 0,
	}
	res := PublishResult{
		Container:      container,
		PartialFailure: true,
		Files:          []PublishedFile{{Path: "index.html", Verified: false}},
	}
	if siteReadyForBind(context.Background(), mc, "0xreg", res) {
		t.Fatal("expected false when pathCount is 0")
	}
	res.SiteRegistry = "0xreg"
	mc.pathCount = 3
	if !siteReadyForBind(context.Background(), mc, "0xreg", res) {
		t.Fatal("expected on-chain pathCount to satisfy bind readiness")
	}
}

func TestPublishFilesVerified(t *testing.T) {
	if publishFilesVerified(PublishResult{Files: nil}) {
		t.Fatal("expected false for empty files")
	}
	if !publishFilesVerified(PublishResult{
		Files: []PublishedFile{{Path: "a", Verified: true}},
	}) {
		t.Fatal("expected true")
	}
	if publishFilesVerified(PublishResult{
		PartialFailure: true,
		Files:          []PublishedFile{{Path: "a", Verified: true}},
	}) {
		t.Fatal("expected false for partial failure")
	}
}

func TestFinalizeOperatorTapeBindingSkipsLegacyHarness(t *testing.T) {
	res := PublishResult{
		Container: "0x0000000000000000000000000000000000000001",
		Processor: "0x0000000000000000000000000000000000000002",
		TokenID:   "1",
		Files:     []PublishedFile{{Path: "a", Verified: true}},
	}
	addrs := harnessAddrs{
		Factory:      "0xf000000000000000000000000000000000000001",
		DomainBinding: "0x0000000000000000000000000000000000000000",
	}
	out := finalizeOperatorTapeBinding(context.Background(), &mockChain{}, nil, PublishRequest{}, addrs, res)
	if out.TapeBinding == nil || out.TapeBinding.Status != "skipped" {
		t.Fatalf("expected skipped, got %#v", out.TapeBinding)
	}
}

func TestFinalizeOperatorTapeBindingAlreadyLive(t *testing.T) {
	processor := "0xf000000000000000000000000000000000000004"
	factory := "0xf000000000000000000000000000000000000001"
	binding := "0xf0000000000000000000000000000000000000b1"
	container := "0x000000000000000000000000000000000000c0ffee"
	mc := &bindingMockChain{
		mockChain: mockChain{chainID: 1952},
		factory:   factory,
		processor: processor,
		binding:   binding,
		live:      true,
		paidUntil: 9_999_999,
	}
	res := PublishResult{
		Container: container,
		Processor: processor,
		TokenID:   "7",
		Files:     []PublishedFile{{Path: "index.html", Verified: true}},
	}
	addrs := harnessAddrs{Factory: factory, DomainBinding: binding}
	out := finalizeOperatorTapeBinding(context.Background(), mc, nil, PublishRequest{}, addrs, res)
	if out.TapeBinding == nil || out.TapeBinding.Status != "already_live" {
		t.Fatalf("expected already_live, got %#v", out.TapeBinding)
	}
	if out.TapeBinding.TapeName != "7.2.0.tape" {
		t.Fatalf("tape name %q", out.TapeBinding.TapeName)
	}
}

type bindingMockChain struct {
	mockChain
	factory   string
	processor string
	binding   string
	live      bool
	paidUntil uint64
	monthly   uint64
	pathCount uint64
}

func (m *bindingMockChain) Call(ctx context.Context, contract, sig string, args ...string) (string, error) {
	switch sig {
	case "cpuCount()(uint256)":
		return "1", nil
	case "cpuAt(uint256)(address)":
		return m.processor, nil
	case "isLive(string,address)(bool)":
		if m.live {
			return "true", nil
		}
		return "false", nil
	case "monthlyFee()(uint256)":
		if m.monthly == 0 {
			m.monthly = 100_000_000_000_000
		}
		return fmt.Sprintf("%d", m.monthly), nil
	case "containerPaidUntil(address)(uint40)":
		return fmt.Sprintf("%d", m.paidUntil), nil
	case "pathCount(address)(uint256)":
		if m.pathCount == 0 {
			return "0", nil
		}
		return fmt.Sprintf("%d", m.pathCount), nil
	}
	return m.mockChain.Call(ctx, contract, sig, args...)
}