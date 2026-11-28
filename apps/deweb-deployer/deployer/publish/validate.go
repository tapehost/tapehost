package publish

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

var castAddressRE = regexp.MustCompile(`0x[a-fA-F0-9]{40}`)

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
	case ProfileOperatorMainnetFork:
		if req.PrivateKey != "" {
			return fmt.Errorf("%w: private key forbidden on operator mainnet fork profile", ErrSharedKeyForbidden)
		}
		if req.OperatorWalletID == "" || req.OperatorAddress == "" || req.ApplicationID == "" || req.QueueID == "" {
			return ErrOperatorPublishMeta
		}
		if req.TapeBindOnly {
			if req.Container == "" || req.Processor == "" || req.TokenID == "" {
				return ErrOperatorReuseRequired
			}
			req.ContainerPolicy = ContainerReuseExisting
		}
		if req.ContainerPolicy == "" {
			if req.Container != "" {
				req.ContainerPolicy = ContainerReuseExisting
			} else {
				req.ContainerPolicy = ContainerNewPerDeployment
			}
		}
		if req.ContainerPolicy == ContainerReuseExisting {
			if req.Container == "" || req.Processor == "" || req.TokenID == "" {
				return ErrOperatorReuseRequired
			}
		}
		if req.ContainerPolicy == ContainerNewPerDeployment {
			if req.Processor != "" || req.TokenID != "" || req.Container != "" {
				return fmt.Errorf("%w: processor/token/container must not be preset for new operator mint", ErrProfileMismatch)
			}
		}
	case ProfileOperatorTestnet1952:
		if req.PrivateKey != "" {
			return fmt.Errorf("%w: private key forbidden on operator testnet profile", ErrSharedKeyForbidden)
		}
		if req.OperatorWalletID == "" || req.OperatorAddress == "" || req.ApplicationID == "" || req.QueueID == "" {
			return ErrOperatorPublishMeta
		}
		if req.TapeBindOnly {
			if req.Container == "" || req.Processor == "" || req.TokenID == "" {
				return ErrOperatorReuseRequired
			}
			req.ContainerPolicy = ContainerReuseExisting
		}
		if req.ContainerPolicy == "" {
			if req.Container != "" {
				req.ContainerPolicy = ContainerReuseExisting
			} else {
				req.ContainerPolicy = ContainerNewPerDeployment
			}
		}
		if req.ContainerPolicy == ContainerReuseExisting {
			if req.Container == "" || req.Processor == "" || req.TokenID == "" {
				return ErrOperatorReuseRequired
			}
		}
		if req.ContainerPolicy == ContainerNewPerDeployment {
			if req.Processor != "" || req.TokenID != "" || req.Container != "" {
				return fmt.Errorf("%w: processor/token/container must not be preset for new operator mint", ErrProfileMismatch)
			}
		}
	case ProfileOperatorDelegatedFork:
		if req.ContainerPolicy != "" && req.ContainerPolicy != ContainerReuseExisting {
			return fmt.Errorf("%w: operator delegated requires %s", ErrPolicyMismatch, ContainerReuseExisting)
		}
		if req.ContainerPolicy == "" {
			req.ContainerPolicy = ContainerReuseExisting
		}
		if req.PrivateKey != "" {
			return fmt.Errorf("%w: private key forbidden on operator delegated profile", ErrSharedKeyForbidden)
		}
		if req.Container == "" || req.Processor == "" || req.TokenID == "" {
			return ErrOperatorReuseRequired
		}
		if req.OperatorWalletID == "" || req.OperatorAddress == "" || req.ApplicationID == "" || req.QueueID == "" {
			return ErrOperatorPublishMeta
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
	if req.ArtifactDir == "" && !req.TapeBindOnly {
		return fmt.Errorf("%w: artifact dir required", ErrArtifactRoot)
	}
	return nil
}

func parseUintDecimal(s string) (uint64, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, fmt.Errorf("empty uint")
	}
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		lower := strings.ToLower(line)
		if strings.HasPrefix(lower, "warning") || strings.HasPrefix(lower, "error") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) == 0 {
			continue
		}
		tok := fields[0]
		if strings.HasPrefix(tok, "0x") || strings.HasPrefix(tok, "0X") {
			n, err := strconv.ParseUint(strings.TrimPrefix(strings.TrimPrefix(tok, "0x"), "0X"), 16, 64)
			if err == nil {
				return n, nil
			}
		}
		if n, err := strconv.ParseUint(tok, 10, 64); err == nil {
			return n, nil
		}
	}
	return 0, fmt.Errorf("no uint in cast output: %q", s)
}

func parseCastBool(s string) (bool, error) {
	var saw bool
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		lower := strings.ToLower(line)
		if strings.HasPrefix(lower, "warning") || strings.HasPrefix(lower, "error:") {
			continue
		}
		for _, tok := range strings.Fields(line) {
			t := strings.ToLower(strings.Trim(strings.TrimSpace(tok), `"`))
			if t == "true" {
				return true, nil
			}
			if t == "false" {
				saw = true
				continue
			}
			if strings.HasPrefix(t, "0x") {
				saw = true
				hex := strings.TrimLeft(strings.TrimPrefix(t, "0x"), "0")
				if hex != "" {
					return true, nil
				}
			}
		}
	}
	if saw {
		return false, nil
	}
	return false, fmt.Errorf("no bool in cast output: %q", s)
}

func castBoolTrue(s string) bool {
	v, err := parseCastBool(s)
	return err == nil && v
}

func parseEthAddress(s string) (string, error) {
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		lower := strings.ToLower(line)
		if strings.HasPrefix(lower, "warning") || strings.HasPrefix(lower, "error:") {
			continue
		}
		if m := castAddressRE.FindString(line); m != "" {
			return m, nil
		}
	}
	if m := castAddressRE.FindString(s); m != "" {
		return m, nil
	}
	return "", fmt.Errorf("no address in cast output: %q", s)
}