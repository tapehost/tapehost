package env

import (
	"strconv"
	"strings"
)

// ParseUintField parses the first unsigned integer field from cast-style output.
func ParseUintField(s string) (uint64, error) {
	s = strings.TrimSpace(strings.Fields(s)[0])
	return strconv.ParseUint(s, 10, 64)
}