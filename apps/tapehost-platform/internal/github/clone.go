package github

import (
	"context"
	"encoding/base64"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
)

var shaPattern = regexp.MustCompile(`^[0-9a-fA-F]{4,40}$`)

// ClonePinned checks out an exact commit SHA without embedding credentials in the remote URL.
func ClonePinned(ctx context.Context, owner, repo, commitSHA, destDir, token string) error {
	commitSHA = strings.TrimSpace(commitSHA)
	if !shaPattern.MatchString(commitSHA) {
		return fmt.Errorf("invalid commit sha")
	}
	owner = strings.TrimSpace(owner)
	repo = strings.TrimSpace(repo)
	if owner == "" || repo == "" {
		return fmt.Errorf("repository owner/name required")
	}
	if err := os.RemoveAll(destDir); err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(destDir), 0o750); err != nil {
		return err
	}
	remote := RepositoryCloneURL(owner, repo)
	// GitHub git smart HTTP rejects Bearer; installation tokens use Basic x-access-token (GitHub App docs).
	cfgKey := gitHubHTTPExtraHeader(token)
	git := func(args ...string) error {
		cmd := exec.CommandContext(ctx, "git", append([]string{"-c", cfgKey}, args...)...)
		cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0", "GIT_ASKPASS=/usr/bin/false")
		out, err := cmd.CombinedOutput()
		if err != nil {
			return fmt.Errorf("%w: %s", err, RedactSecrets(string(out)))
		}
		return nil
	}
	if err := git("clone", "--no-checkout", remote, destDir); err != nil {
		return fmt.Errorf("clone: %w", err)
	}
	if err := git("-C", destDir, "fetch", "--depth", "1", "origin", commitSHA); err != nil {
		return fmt.Errorf("fetch: %w", err)
	}
	if err := git("-C", destDir, "checkout", "--detach", commitSHA); err != nil {
		return fmt.Errorf("checkout: %w", err)
	}
	return nil
}

func gitHubHTTPExtraHeader(token string) string {
	cred := "x-access-token:" + strings.TrimSpace(token)
	b64 := base64.StdEncoding.EncodeToString([]byte(cred))
	return "http.https://github.com/.extraheader=AUTHORIZATION: basic " + b64
}