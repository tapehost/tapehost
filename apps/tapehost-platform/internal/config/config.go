package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds tapehost-api process configuration.
type Config struct {
	HTTPAddr          string
	DatabaseURL       string
	SessionSecret     []byte
	CookieSecure      bool
	CookieSameSite    string
	AllowedOrigin     string
	SessionTTL        time.Duration
	MigrationsDir     string
	ShutdownTimeout   time.Duration
	RegistrationOpen  bool
	RateLimitAuthPerM int
	DataDir           string
	BuildRunnerBin    string
	MaxUploadBytes    int64
	BuildExecutor     string
	RepoRoot          string
	PublishEnabled    bool
	TestnetPrivateKey string
	TestnetViewerURL  string

	GitHubAppID          int64
	GitHubAppPrivateKey  []byte
	GitHubAppSlug        string
	GitHubWebhookSecret  string
	GitHubStateSecret    []byte
	DefaultNetworkProfile string
	DefaultChainID        int64
}

// Load reads environment variables for local and production runs.
func Load() (Config, error) {
	c := Config{
		HTTPAddr:          env("TAPEHOST_HTTP_ADDR", ":8080"),
		DatabaseURL:       os.Getenv("TAPEHOST_DATABASE_URL"),
		CookieSecure:      env("TAPEHOST_COOKIE_SECURE", "false") == "true",
		CookieSameSite:    env("TAPEHOST_COOKIE_SAMESITE", "Lax"),
		AllowedOrigin:     env("TAPEHOST_ALLOWED_ORIGIN", "http://127.0.0.1:5173"),
		SessionTTL:        7 * 24 * time.Hour,
		MigrationsDir:     env("TAPEHOST_MIGRATIONS_DIR", "apps/tapehost-platform/migrations"),
		ShutdownTimeout:   15 * time.Second,
		RegistrationOpen:  env("TAPEHOST_REGISTRATION_OPEN", "true") == "true",
		RateLimitAuthPerM: 20,
		DataDir:           env("TAPEHOST_DATA_DIR", "./.tapehost-data"),
		BuildRunnerBin:    env("TAPEHOST_BUILD_RUNNER", "bin/build-runner"),
		BuildExecutor:     env("TAPEHOST_BUILD_EXECUTOR", "docker"),
		MaxUploadBytes:    100 << 20,
		RepoRoot:          env("TAPEHOST_REPO_ROOT", ""),
		PublishEnabled:    env("TAPEHOST_PUBLISH_ENABLED", "false") == "true",
		TestnetPrivateKey: os.Getenv("TAPEHOST_TESTNET_PRIVATE_KEY"),
		TestnetViewerURL:  env("TAPEHOST_TESTNET_VIEWER_URL", "http://127.0.0.1:4173/apps/deweb-viewer/web/testnet-viewer/index.html"),
		GitHubAppSlug:         env("TAPEHOST_GITHUB_APP_SLUG", ""),
		DefaultNetworkProfile: env("TAPEHOST_DEFAULT_NETWORK_PROFILE", "public-testnet-1952"),
		DefaultChainID:        1952,
	}
	if v := os.Getenv("TAPEHOST_DEFAULT_CHAIN_ID"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			return Config{}, err
		}
		c.DefaultChainID = n
	}
	if v := os.Getenv("TAPEHOST_GITHUB_APP_ID"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			return Config{}, err
		}
		c.GitHubAppID = n
	}
	if pem := os.Getenv("TAPEHOST_GITHUB_APP_PRIVATE_KEY"); pem != "" {
		c.GitHubAppPrivateKey = []byte(pem)
	} else if path := os.Getenv("TAPEHOST_GITHUB_APP_PRIVATE_KEY_PATH"); path != "" {
		data, err := os.ReadFile(path)
		if err != nil {
			return Config{}, fmt.Errorf("github app private key: %w", err)
		}
		c.GitHubAppPrivateKey = data
	}
	c.GitHubWebhookSecret = os.Getenv("TAPEHOST_GITHUB_WEBHOOK_SECRET")
	if v := os.Getenv("TAPEHOST_MAX_UPLOAD_BYTES"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			return Config{}, err
		}
		c.MaxUploadBytes = n
	}
	secret := os.Getenv("TAPEHOST_SESSION_SECRET")
	if len(secret) < 32 {
		return Config{}, fmt.Errorf("TAPEHOST_SESSION_SECRET must be at least 32 bytes")
	}
	c.SessionSecret = []byte(secret)
	if ws := os.Getenv("TAPEHOST_GITHUB_STATE_SECRET"); ws != "" {
		if len(ws) < 16 {
			return Config{}, fmt.Errorf("TAPEHOST_GITHUB_STATE_SECRET must be at least 16 bytes")
		}
		c.GitHubStateSecret = []byte(ws)
	} else {
		c.GitHubStateSecret = c.SessionSecret
	}
	if c.DatabaseURL == "" {
		return Config{}, fmt.Errorf("TAPEHOST_DATABASE_URL is required")
	}
	if v := os.Getenv("TAPEHOST_SESSION_TTL_HOURS"); v != "" {
		h, err := strconv.Atoi(v)
		if err != nil {
			return Config{}, err
		}
		c.SessionTTL = time.Duration(h) * time.Hour
	}
	if v := os.Getenv("TAPEHOST_RATE_LIMIT_AUTH_PER_MIN"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil {
			return Config{}, err
		}
		c.RateLimitAuthPerM = n
	}
	return c, nil
}

// PublicAPIBase is the browser-reachable origin for API routes (GitHub redirects here after install).
func (c Config) PublicAPIBase() string {
	if u := strings.TrimSpace(os.Getenv("TAPEHOST_PUBLIC_API_URL")); u != "" {
		return strings.TrimRight(u, "/")
	}
	addr := strings.TrimSpace(c.HTTPAddr)
	if addr == "" {
		addr = ":8080"
	}
	if strings.HasPrefix(addr, ":") {
		return "http://127.0.0.1" + addr
	}
	if strings.HasPrefix(addr, "127.0.0.1") || strings.HasPrefix(addr, "localhost") {
		if !strings.HasPrefix(addr, "http") {
			return "http://" + strings.TrimRight(addr, "/")
		}
	}
	return "http://" + strings.TrimRight(addr, "/")
}

func (c Config) GitHubInstallCallbackURL() string {
	return c.PublicAPIBase() + "/api/v1/github/installations/callback"
}

func env(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

// LoadFromEnv is a test helper that sets overrides then loads config.
func LoadFromEnv(overrides map[string]string) (Config, error) {
	for k, v := range overrides {
		_ = os.Setenv(k, v)
	}
	return Load()
}