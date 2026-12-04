package publish

import (
	"fmt"
	"strings"
)

// tolerateOperatorTxLag treats indexer-lag errors as non-fatal when a tx hash was broadcast.
// Callers confirm success via on-chain reads (SiteRegistry, ownerOf, etc.).
func tolerateOperatorTxLag(txHash string, sendErr error, step string) error {
	if sendErr == nil {
		return nil
	}
	if isBroadcastIndexerLag(sendErr) {
		if txHash != "" {
			publishLog("%s: tx %s broadcast (receipt lag — confirm on-chain)", step, txHash)
		} else {
			publishLog("%s: receipt lag — confirm on-chain", step)
		}
		return nil
	}
	return fmt.Errorf("%s: %w", step, sendErr)
}

// operatorTxCarriesValue is true when the signed tx sends native OKB (mint/tapeout/open fees).
// Payable calls must not be resigned and rebroadcast — each attempt spends OKB again.
func operatorTxCarriesValue(valueWei string) bool {
	v := strings.TrimSpace(valueWei)
	if v == "" || v == "0" {
		return false
	}
	n, err := parseUintDecimal(v)
	return err == nil && n > 0
}