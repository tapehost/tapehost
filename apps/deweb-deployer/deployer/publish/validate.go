package publish

import (
	"fmt"
	"strconv"
	"strings"
)

func validateRequest(req *PublishRequest) error {
	switch req.Profile {
	case ProfileLocalFork:
		if req.ContainerPolicy != "" && req.ContainerPolicy != ContainerReuseFixedCircuit {
			return fmt.Errorf("%w: local fork requires %s", ErrPolicyMismatch, ContainerReuseFixedCircuit)
		}
		if req.ContainerPolicy == "" {
			req.ContainerPolicy = ContainerReuseFixedCircuit
		}
		if req.PrivateKey != "" {
			return fmt.Errorf("%w: private key not used on local fork profile", ErrProfileMismatch)
		}
	case ProfilePublicTestnet1952:
		if req.ContainerPolicy != "" && req.ContainerPolicy != ContainerNewPerDeployment {
			return fmt.Errorf("%w: public testnet requires %s", ErrPolicyMismatch, ContainerNewPerDeployment)
		}
		if req.ContainerPolicy == "" {
			req.ContainerPolicy = ContainerNewPerDeployment
		}
		if req.Processor != "" || req.TokenID != "" {
			return fmt.Errorf("%w: processor/token must not be preset on public testnet (always mint new)", ErrProfileMismatch)
		}
	default:
		return fmt.Errorf("%w: %q", ErrInvalidProfile, req.Profile)
	}
	if req.ArtifactDir == "" {
		return fmt.Errorf("%w: artifact dir required", ErrArtifactRoot)
	}
	return nil
}

func parseUintDecimal(s string) (uint64, error) {
	fields := strings.Fields(strings.TrimSpace(s))
	if len(fields) == 0 {
		return 0, fmt.Errorf("empty uint")
	}
	return strconv.ParseUint(fields[0], 10, 64)
}