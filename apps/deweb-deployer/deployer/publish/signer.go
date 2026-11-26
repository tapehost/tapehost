package publish

import (
	"fmt"
	"strings"

	"github.com/ethereum/go-ethereum/crypto"
)

func signerAddressFromPK(pk string) (string, error) {
	pk = strings.TrimSpace(pk)
	pk = strings.TrimPrefix(pk, "0x")
	key, err := crypto.HexToECDSA(pk)
	if err != nil {
		return "", fmt.Errorf("private key: %w", err)
	}
	return crypto.PubkeyToAddress(key.PublicKey).Hex(), nil
}

// publisherSignerAddress is the EOA that signs publishes (operator custody or local testnet key).
func publisherSignerAddress(operatorAddress, privateKey string) (string, error) {
	if addr := strings.TrimSpace(operatorAddress); addr != "" {
		if parsed, err := parseEthAddress(addr); err == nil {
			return parsed, nil
		}
		return addr, nil
	}
	return signerAddressFromPK(privateKey)
}