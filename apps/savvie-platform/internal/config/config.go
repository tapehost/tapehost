package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds savvie-api process configuration.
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
}

// Load reads environment variables for local and production runs.
func Load() (Config, error) {
	c := Config{
		HTTPAddr:          env("SAVVIE_HTTP_ADDR", ":8080"),
		DatabaseURL:       os.Getenv("SAVVIE_DATABASE_URL"),
		CookieSecure:      env("SAVVIE_COOKIE_SECURE", "false") == "true",
		CookieSameSite:    env("SAVVIE_COOKIE_SAMESITE", "Lax"),
		AllowedOrigin:     env("SAVVIE_ALLOWED_ORIGIN", "http://127.0.0.1:5173"),
		SessionTTL:        7 * 24 * time.Hour,
		MigrationsDir:     env("SAVVIE_MIGRATIONS_DIR", "apps/savvie-platform/migrations"),
		ShutdownTimeout:   15 * time.Second,
		RegistrationOpen:  env("SAVVIE_REGISTRATION_OPEN", "true") == "true",
		RateLimitAuthPerM: 20,
		DataDir:           env("SAVVIE_DATA_DIR", "./.savvie-data"),
		BuildRunnerBin:    env("SAVVIE_BUILD_RUNNER", "bin/build-runner"),
		BuildExecutor:     env("SAVVIE_BUILD_EXECUTOR", "docker"),
		MaxUploadBytes:    100 << 20,
		RepoRoot:          env("SAVVIE_REPO_ROOT", ""),
		PublishEnabled:    env("SAVVIE_PUBLISH_ENABLED", "false") == "true",
		TestnetPrivateKey: os.Getenv("SAVVIE_TESTNET_PRIVATE_KEY"),
		TestnetViewerURL:  env("SAVVIE_TESTNET_VIEWER_URL", "http://127.0.0.1:4173/apps/deweb-viewer/web/testnet-viewer/index.html"),
	}
	if v := os.Getenv("SAVVIE_MAX_UPLOAD_BYTES"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			return Config{}, err
		}
		c.MaxUploadBytes = n
	}
	secret := os.Getenv("SAVVIE_SESSION_SECRET")
	if len(secret) < 32 {
		return Config{}, fmt.Errorf("SAVVIE_SESSION_SECRET must be at least 32 bytes")
	}
	c.SessionSecret = []byte(secret)
	if c.DatabaseURL == "" {
		return Config{}, fmt.Errorf("SAVVIE_DATABASE_URL is required")
	}
	if v := os.Getenv("SAVVIE_SESSION_TTL_HOURS"); v != "" {
		h, err := strconv.Atoi(v)
		if err != nil {
			return Config{}, err
		}
		c.SessionTTL = time.Duration(h) * time.Hour
	}
	if v := os.Getenv("SAVVIE_RATE_LIMIT_AUTH_PER_MIN"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil {
			return Config{}, err
		}
		c.RateLimitAuthPerM = n
	}
	return c, nil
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