package orchestrate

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
	"sync"
	"time"

	"tapeout/apps/tapehost-build/internal/deploylog"
)

type GithubPlan struct {
	Owner            string `json:"owner"`
	Repository       string `json:"repository"`
	Branch           string `json:"branch"`
	BuildPath        string `json:"buildPath"`
	EnableSubmodules bool   `json:"enableSubmodules"`
}

// ZipPlan points at a staged CLI/Studio zip served by the control plane.
type ZipPlan struct {
	SourcePath string `json:"sourcePath"`
}

type Callback struct {
	BaseURL string `json:"baseUrl"`
	Token   string `json:"token"`
}

type JobRequest struct {
	QueueID          string         `json:"queueId"`
	DeploymentID     string         `json:"deploymentId"`
	Job              map[string]any `json:"job"`
	Spec             map[string]any `json:"spec"`
	Github           *GithubPlan    `json:"github"`
	Zip              *ZipPlan       `json:"zip"`
	OperatorPublish  map[string]any `json:"operatorPublish"`
	ExistingPublish  map[string]any `json:"existingPublish"`
	Callback         Callback       `json:"callback"`
}

var (
	queue   = make(chan JobRequest, 32)
	started sync.Once
)

func StartWorker(buildBase, buildToken string) {
	started.Do(func() {
		go func() {
			for job := range queue {
				run(buildBase, buildToken, job)
			}
		}()
	})
}

func Enqueue(job JobRequest) error {
	select {
	case queue <- job:
		return nil
	default:
		return fmt.Errorf("in-process job queue full")
	}
}

func deployUnitID(job map[string]any) string {
	if id, _ := job["projectId"].(string); strings.TrimSpace(id) != "" {
		return id
	}
	id, _ := job["applicationId"].(string)
	return id
}

func run(buildBase, buildToken string, job JobRequest) {
	appID := deployUnitID(job.Job)
	jl := &deploylog.JobLogger{
		DeploymentID: job.DeploymentID,
		Post: func(line string) {
			postLogs(job.Callback, job.DeploymentID, line)
		},
	}
	jl.Progress(
		deploylog.StageDispatch,
		"Picked up your deployment from the queue and starting the update now.",
	)
	stage, err := execute(buildBase, buildToken, job, jl)
	if err != nil {
		jl.Fail(
			stage,
			"Something went wrong during your deployment — see the technical details below.",
			err,
			"",
		)
		log.Printf("job %s: failed: %s", job.DeploymentID, err.Error())
		_, _, _ = apiPost(job.Callback.BaseURL+"/internal/deployment-worker/fail", job.Callback.Token, map[string]string{
			"queueId":       job.QueueID,
			"deploymentId":  job.DeploymentID,
			"applicationId": appID,
			"message":       err.Error(),
		})
		return
	}
}

func execute(buildBase, buildToken string, job JobRequest, jl *deploylog.JobLogger) (deploylog.Stage, error) {
	appID := deployUnitID(job.Job)
	stage := deploylog.StageDispatch
	bindOnly := false
	if job.OperatorPublish != nil {
		if v, ok := job.OperatorPublish["tapeBindOnly"].(bool); ok && v {
			bindOnly = true
		}
	}

	if job.ExistingPublish != nil {
		if container, _ := job.ExistingPublish["container"].(string); container != "" && !bindOnly {
			jl.Progress(
				deploylog.StagePublish,
				"Your site is already on the Tape network — wrapping up without publishing again.",
			)
			_, _, err := apiPost(job.Callback.BaseURL+"/internal/deployment-worker/complete", job.Callback.Token, map[string]any{
				"queueId":       job.QueueID,
				"deploymentId":  job.DeploymentID,
				"applicationId": appID,
				"publish":       SlimPublishForCallback(job.ExistingPublish),
			})
			if err != nil {
				return deploylog.StagePublish, fmt.Errorf("control plane complete callback: %w", err)
			}
			jl.Progress(deploylog.StageComplete, "Your deployment finished successfully.")
			return deploylog.StageComplete, nil
		}
	}

	if bindOnly {
		stage = deploylog.StagePublish
		pubSpec := map[string]any{"artifactDir": ".", "deploymentId": job.DeploymentID, "tapeBindOnly": true}
		mergePublish(pubSpec, job.OperatorPublish)
		var pubRes map[string]any
		err := deploylog.RunWithHeartbeats(
			jl,
			deploylog.StagePublish,
			"Linking your Tape name to the live site — this can take a minute.",
			func(d time.Duration) string {
				return fmt.Sprintf(
					"Still linking your Tape name… (%s elapsed).",
					deploylog.ElapsedUser(d),
				)
			},
			0,
			func() error {
				var err error
				pubRes, err = buildHTTP(buildBase+"/v1/publish-site", buildToken, pubSpec)
				return err
			},
		)
		if err != nil {
			return deploylog.StagePublish, err
		}
		_, _, err = apiPost(job.Callback.BaseURL+"/internal/deployment-worker/complete", job.Callback.Token, map[string]any{
			"queueId":       job.QueueID,
			"deploymentId":  job.DeploymentID,
			"applicationId": appID,
			"publish":       SlimPublishForCallback(pubRes),
		})
		if err != nil {
			return deploylog.StagePublish, fmt.Errorf("control plane complete callback: %w", err)
		}
		jl.Progress(deploylog.StageComplete, "Your deployment finished successfully.")
		return deploylog.StageComplete, nil
	}

	workRoot := envOr("TAPEHOST_BUILD_WORKSPACE_ROOT", "/var/lib/tapehost-build/workspaces")
	artifactRoot := envOr("TAPEHOST_BUILD_ARTIFACT_ROOT", "/var/lib/tapehost-build/artifacts")
	if job.Spec == nil {
		job.Spec = map[string]any{}
	}
	stage = deploylog.StageClone
	if job.Zip != nil && job.Zip.SourcePath != "" {
		zipPath := filepath.Join(workRoot, job.DeploymentID, "source.zip")
		jl.Progress(deploylog.StageClone, "Downloading the project files you uploaded.")
		if err := FetchSourceZip(job.Callback.BaseURL+job.Zip.SourcePath, job.Callback.Token, zipPath); err != nil {
			return deploylog.StageClone, err
		}
		job.Spec["sourceZipPath"] = zipPath
	} else {
		if job.Github == nil || job.Github.Owner == "" || job.Github.Repository == "" {
			return stage, fmt.Errorf("missing github clone plan or zip source")
		}
		srcRoot := filepath.Join(workRoot, job.DeploymentID, "src")
		_ = os.RemoveAll(srcRoot)
		jl.Progress(
			deploylog.StageClone,
			fmt.Sprintf(
				"Downloading your site code from GitHub (%s/%s, branch %s).",
				job.Github.Owner,
				job.Github.Repository,
				job.Github.Branch,
			),
		)
		if err := CloneGithub(srcRoot, job.Github.Owner, job.Github.Repository, job.Github.Branch, job.Github.EnableSubmodules); err != nil {
			return deploylog.StageClone, err
		}
		srcDir := srcRoot
		if p := strings.TrimPrefix(strings.TrimSpace(job.Github.BuildPath), "/"); p != "" {
			srcDir = filepath.Join(srcRoot, filepath.FromSlash(p))
		}
		job.Spec["sourceDirPath"] = srcDir
	}
	job.Spec["deploymentId"] = job.DeploymentID
	job.Spec["workspaceRoot"] = workRoot
	job.Spec["artifactRoot"] = artifactRoot

	stage = deploylog.StageBuild
	var buildRes map[string]any
	err := deploylog.RunWithHeartbeats(
		jl,
		deploylog.StageBuild,
		"Building your site (installing packages and compiling) — usually under a minute.",
		func(d time.Duration) string {
			return fmt.Sprintf(
				"Still building your site… (%s elapsed). Compiler output continues below.",
				deploylog.ElapsedUser(d),
			)
		},
		0,
		func() error {
			var err error
			buildRes, err = buildHTTP(buildBase+"/v1/build", buildToken, job.Spec)
			return err
		},
	)
	if err != nil {
		return deploylog.StageBuild, err
	}
	bundleRef, _ := buildRes["bundleRef"].(string)
	if bundleRef == "" {
		return deploylog.StageBuild, fmt.Errorf("build missing bundleRef")
	}
	pubSpec := map[string]any{"artifactDir": bundleRef, "deploymentId": job.DeploymentID}
	mergePublish(pubSpec, job.OperatorPublish)
	stage = deploylog.StagePublish
	var pubRes map[string]any
	err = deploylog.RunWithHeartbeats(
		jl,
		deploylog.StagePublish,
		"Publishing your site to the Tape network (on-chain steps and file upload).",
		func(d time.Duration) string {
			return fmt.Sprintf(
				"Still publishing your site… (%s elapsed). Sign, fee checks, and upload may each take a moment.",
				deploylog.ElapsedUser(d),
			)
		},
		0,
		func() error {
			var err error
			pubRes, err = buildHTTP(buildBase+"/v1/publish-site", buildToken, pubSpec)
			return err
		},
	)
	if err != nil {
		return deploylog.StagePublish, err
	}
	jl.Progress(deploylog.StageComplete, "Saving results and marking your deployment as finished.")
	_, _, err = apiPost(job.Callback.BaseURL+"/internal/deployment-worker/complete", job.Callback.Token, map[string]any{
		"queueId":       job.QueueID,
		"deploymentId":  job.DeploymentID,
		"applicationId": appID,
		"publish":       SlimPublishForCallback(pubRes),
	})
	if err != nil {
		return deploylog.StageComplete, fmt.Errorf("control plane complete callback: %w", err)
	}
	jl.Progress(deploylog.StageComplete, "Your deployment finished successfully.")
	return deploylog.StageComplete, nil
}

// AttachPublishRepoRoot sets repoRoot on the publish HTTP body when TAPEHOST_REPO_ROOT is set.
func AttachPublishRepoRoot(pubSpec map[string]any) {
	if pubSpec == nil {
		return
	}
	if s, _ := pubSpec["repoRoot"].(string); strings.TrimSpace(s) != "" {
		return
	}
	if root := strings.TrimSpace(os.Getenv("TAPEHOST_REPO_ROOT")); root != "" {
		pubSpec["repoRoot"] = root
	}
}

func mergePublish(pubSpec, operatorPublish map[string]any) {
	AttachPublishRepoRoot(pubSpec)
	if operatorPublish == nil {
		return
	}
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

func toPublishSpecKey(jsonKey string) string {
	return jsonKey
}

func CloneGithub(dest, owner, repo, branch string, submodules bool) error {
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

// FetchSourceZip downloads a staged CLI/Studio zip from the control plane into dest.
func FetchSourceZip(urlStr, token, dest string) error {
	if err := os.MkdirAll(filepath.Dir(dest), 0o750); err != nil {
		return err
	}
	req, err := http.NewRequest(http.MethodGet, urlStr, nil)
	if err != nil {
		return err
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := (&http.Client{Timeout: 10 * time.Minute}).Do(req)
	if err != nil {
		return fmt.Errorf("download source: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		raw, _ := io.ReadAll(io.LimitReader(res.Body, 4<<10))
		return fmt.Errorf("download source: %s %s", res.Status, strings.TrimSpace(string(raw)))
	}
	f, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer f.Close()
	if _, err := io.Copy(f, res.Body); err != nil {
		return fmt.Errorf("download source: %w", err)
	}
	return nil
}

func buildHTTP(urlStr, token string, body any) (map[string]any, error) {
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest(http.MethodPost, urlStr, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	client := &http.Client{Timeout: 45 * time.Minute}
	res, err := client.Do(req)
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

func postLogs(cb Callback, deploymentID, line string) {
	if strings.TrimSpace(cb.BaseURL) == "" {
		return
	}
	_, _, _ = apiPost(cb.BaseURL+"/internal/deployment-worker/logs", cb.Token, map[string]any{
		"deploymentId": deploymentID,
		"lines":        []string{line},
	})
}

func SlimPublishForCallback(pub map[string]any) map[string]any {
	if pub == nil {
		return map[string]any{}
	}
	keys := []string{
		"deploymentId", "profile", "chainId", "container", "tokenId", "processor",
		"siteRegistry", "factory", "opener", "publishedAt", "transactionHashes",
		"tapeUrlReady", "tapeBinding", "partialFailure",
	}
	out := make(map[string]any, len(keys))
	for _, k := range keys {
		if v, ok := pub[k]; ok {
			out[k] = v
		}
	}
	return out
}

func apiPost(urlStr, token string, body any) ([]byte, int, error) {
	var r io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		r = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(http.MethodPost, urlStr, r)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	client := &http.Client{Timeout: 3 * time.Minute}
	res, err := client.Do(req)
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
