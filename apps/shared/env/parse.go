package env

import (
	"strconv"
	"strings"
)

// ParseUintField parses the first unsigned integer field from cast-style output.
func ParseUintField(s string) (uint64, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, strconv.ErrSyntax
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
		if n, err := strconv.ParseUint(tok, 10, 64); err == nil {
			return n, nil
		}
		if strings.HasPrefix(tok, "0x") {
			if n, err := strconv.ParseUint(strings.TrimPrefix(tok, "0x"), 16, 64); err == nil {
				return n, nil
			}
		}
	}
	return 0, strconv.ErrSyntax
}