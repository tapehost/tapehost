package security

import gh "tapeout/apps/tapehost-platform/internal/github"

// RedactLog scrubs tokens and keys from strings destined for logs or the dashboard.
func RedactLog(s string) string {
	return gh.RedactSecrets(s)
}