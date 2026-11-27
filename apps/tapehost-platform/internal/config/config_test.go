package config

import "testing"

func TestGitHubStateSecretDefaultsToSession(t *testing.T) {
	cfg, err := LoadFromEnv(map[string]string{
		"TAPEHOST_DATABASE_URL": "postgres://u",
		"TAPEHOST_SESSION_SECRET": "change-me-to-at-least-32-random-bytes-long",
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.GitHubStateSecret) < 16 {
		t.Fatalf("github state secret len %d", len(cfg.GitHubStateSecret))
	}
	if string(cfg.GitHubStateSecret) != string(cfg.SessionSecret) {
		t.Fatal("expected github state secret to match session secret")
	}
}