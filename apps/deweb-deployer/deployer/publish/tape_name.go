package publish

import (
	"context"
	"fmt"
	"strconv"
	"strings"
)

const xlayerTestnetTapeArea = 2

// FormatCanonicalTapeName matches vendor/TapeKit/kernel/src/name.go formatName (area 2 → token.cpu.tape).
func FormatCanonicalTapeName(tokenID uint64, cpuIndex uint64, area uint64) string {
	if area == 0 {
		return fmt.Sprintf("%d.%d.tape", tokenID, cpuIndex)
	}
	return fmt.Sprintf("%d.%d.%d.tape", tokenID, area, cpuIndex)
}

func resolveProcessorCPUIndex(ctx context.Context, client ChainClient, factory, processor string) (uint64, error) {
	countRaw, err := client.Call(ctx, factory, "cpuCount()(uint256)")
	if err != nil {
		return 0, fmt.Errorf("cpuCount: %w", err)
	}
	count, err := parseUintDecimal(countRaw)
	if err != nil {
		return 0, err
	}
	proc := strings.ToLower(strings.TrimSpace(processor))
	for i := uint64(0); i < count; i++ {
		atRaw, err := client.Call(ctx, factory, "cpuAt(uint256)(address)", strconv.FormatUint(i, 10))
		if err != nil {
			return 0, fmt.Errorf("cpuAt(%d): %w", i, err)
		}
		at, err := parseEthAddress(atRaw)
		if err != nil {
			continue
		}
		if strings.EqualFold(at, proc) {
			return i, nil
		}
	}
	return 0, fmt.Errorf("processor %s is not registered on factory %s", processor, factory)
}

func deriveCanonicalTapeName(ctx context.Context, client ChainClient, factory, processor, tokenID string) (string, uint64, error) {
	tid, err := parseUintDecimal(tokenID)
	if err != nil {
		return "", 0, err
	}
	cpu, err := resolveProcessorCPUIndex(ctx, client, factory, processor)
	if err != nil {
		return "", 0, err
	}
	return FormatCanonicalTapeName(tid, cpu, xlayerTestnetTapeArea), cpu, nil
}