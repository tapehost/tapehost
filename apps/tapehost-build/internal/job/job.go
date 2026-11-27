package job

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"tapeout/apps/tapehost-build/archive"
	"tapeout/apps/tapehost-build/internal/build"
	"tapeout/apps/tapehost-build/internal/detect"
	"tapeout/apps/tapehost-build/internal/manifest"
	"tapeout/apps/tapehost-build/internal/storage"
	"tapeout/apps/tapehost-build/internal/validate"
)

// Spec is passed from the control plane to build-runner.
type Spec struct {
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

// Result is returned after a successful build+validate.
type Result struct {
	Manifest     manifest.BuildManifest `json:"manifest"`
	BundleRef    string                 `json:"bundleRef"`
	ManifestRef  string                 `json:"manifestRef"`
}

// Runner executes the pipeline.
type Runner struct {
	Executor build.Executor
	Store    storage.BlobStore
	Log      func(level, msg string)
}

// Run performs extract → detect → build → validate → store.
func (r *Runner) Run(ctx context.Context, spec Spec) (Result, error) {
	work := filepath.Join(spec.WorkspaceRoot, spec.DeploymentID)
	src := filepath.Join(work, "src")
	out := filepath.Join(work, "out")
	bundle := filepath.Join(work, "bundle")
	for _, p := range []string{out, bundle} {
		_ = os.RemoveAll(p)
	}
	if spec.SourceDir != "" {
		src = spec.SourceDir
		if spec.RootDirectory != "" {
			src = filepath.Join(src, filepath.FromSlash(spec.RootDirectory))
		}
	} else if spec.SourceZip == "" {
		return Result{}, fmt.Errorf("source: missing sourceDirPath (GitHub) or sourceZipPath (upload); rebuild bin/build-runner if using GitHub")
	} else {
		if err := archive.InspectZip(spec.SourceZip); err != nil {
			return Result{}, fmt.Errorf("zip inspect: %w", err)
		}
		_ = os.RemoveAll(src)
		if err := os.MkdirAll(src, 0o755); err != nil {
			return Result{}, err
		}
		if err := archive.ExtractZip(spec.SourceZip, src); err != nil {
			return Result{}, fmt.Errorf("extract: %w", err)
		}
	}
	detected, err := detect.DetectWithFallback(src, spec.BuildCommand, spec.OutputDirectory)
	if err != nil {
		return Result{}, fmt.Errorf("detect: %w", err)
	}
	cfg := detect.MergeUser(detected, spec.InstallCommand, spec.BuildCommand, spec.OutputDirectory, spec.NodeVersion)
	if cfg.BuildCommand == "" && cfg.Framework != "static" {
		return Result{}, fmt.Errorf("no build command")
	}
	r.log("info", fmt.Sprintf("framework=%s output=%s", cfg.Framework, cfg.OutputDir))
	if err := r.Executor.Run(ctx, src, cfg.InstallCommand, cfg.BuildCommand, func(l build.LogLine) {
		r.log(l.Level, l.Message)
	}); err != nil {
		return Result{}, fmt.Errorf("build: %w", err)
	}
	outputPath := filepath.Join(src, filepath.FromSlash(cfg.OutputDir))
	files, total, err := validate.WalkOutput(outputPath, spec.NetworkProfile)
	if err != nil {
		return Result{}, fmt.Errorf("validate: %w", err)
	}
	if err := validate.CopyArtifacts(files, outputPath, bundle); err != nil {
		return Result{}, err
	}
	m := manifest.New(spec.DeploymentID, spec.ProjectID, spec.SourceZip, cfg.Framework,
		cfg.InstallCommand, cfg.BuildCommand, cfg.OutputDir, files, total)
	if err := m.Validate(); err != nil {
		return Result{}, err
	}
	jsonBytes, err := m.CanonicalJSON()
	if err != nil {
		return Result{}, err
	}
	bundleRef, err := r.Store.SaveBundle(spec.DeploymentID, bundle)
	if err != nil {
		return Result{}, err
	}
	manifestRef, err := r.Store.SaveManifest(spec.DeploymentID, jsonBytes)
	if err != nil {
		return Result{}, err
	}
	return Result{Manifest: m, BundleRef: bundleRef, ManifestRef: manifestRef}, nil
}

func (r *Runner) log(level, msg string) {
	if r.Log != nil {
		r.Log(level, msg)
	}
}