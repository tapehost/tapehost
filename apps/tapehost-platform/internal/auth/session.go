package auth

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"time"
)

// SessionToken is the opaque cookie value issued to browsers.
type SessionToken struct {
	Raw       string
	TokenHash []byte
	CSRFToken string
}

// NewSessionToken creates random session and CSRF tokens.
func NewSessionToken() (SessionToken, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return SessionToken{}, err
	}
	encoded := base64.RawURLEncoding.EncodeToString(raw)
	hash := sha256.Sum256([]byte(encoded))

	csrf := make([]byte, 32)
	if _, err := rand.Read(csrf); err != nil {
		return SessionToken{}, err
	}
	return SessionToken{
		Raw:       encoded,
		TokenHash: hash[:],
		CSRFToken: hex.EncodeToString(csrf),
	}, nil
}

// HashSessionToken hashes an opaque session cookie for database lookup.
func HashSessionToken(raw string) []byte {
	sum := sha256.Sum256([]byte(raw))
	return sum[:]
}

// SignSession binds the session cookie to the server secret (defense in depth).
func SignSession(secret []byte, raw string) string {
	m := hmac.New(sha256.New, secret)
	m.Write([]byte(raw))
	return hex.EncodeToString(m.Sum(nil))
}

// VerifySessionSignature checks the HMAC suffix on the cookie payload.
func VerifySessionSignature(secret []byte, raw, sig string) bool {
	expected := SignSession(secret, raw)
	return hmac.Equal([]byte(expected), []byte(sig))
}

// SessionCookieValue is stored in the browser cookie.
func SessionCookieValue(secret []byte, raw string) string {
	return raw + "." + SignSession(secret, raw)
}

// ParseSessionCookie extracts raw token and signature.
func ParseSessionCookie(value string) (raw, sig string, err error) {
	i := len(value) - 1 - 64
	if i < 1 || value[i] != '.' {
		return "", "", fmt.Errorf("invalid session cookie")
	}
	return value[:i], value[i+1:], nil
}

// DefaultSessionExpiry returns expiry from now.
func DefaultSessionExpiry(ttl time.Duration) time.Time {
	return time.Now().UTC().Add(ttl)
}