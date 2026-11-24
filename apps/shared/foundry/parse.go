package foundry

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

var castAddressRE = regexp.MustCompile(`0x[a-fA-F0-9]{40}`)

func isNoiseLine(line string) bool {
	lower := strings.ToLower(strings.TrimSpace(line))
	return strings.HasPrefix(lower, "warning") || strings.HasPrefix(lower, "error:")
}

// ParseUintDecimal extracts the first decimal/hex integer from noisy cast output.
func ParseUintDecimal(s string) (uint64, error) {
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || isNoiseLine(line) {
			continue
		}
		for _, tok := range strings.Fields(line) {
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
	}
	return 0, fmt.Errorf("no uint in %q", s)
}

// ParseBool extracts true/false from noisy cast output.
func ParseBool(s string) (bool, error) {
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || isNoiseLine(line) {
			continue
		}
		for _, tok := range strings.Fields(line) {
			t := strings.ToLower(strings.Trim(strings.TrimSpace(tok), `"`))
			if t == "true" {
				return true, nil
			}
			if t == "false" {
				return false, nil
			}
			if strings.HasPrefix(t, "0x") {
				hex := strings.TrimLeft(strings.TrimPrefix(t, "0x"), "0")
				if hex != "" {
					return true, nil
				}
				return false, nil
			}
		}
	}
	return false, fmt.Errorf("no bool in %q", s)
}

// ParseEthAddress returns the first checksummed address in cast output.
func ParseEthAddress(s string) (string, error) {
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || isNoiseLine(line) {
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

// ParseReceiptSuccessful is true when status is 1 or true.
func ParseReceiptSuccessful(s string) (bool, error) {
	if n, err := ParseUintDecimal(s); err == nil {
		return n == 1, nil
	}
	return ParseBool(s)
}