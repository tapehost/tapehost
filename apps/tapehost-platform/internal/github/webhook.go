package github

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
)

var ErrInvalidSignature = errors.New("invalid webhook signature")

// VerifyWebhookSignature checks GitHub's X-Hub-Signature-256 header.
func VerifyWebhookSignature(secret, sigHeader string, body []byte) error {
	secret = strings.TrimSpace(secret)
	if secret == "" {
		return ErrInvalidSignature
	}
	if !strings.HasPrefix(sigHeader, "sha256=") {
		return ErrInvalidSignature
	}
	wantHex := strings.TrimPrefix(sigHeader, "sha256=")
	want, err := hex.DecodeString(wantHex)
	if err != nil {
		return ErrInvalidSignature
	}
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write(body)
	got := mac.Sum(nil)
	if !hmac.Equal(got, want) {
		return ErrInvalidSignature
	}
	return nil
}