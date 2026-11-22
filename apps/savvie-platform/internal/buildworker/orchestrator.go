package buildworker

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"tapeout/apps/savvie-platform/internal/config"
	"tapeout/apps/savvie-platform/internal/deployment"
	"tapeout/apps/savvie-platform/internal/store"
)

// Orchestrator runs build-runner subprocesses for queued deployments.
type Orchestrator struct {
	log         *slog.Logger
	cfg         config.Config
	deployments *store.DeploymentRepo
	uploads     *store.UploadRepo
	artifacts   *store.ArtifactRepo
}

func NewOrchestrator(log *slog.Logger, cfg config.Config, deployments *store.DeploymentRepo, uploads *store.UploadRepo, artifacts *store.ArtifactRepo) *Orchestrator {
	return &Orchestrator{log: log, cfg: cfg, deployments: deployments, uploads: uploads, artifacts: artifacts}
}

func (o *Orchestrator) Run(ctx context.Context) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			o.tick(ctx)
		}
	}
}

func (o *Orchestrator) tick(ctx context.Context) {
	d, err := o.deployments.ClaimNextQueuedBuild(ctx)
	if err != nil {
		if err == store.ErrNotFound {
			return
		}
		o.log.Error("claim build", "err", err)
		return
	}
	if err := o.runOne(ctx, d); err != nil {
		o.log.Error("build failed", "deployment", d.ID, "err", err)
	}
}

func (o *Orchestrator) runOne(ctx context.Context, d store.Deployment) error {
	if d.SourceUploadID == nil {
		phase := deployment.FailureBuild
		_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &phase)
		return fmt.Errorf("missing source upload")
	}
	upload, err := o.uploads.ByID(ctx, *d.SourceUploadID)
	if err != nil {
		return err
	}
	zipPath := filepath.Join(o.cfg.DataDir, upload.StorageRef)
	network := ""
	if d.NetworkProfile != nil {
		network = *d.NetworkProfile
	}
	workRoot := filepath.Join(o.cfg.DataDir, "build-workspaces")
	artifactRoot := filepath.Join(o.cfg.DataDir, "artifacts")
	if err := os.MkdirAll(workRoot, 0o750); err != nil {
		return err
	}
	if err := os.MkdirAll(artifactRoot, 0o750); err != nil {
		return err
	}

	spec := buildJobSpec{
		DeploymentID:    d.ID.String(),
		ProjectID:       d.ProjectID.String(),
		SourceZip:       zipPath,
		NetworkProfile:  network,
		WorkspaceRoot:   workRoot,
		ArtifactRoot:    artifactRoot,
		OutputDirectory: d.OutputDirectory,
	}
	if d.InstallCommand != nil {
		spec.InstallCommand = *d.InstallCommand
	}
	if d.BuildCommand != nil {
		spec.BuildCommand = *d.BuildCommand
	}
	if d.NodeVersion != nil {
		spec.NodeVersion = *d.NodeVersion
	}

	specDir := filepath.Join(workRoot, d.ID.String())
	_ = os.MkdirAll(specDir, 0o750)
	specPath := filepath.Join(specDir, "spec.json")
	specBytes, _ := json.Marshal(spec)
	if err := os.WriteFile(specPath, specBytes, 0o600); err != nil {
		return err
	}
	resultPath := specPath + ".result.json"

	_, _ = o.deployments.AddLog(ctx, d.ID, "info", "build worker started")

	runner := o.cfg.BuildRunnerBin
	if _, err := exec.LookPath(runner); err != nil {
		runner = "go"
	}

	var cmd *exec.Cmd
	if runner == "go" {
		cmd = exec.CommandContext(ctx, "go", "run", "./apps/savvie-build/cmd/build-runner", specPath)
		cmd.Dir = findRepoRoot()
	} else {
		cmd = exec.CommandContext(ctx, runner, specPath)
	}
	cmd.Env = append(os.Environ(),
		"SAVVIE_BUILD_SPEC="+specPath,
		"SAVVIE_BUILD_RESULT="+resultPath,
		"SAVVIE_BUILD_EXECUTOR="+o.cfg.BuildExecutor,
		"SAVVIE_ALLOW_NODE_BUILD="+allowNodeEnv(o.cfg.BuildExecutor),
	)

	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return err
	}
	sc := bufio.NewScanner(stdout)
	for sc.Scan() {
		line := sc.Text()
		var entry struct {
			Level   string `json:"level"`
			Message string `json:"message"`
		}
		if json.Unmarshal([]byte(line), &entry) == nil && entry.Message != "" {
			_, _ = o.deployments.AddLog(ctx, d.ID, entry.Level, entry.Message)
		}
	}
	waitErr := cmd.Wait()
	if waitErr != nil {
		fail := deployment.FailureBuild
		msg := strings.TrimSpace(stderr.String())
		if msg == "" {
			msg = waitErr.Error()
		}
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", msg)
		_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &fail)
		return fmt.Errorf("%s", msg)
	}

	data, err := os.ReadFile(resultPath)
	if err != nil {
		fail := deployment.FailureBuild
		_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &fail)
		return err
	}
	var raw struct {
		Manifest  json.RawMessage `json:"manifest"`
		BundleRef string          `json:"bundleRef"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		fail := deployment.FailureBuild
		_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &fail)
		return err
	}
	var manifestSummary struct {
		Framework      string `json:"frameworkDetected"`
		TotalSize      int64  `json:"totalSize"`
		FileCount      int    `json:"fileCount"`
		ArtifactSHA256 string `json:"artifactSha256"`
	}
	if err := json.Unmarshal(raw.Manifest, &manifestSummary); err != nil {
		fail := deployment.FailureValidate
		_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &fail)
		return err
	}
	_, err = o.artifacts.Create(ctx, d.ProjectID, d.ID, raw.BundleRef, raw.Manifest, manifestSummary.TotalSize, manifestSummary.FileCount, manifestSummary.ArtifactSHA256)
	if err != nil {
		fail := deployment.FailureValidate
		_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &fail)
		return err
	}
	if err := o.deployments.SetBuildSuccess(ctx, d.ID, manifestSummary.Framework, raw.BundleRef); err != nil {
		return err
	}
	_, _ = o.deployments.AddLog(ctx, d.ID, "info", fmt.Sprintf("artifact ready: %d files, %d bytes", manifestSummary.FileCount, manifestSummary.TotalSize))
	return nil
}

func allowNodeEnv(executor string) string {
	if executor == "local" {
		return "1"
	}
	return "0"
}

func findRepoRoot() string {
	wd, err := os.Getwd()
	if err != nil {
		return "."
	}
	dir := wd
	for i := 0; i < 6; i++ {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return wd
}

// TickOnce exposes one scheduler iteration for tests.
func (o *Orchestrator) TickOnce(ctx context.Context) { o.tick(ctx) }

// JSON shapes for build-runner (kept here to avoid importing savvie-build/internal).
type buildJobSpec struct {
	DeploymentID    string `json:"deploymentId"`
	ProjectID       string `json:"projectId"`
	SourceZip       string `json:"sourceZipPath"`
	NetworkProfile  string `json:"networkProfile"`
	InstallCommand  string `json:"installCommand,omitempty"`
	BuildCommand    string `json:"buildCommand,omitempty"`
	OutputDirectory string `json:"outputDirectory,omitempty"`
	NodeVersion     string `json:"nodeVersion,omitempty"`
	WorkspaceRoot   string `json:"workspaceRoot"`
	ArtifactRoot    string `json:"artifactRoot"`
}

type buildJobResult struct {
	Manifest struct {
		Framework      string `json:"frameworkDetected"`
		TotalSize      int64  `json:"totalSize"`
		FileCount      int    `json:"fileCount"`
		ArtifactSHA256 string `json:"artifactSha256"`
	} `json:"manifest"`
	BundleRef   string `json:"bundleRef"`
	ManifestRef string `json:"manifestRef"`
}