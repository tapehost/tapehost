package github

import "strings"

// RedactSecrets removes installation and bearer tokens from log-safe strings.
func RedactSecrets(s string) string {
	s = redactBearer(s)
	for _, prefix := range []string{"ghs_", "ghu_", "ghr_", "github_pat_"} {
		if i := strings.Index(s, prefix); i >= 0 {
			end := i + len(prefix)
			for end < len(s) && s[end] != ' ' && s[end] != '\n' && s[end] != '"' {
				end++
			}
			s = s[:i] + prefix + "[REDACTED]" + s[end:]
		}
	}
	return s
}

func redactBearer(s string) string {
	const key = "Bearer "
	for {
		i := strings.Index(s, key)
		if i < 0 {
			return s
		}
		j := i + len(key)
		for j < len(s) && s[j] != ' ' && s[j] != '\n' && s[j] != '"' {
			j++
		}
		s = s[:i] + key + "[REDACTED]" + s[j:]
	}
}