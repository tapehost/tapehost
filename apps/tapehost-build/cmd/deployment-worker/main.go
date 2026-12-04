// deployment-worker — claims static deploy jobs from tapehost-api, runs build+publish on tapehost-build.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"tapeout/apps/tapehost-build/internal/orchestrate"
)

func main() {
	api := strings.TrimRight(envOr("TAPEHOST_API_URL", "http://127.0.0.1:4000"), "/")
	buildBase := strings.TrimRight(envOr("TAPEHOST_BUILD_WORKER_URL", "http://127.0.0.1:8090"), "/")
	token := strings.TrimSpace(os.Getenv("DEPLOYMENT_WORKER_TOKEN"))
	buildToken := strings.TrimSpace(os.Getenv("TAPEHOST_BUILD_HTTP_TOKEN"))
	pollMs := time.Duration(envInt("TAPEHOST_DEPLOYMENT_WORKER_POLL_MS", 3000)) * time.Millisecond

	mux := http.NewServeMux()
	mux.HandleFunc("POST /poll", func(w http.ResponseWriter, _ *http.Request) {
		if tick(api, buildBase, token, buildToken) {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"ok":true}`))
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	go func() {
		addr := envOr("TAPEHOST_DEPLOYMENT_WORKER_HTTP_ADDR", ":8091")
		log.Printf("deployment-worker nudge listen %s", addr)
		if err := http.ListenAndServe(addr, mux); err != nil {
			log.Fatal(err)
		}
	}()

	log.Printf("deployment-worker api=%s build=%s", api, buildBase)
	for {
		if !tick(api, buildBase, token, buildToken) {
			time.Sleep(pollMs)
		}
	}
}

func tick(api, buildBase, token, buildToken string) bool {
	raw, status, err := apiPost(api+"/internal/deployment-worker/claim", token, nil)
	if err != nil {
		log.Printf("claim: %v", err)
		return false
	}
	if status == http.StatusNoContent {
		return false
	}
	var claimed struct {
		QueueID      string `json:"queueId"`
		DeploymentID string `json:"deploymentId"`
		Job          struct {
			ProjectID     string `json:"projectId"`
			ApplicationID string `json:"applicationId"`
		} `json:"job"`
		Plan struct {
			Spec            map[string]any `json:"spec"`
			Github          *githubPlan    `json:"github"`
			Zip             *struct {
				SourcePath string `json:"sourcePath"`
			} `json:"zip"`
			OperatorPublish map[string]any `json:"operatorPublish"`
		} `json:"plan"`
	}
	if err := json.Unmarshal(raw, &claimed); err != nil {
		log.Printf("claim decode: %v", err)
		return true
	}
	unitID := claimed.Job.ProjectID
	if unitID == "" {
		unitID = claimed.Job.ApplicationID
	}
	zipSource := ""
	if claimed.Plan.Zip != nil {
		zipSource = claimed.Plan.Zip.SourcePath
	}
	if err := runJob(api, buildBase, token, buildToken, claimed.QueueID, claimed.DeploymentID, unitID, claimed.Plan.Github, zipSource, claimed.Plan.Spec, claimed.Plan.OperatorPublish); err != nil {
		log.Printf("job %s: %v", claimed.DeploymentID, err)
		_, _, _ = apiPost(api+"/internal/deployment-worker/fail", token, map[string]string{
			"queueId":       claimed.QueueID,
			"deploymentId":  claimed.DeploymentID,
			"applicationId": unitID,
			"message":       err.Error(),
		})
	}
	return true
}

type githubPlan struct {
	Owner            string `json:"owner"`
	Repository       string `json:"repository"`
	Branch           string `json:"branch"`
	BuildPath        string `json:"buildPath"`
	EnableSubmodules bool   `json:"enableSubmodules"`
}

func runJob(api, buildBase, token, buildToken, queueID, deploymentID, applicationID string, gh *githubPlan, zipSource string, spec map[string]any, operatorPublish map[string]any) error {
	bindOnly := false
	if operatorPublish != nil {
		if v, ok := operatorPublish["tapeBindOnly"].(bool); ok && v {
			bindOnly = true
		}
	}
	if bindOnly {
		pubSpec := map[string]any{
			"artifactDir":  ".",
			"deploymentId": deploymentID,
			"tapeBindOnly": true,
		}
		if operatorPublish != nil {
			for k, v := range operatorPublish {
				if s, ok := v.(string); ok && s != "" {
					pubSpec[toPublishSpecKey(k)] = s
				}
			}
			if p, _ := operatorPublish["profile"].(string); p != "" {
				pubSpec["profile"] = p
			}
		}
		orchestrate.AttachPublishRepoRoot(pubSpec)
		pubRes, err := buildHTTP(buildBase+"/v1/publish-site", buildToken, pubSpec)
		if err != nil {
			return err
		}
		_, _, err = apiPost(api+"/internal/deployment-worker/complete", token, map[string]any{
			"queueId":       queueID,
			"deploymentId":  deploymentID,
			"applicationId": applicationID,
			"publish":       orchestrate.SlimPublishForCallback(pubRes),
		})
		return err
	}

	workRoot := envOr("TAPEHOST_BUILD_WORKSPACE_ROOT", "/var/lib/tapehost-build/workspaces")
	artifactRoot := envOr("TAPEHOST_BUILD_ARTIFACT_ROOT", "/var/lib/tapehost-build/artifacts")
	if zipSource != "" {
		zipPath := filepath.Join(workRoot, deploymentID, "source.zip")
		if err := orchestrate.FetchSourceZip(api+zipSource, token, zipPath); err != nil {
			return err
		}
		spec["sourceZipPath"] = zipPath
	} else {
		if gh == nil || gh.Owner == "" || gh.Repository == "" {
			return fmt.Errorf("missing github clone plan or zip source")
		}
		srcRoot := filepath.Join(workRoot, deploymentID, "src")
		_ = os.RemoveAll(srcRoot)
		if err := cloneGithub(srcRoot, gh.Owner, gh.Repository, gh.Branch, gh.EnableSubmodules); err != nil {
			return err
		}
		srcDir := srcRoot
		if p := strings.TrimPrefix(strings.TrimSpace(gh.BuildPath), "/"); p != "" {
			srcDir = filepath.Join(srcRoot, filepath.FromSlash(p))
		}
		spec["sourceDirPath"] = srcDir
	}
	spec["deploymentId"] = deploymentID
	spec["workspaceRoot"] = workRoot
	spec["artifactRoot"] = artifactRoot

	buildRes, err := buildHTTP(buildBase+"/v1/build", buildToken, spec)
	if err != nil {
		return err
	}
	bundleRef, _ := buildRes["bundleRef"].(string)
	if bundleRef == "" {
		return fmt.Errorf("build missing bundleRef")
	}
	pubSpec := map[string]any{
		"artifactDir":  bundleRef,
		"deploymentId": deploymentID,
	}
	if operatorPublish != nil {
		for k, v := range operatorPublish {
			if s, ok := v.(string); ok && s != "" {
				pubSpec[toPublishSpecKey(k)] = s
			}
		}
		if p, _ := operatorPublish["profile"].(string); p != "" {
			pubSpec["profile"] = p
		}
		if bindOnly, ok := operatorPublish["tapeBindOnly"].(bool); ok && bindOnly {
			pubSpec["tapeBindOnly"] = true
		}
	}
	orchestrate.AttachPublishRepoRoot(pubSpec)
	pubRes, err := buildHTTP(buildBase+"/v1/publish-site", buildToken, pubSpec)
	if err != nil {
		return err
	}
	_, _, err = apiPost(api+"/internal/deployment-worker/complete", token, map[string]any{
		"queueId":       queueID,
		"deploymentId":  deploymentID,
		"applicationId": applicationID,
		"publish":       orchestrate.SlimPublishForCallback(pubRes),
	})
	return err
}

func toPublishSpecKey(jsonKey string) string {
	switch jsonKey {
	case "operatorWalletId":
		return "operatorWalletId"
	case "operatorAddress":
		return "operatorAddress"
	case "applicationId":
		return "applicationId"
	case "queueId":
		return "queueId"
	case "tokenId":
		return "tokenId"
	case "idempotencyKey":
		return "idempotencyKey"
	case "siteRegistry":
		return "siteRegistry"
	default:
		return jsonKey
	}
}

func cloneGithub(dest, owner, repo, branch string, submodules bool) error {
	if err := os.MkdirAll(filepath.Dir(dest), 0o750); err != nil {
		return err
	}
	cloneURL := fmt.Sprintf("https://github.com/%s/%s.git", owner, repo)
	if t := strings.TrimSpace(os.Getenv("GITHUB_TOKEN")); t != "" {
		cloneURL = fmt.Sprintf("https://x-access-token:%s@github.com/%s/%s.git", url.PathEscape(t), owner, repo)
	}
	args := []string{"clone", "--depth", "1", "--branch", branch, cloneURL, dest}
	cmd := exec.Command("git", args...)
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
	out, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("git clone: %w (%s)", err, strings.TrimSpace(string(out)))
	}
	if submodules {
		cmd = exec.Command("git", "-C", dest, "submodule", "update", "--init", "--recursive", "--depth", "1")
		out, err = cmd.CombinedOutput()
		if err != nil {
			return fmt.Errorf("git submodule: %w (%s)", err, strings.TrimSpace(string(out)))
		}
	}
	return nil
}

func buildHTTP(url, token string, body any) (map[string]any, error) {
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest(http.MethodPost, url, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	if res.StatusCode >= 300 {
		msg := string(raw)
		if e, ok := out["error"].(string); ok {
			msg = e
		}
		return nil, fmt.Errorf("%s %s", res.Status, msg)
	}
	return out, nil
}

func apiPost(url, token string, body any) ([]byte, int, error) {
	var r io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		r = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(http.MethodPost, url, r)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		msg := strings.TrimSpace(string(raw))
		if msg == "" {
			msg = res.Status
		}
		return raw, res.StatusCode, fmt.Errorf("%s: %s", res.Status, msg)
	}
	return raw, res.StatusCode, nil
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func envInt(k string, def int) int {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		var n int
		if _, err := fmt.Sscanf(v, "%d", &n); err == nil {
			return n
		}
	}
	return def
}