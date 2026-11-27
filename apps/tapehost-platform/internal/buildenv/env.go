package buildenv

import (
	"os"
	"strings"
)

// blockedPrefixes must never reach the build-runner subprocess (customer code execution).
var blockedPrefixes = []string{
	"TAPEHOST_TESTNET_",
	"TAPEHOST_GITHUB_",
	"TAPEHOST_DATABASE",
	"TAPEHOST_SESSION_",
	"DATABASE_",
	"PG",
	"AWS_",
	"GITHUB_",
	"PRIVATE_KEY",
	"SECRET",
	"PASSWORD",
}

// IsolatedBuildEnv returns a minimal environment for build-runner. No publisher or control-plane secrets.
func IsolatedBuildEnv(executor, specPath, resultPath, allowNode string) []string {
	path := os.Getenv("PATH")
	if path == "" {
		path = "/usr/local/bin:/usr/bin:/bin"
	}
	env := []string{
		"PATH=" + path,
		"HOME=/tmp",
		"USER=tapehost-build",
		"CI=true",
		"TAPEHOST_BUILD_SPEC=" + specPath,
		"TAPEHOST_BUILD_RESULT=" + resultPath,
		"TAPEHOST_BUILD_EXECUTOR=" + executor,
		"TAPEHOST_ALLOW_NODE_BUILD=" + allowNode,
	}
	if img := strings.TrimSpace(os.Getenv("TAPEHOST_BUILD_DOCKER_IMAGE")); img != "" {
		env = append(env, "TAPEHOST_BUILD_DOCKER_IMAGE="+img)
	}
	return env
}

// FilterEnviron removes sensitive variables (defense in depth if a caller still merges os.Environ).
func FilterEnviron(in []string) []string {
	var out []string
	for _, kv := range in {
		if i := strings.IndexByte(kv, '='); i > 0 {
			key := kv[:i]
			if isBlocked(key) {
				continue
			}
		}
		out = append(out, kv)
	}
	return out
}

func isBlocked(key string) bool {
	u := strings.ToUpper(key)
	for _, p := range blockedPrefixes {
		if strings.HasPrefix(u, p) {
			return true
		}
	}
	return false
}