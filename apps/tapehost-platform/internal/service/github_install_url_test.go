package service

import (
	"os"
	"path/filepath"
	"testing"

	"tapeout/apps/tapehost-platform/internal/config"

	"github.com/google/uuid"
)

func TestGitHubInstallURLFromEnv(t *testing.T) {
	root, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for root != "" {
		if _, err := os.Stat(filepath.Join(root, "go.mod")); err == nil {
			break
		}
		root = filepath.Dir(root)
	}
	pem := filepath.Join(root, "tapehost-hosting.2026-11-22.private-key.pem")
	if _, err := os.Stat(pem); err != nil {
		t.Skip("hosting pem not in repo root")
	}
	_ = os.Setenv("TAPEHOST_DATABASE_URL", "postgres://x")
	_ = os.Setenv("TAPEHOST_SESSION_SECRET", "change-me-to-at-least-32-random-bytes-long")
	_ = os.Setenv("TAPEHOST_GITHUB_APP_ID", "5877994")
	_ = os.Setenv("TAPEHOST_GITHUB_APP_SLUG", "tapehost-hosting")
	_ = os.Setenv("TAPEHOST_GITHUB_APP_PRIVATE_KEY_PATH", pem)

	cfg, err := config.Load()
	if err != nil {
		t.Fatal(err)
	}
	cl, err := config.GitHubClient(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if cl == nil {
		t.Fatal("expected github client")
	}
	svc := NewGitHubService(nil, nil, nil, cl, cfg.GitHubAppSlug, cfg.GitHubStateSecret, "", cfg.DefaultNetworkProfile, cfg.DefaultChainID)
	u, err := svc.InstallURL(uuid.New())
	if err != nil {
		t.Fatal(err)
	}
	if u == "" {
		t.Fatal("empty url")
	}
	t.Log(u)
}