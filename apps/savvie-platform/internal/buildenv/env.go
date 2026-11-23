package buildenv

import (
	"os"
	"strings"
)

// blockedPrefixes must never reach the build-runner subprocess (customer code execution).
var blockedPrefixes = []string{
	"SAVVIE_TESTNET_",
	"SAVVIE_GITHUB_",
	"SAVVIE_DATABASE",
	"SAVVIE_SESSION_",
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
		"USER=savvie-build",
		"CI=true",
		"SAVVIE_BUILD_SPEC=" + specPath,
		"SAVVIE_BUILD_RESULT=" + resultPath,
		"SAVVIE_BUILD_EXECUTOR=" + executor,
		"SAVVIE_ALLOW_NODE_BUILD=" + allowNode,
	}
	if img := strings.TrimSpace(os.Getenv("SAVVIE_BUILD_DOCKER_IMAGE")); img != "" {
		env = append(env, "SAVVIE_BUILD_DOCKER_IMAGE="+img)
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