package config

import "testing"

func TestPublicAPIBaseFromHTTPAddr(t *testing.T) {
	t.Parallel()
	c := Config{HTTPAddr: ":8080"}
	if got := c.PublicAPIBase(); got != "http://127.0.0.1:8080" {
		t.Fatalf("PublicAPIBase() = %q", got)
	}
	if got := c.GitHubInstallCallbackURL(); got != "http://127.0.0.1:8080/api/v1/github/installations/callback" {
		t.Fatalf("GitHubInstallCallbackURL() = %q", got)
	}
}
