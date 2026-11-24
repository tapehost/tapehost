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