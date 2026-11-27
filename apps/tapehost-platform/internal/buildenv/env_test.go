package buildenv

import (
	"strings"
	"testing"
)

func TestIsolatedBuildEnvBlocksSecretsInFilter(t *testing.T) {
	in := []string{
		"PATH=/bin",
		"TAPEHOST_TESTNET_PRIVATE_KEY=0xdead",
		"TAPEHOST_GITHUB_APP_PRIVATE_KEY=pem",
		"OK=value",
	}
	out := FilterEnviron(in)
	if len(out) != 2 {
		t.Fatalf("got %v", out)
	}
}

func TestIsolatedBuildEnvMinimal(t *testing.T) {
	env := IsolatedBuildEnv("docker", "/tmp/spec.json", "/tmp/out.json", "0")
	for _, kv := range env {
		if strings.Contains(kv, "TESTNET_PRIVATE") || strings.Contains(kv, "GITHUB_APP_PRIVATE") {
			t.Fatalf("leaked: %s", kv)
		}
	}
}