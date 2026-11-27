package config

import (
	gh "tapeout/apps/tapehost-platform/internal/github"
)

// GitHubClient builds an API client when app credentials are configured.
func GitHubClient(cfg Config) (*gh.Client, error) {
	if cfg.GitHubAppID == 0 || len(cfg.GitHubAppPrivateKey) == 0 {
		return nil, nil
	}
	key, err := gh.ParsePrivateKeyPEM(cfg.GitHubAppPrivateKey)
	if err != nil {
		return nil, err
	}
	return gh.NewClient(gh.AppCredentials{AppID: cfg.GitHubAppID, PrivateKey: key}), nil
}