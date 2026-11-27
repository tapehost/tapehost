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

	gh "tapeout/apps/tapehost-platform/internal/github"
	"tapeout/apps/tapehost-platform/internal/buildenv"
	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/ops"
	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/service"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

// Orchestrator runs build-runner subprocesses for queued deployments.
type Orchestrator struct {
	log         *slog.Logger
	cfg         config.Config
	deployments *store.DeploymentRepo
	uploads     *store.UploadRepo
	artifacts   *store.ArtifactRepo
	projects    *store.ProjectRepo
	github      *service.GitHubService
}

func NewOrchestrator(
	log *slog.Logger,
	cfg config.Config,
	deployments *store.DeploymentRepo,
	uploads *store.UploadRepo,
	artifacts *store.ArtifactRepo,
	projects *store.ProjectRepo,
	github *service.GitHubService,
) *Orchestrator {
	return &Orchestrator{
		log: log, cfg: cfg, deployments: deployments, uploads: uploads,
		artifacts: artifacts, projects: projects, github: github,
	}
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
	defer o.cleanupWorkspace(d.ID)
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

	switch d.SourceKind {
	case "github":
		if d.SourceCommitSHA == nil || *d.SourceCommitSHA == "" {
			return o.failBuild(ctx, d, "missing commit sha")
		}
		if o.github == nil || !o.github.Enabled() {
			return o.failBuild(ctx, d, "github integration disabled")
		}
		p, err := o.projects.ByID(ctx, d.ProjectID)
		if err != nil {
			return err
		}
		spec = mergeProjectGitHubBuildSpec(spec, p, d)
		if p.GitHubRepoOwner == nil || p.GitHubRepoName == nil {
			return o.failBuild(ctx, d, "project github repo not configured")
		}
		tok, err := o.github.InstallationTokenForProject(ctx, p)
		if err != nil {
			return o.failBuild(ctx, d, gh.RedactSecrets(err.Error()))
		}
		cloneDir := filepath.Join(workRoot, d.ID.String(), "github-src")
		_, _ = o.deployments.AddLog(ctx, d.ID, "info", "cloning repository at pinned commit")
		if err := gh.ClonePinned(ctx, *p.GitHubRepoOwner, *p.GitHubRepoName, *d.SourceCommitSHA, cloneDir, tok.Token); err != nil {
			return o.failBuild(ctx, d, gh.RedactSecrets(err.Error()))
		}
		spec.SourceDir = cloneDir
		spec.RootDirectory = p.GitHubRootDirectory
	case "upload", "":
		if d.SourceUploadID == nil {
			return o.failBuild(ctx, d, "missing source upload")
		}
		upload, err := o.uploads.ByID(ctx, *d.SourceUploadID)
		if err != nil {
			return err
		}
		if upload.ProjectID != d.ProjectID {
			return o.failBuild(ctx, d, "upload does not belong to project")
		}
		spec.SourceZip = filepath.Join(o.cfg.DataDir, upload.StorageRef)
	default:
		return o.failBuild(ctx, d, "unknown source kind")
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
	if _, err := os.Stat(runner); err != nil && runner != "go" {
		if _, err := exec.LookPath(runner); err != nil {
			runner = "go"
		}
	}

	var cmd *exec.Cmd
	if runner == "go" {
		cmd = exec.CommandContext(ctx, "go", "run", "./apps/tapehost-build/cmd/build-runner", specPath)
		cmd.Dir = findRepoRoot()
	} else {
		cmd = exec.CommandContext(ctx, runner, specPath)
	}
	cmd.Env = buildenv.IsolatedBuildEnv(o.cfg.BuildExecutor, specPath, resultPath, allowNodeEnv(o.cfg.BuildExecutor))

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
			_, _ = o.deployments.AddLog(ctx, d.ID, entry.Level, gh.RedactSecrets(entry.Message))
		}
	}
	waitErr := cmd.Wait()
	if waitErr != nil {
		fail := deployment.FailureBuild
		msg := strings.TrimSpace(stderr.String())
		if msg == "" {
			msg = waitErr.Error()
		}
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", gh.RedactSecrets(msg))
		_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &fail)
		ops.Default.BuildFailures.Add(1)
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

func (o *Orchestrator) failBuild(ctx context.Context, d store.Deployment, msg string) error {
	fail := deployment.FailureBuild
	_, _ = o.deployments.AddLog(ctx, d.ID, "error", gh.RedactSecrets(msg))
	_ = o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &fail)
	ops.Default.BuildFailures.Add(1)
	return fmt.Errorf("%s", msg)
}

func (o *Orchestrator) cleanupWorkspace(deploymentID uuid.UUID) {
	root := filepath.Join(o.cfg.DataDir, "build-workspaces", deploymentID.String())
	_ = os.RemoveAll(root)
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

func mergeProjectGitHubBuildSpec(spec buildJobSpec, p store.Project, d store.Deployment) buildJobSpec {
	if spec.InstallCommand == "" && p.GitHubInstallCommand != nil && *p.GitHubInstallCommand != "" {
		spec.InstallCommand = *p.GitHubInstallCommand
	}
	if spec.BuildCommand == "" && p.GitHubBuildCommand != nil && *p.GitHubBuildCommand != "" {
		spec.BuildCommand = *p.GitHubBuildCommand
	}
	if spec.OutputDirectory == "" && p.GitHubOutputDirectory != "" {
		spec.OutputDirectory = p.GitHubOutputDirectory
	}
	if spec.NodeVersion == "" && p.GitHubNodeVersion != nil && *p.GitHubNodeVersion != "" {
		spec.NodeVersion = *p.GitHubNodeVersion
	}
	if spec.RootDirectory == "" && p.GitHubRootDirectory != "" {
		spec.RootDirectory = p.GitHubRootDirectory
	}
	if spec.OutputDirectory == "" && d.OutputDirectory != "" {
		spec.OutputDirectory = d.OutputDirectory
	}
	return spec
}

// JSON shapes for build-runner (kept here to avoid importing tapehost-build/internal).
type buildJobSpec struct {
	DeploymentID    string `json:"deploymentId"`
	ProjectID       string `json:"projectId"`
	SourceZip       string `json:"sourceZipPath"`
	SourceDir       string `json:"sourceDirPath,omitempty"`
	RootDirectory   string `json:"rootDirectory,omitempty"`
	NetworkProfile  string `json:"networkProfile"`
	InstallCommand  string `json:"installCommand,omitempty"`
	BuildCommand    string `json:"buildCommand,omitempty"`
	OutputDirectory string `json:"outputDirectory,omitempty"`
	NodeVersion     string `json:"nodeVersion,omitempty"`
	WorkspaceRoot   string `json:"workspaceRoot"`
	ArtifactRoot    string `json:"artifactRoot"`
}