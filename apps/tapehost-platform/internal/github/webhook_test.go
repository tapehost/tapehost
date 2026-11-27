package github

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"testing"
)

func TestVerifyWebhookSignature(t *testing.T) {
	secret := "test-secret"
	body := []byte(`{"ref":"refs/heads/main"}`)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write(body)
	sig := "sha256=" + hex.EncodeToString(mac.Sum(nil))
	if err := VerifyWebhookSignature(secret, sig, body); err != nil {
		t.Fatal(err)
	}
	if err := VerifyWebhookSignature(secret, "sha256=deadbeef", body); err == nil {
		t.Fatal("expected invalid signature")
	}
}

func TestBranchName(t *testing.T) {
	if got := BranchName("refs/heads/main"); got != "main" {
		t.Fatalf("got %q", got)
	}
	if got := BranchName("refs/tags/v1"); got != "" {
		t.Fatalf("got %q", got)
	}
}