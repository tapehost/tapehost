package github

import (
	"context"
	"strings"
	"testing"
)

func TestClonePinnedInvalidSHA(t *testing.T) {
	err := ClonePinned(context.Background(), "acme", "repo", "not-a-sha", t.TempDir(), "token")
	if err == nil {
		t.Fatal("expected error")
	}
}

func TestGitHubHTTPExtraHeaderIsBasicNotBearer(t *testing.T) {
	h := gitHubHTTPExtraHeader("ghs_testtoken")
	if strings.Contains(h, "bearer") {
		t.Fatal("must not use bearer for git smart HTTP")
	}
	if !strings.Contains(h, "x-access-token") && !strings.Contains(h, "eC1hY2Nlc3MtdG9rZW46") {
		// base64("x-access-token:ghs_testtoken") contains credential scheme
		if !strings.Contains(h, "basic ") {
			t.Fatalf("unexpected header %q", h)
		}
	}
}