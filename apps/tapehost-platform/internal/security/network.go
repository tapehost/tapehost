package security

import (
	"errors"
	"fmt"
	"os"
	"strings"
)

// Tapehost control plane publishes via customer operators on X Layer testnet (1952).
const (
	AllowedNetworkProfile        = "operator-testnet-1952"
	LegacyNetworkProfile         = "public-testnet-1952"
	AllowedChainID               = int64(1952)
)

var (
	ErrUnsupportedNetwork = errors.New("unsupported network profile")
	ErrMainnetDisabled    = errors.New("mainnet publishing is disabled")
	ErrChainIDMismatch    = errors.New("chain id does not match network profile")
)

// ValidateDeploymentNetwork rejects mainnet and unknown profiles at API boundary.
func ValidateDeploymentNetwork(profile string, chainID int64) error {
	if profile == "" {
		return fmt.Errorf("%w: network profile required", ErrUnsupportedNetwork)
	}
	switch profile {
	case AllowedNetworkProfile:
		if chainID != 0 && chainID != AllowedChainID {
			return ErrChainIDMismatch
		}
		return nil
	case "operator-mainnet-fork":
		if strings.TrimSpace(os.Getenv("TAPEHOST_ENABLE_MAINNET_FORK")) != "1" {
			return fmt.Errorf("%w: mainnet fork disabled", ErrUnsupportedNetwork)
		}
		if chainID != 0 && chainID != AllowedChainID {
			return ErrChainIDMismatch
		}
		return nil
	case LegacyNetworkProfile:
		if strings.TrimSpace(os.Getenv("TAPEHOST_LEGACY_MIGRATION_TOOL")) != "1" {
			return fmt.Errorf("%w: legacy shared publisher disabled", ErrUnsupportedNetwork)
		}
		if chainID != 0 && chainID != AllowedChainID {
			return ErrChainIDMismatch
		}
		return nil
	case "public-mainnet-196", "mainnet", "xlayer-mainnet", "local-fork":
		return fmt.Errorf("%w: profile %q", ErrMainnetDisabled, profile)
	default:
		return fmt.Errorf("%w: %q", ErrUnsupportedNetwork, profile)
	}
}

// ValidatePublishTarget is enforced immediately before publish worker sends transactions.
func ValidatePublishTarget(profile string, chainID int64) error {
	if err := ValidateDeploymentNetwork(profile, chainID); err != nil {
		return err
	}
	if chainID != AllowedChainID {
		return ErrChainIDMismatch
	}
	return nil
}