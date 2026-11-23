package publish

import (
	"strconv"
	"strings"
)

// ParseFileInfoFromCast extracts sha256 (hex, optional 0x) and size from cast multiline fileInfo output.
func ParseFileInfoFromCast(output string, shaLine, sizeLine int) (sha string, size int64, ok bool) {
	lines := strings.Split(output, "\n")
	if sizeLine-1 >= len(lines) {
		return "", 0, false
	}
	sizeStr := strings.Fields(lines[sizeLine-1])[0]
	size, err := strconv.ParseInt(sizeStr, 10, 64)
	if err != nil {
		return "", 0, false
	}
	if shaLine-1 >= len(lines) {
		return "", 0, false
	}
	sha = strings.Trim(strings.TrimSpace(lines[shaLine-1]), `"`)
	return sha, size, true
}

// VerifyFileOnChain compares local digest and size with fileInfo lines (1-based line indices).
func VerifyFileOnChain(localSHA string, localSize int64, fileInfoOutput string, shaLine, sizeLine int) bool {
	chainSHA, chainSize, ok := ParseFileInfoFromCast(fileInfoOutput, shaLine, sizeLine)
	if !ok {
		return false
	}
	local := strings.TrimPrefix(strings.ToLower(localSHA), "0x")
	chain := strings.TrimPrefix(strings.ToLower(chainSHA), "0x")
	return chainSize == localSize && strings.EqualFold(chain, local)
}