package github

import (
	"strings"
	"testing"
)

func TestRedactSecrets(t *testing.T) {
	in := "clone failed: AUTHORIZATION: bearer ghs_abcdefghijklmnop"
	out := RedactSecrets(in)
	if out == in {
		t.Fatal("expected redaction")
	}
	if strings.Contains(out, "ghs_abcdefghijklmnop") {
		t.Fatalf("token leaked: %s", out)
	}
}