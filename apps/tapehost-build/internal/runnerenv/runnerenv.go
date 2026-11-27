package runnerenv

import (
	"context"
	"os"
	"time"

	"tapeout/apps/tapehost-build/internal/build"
	"tapeout/apps/tapehost-build/internal/job"
	"tapeout/apps/tapehost-build/internal/storage"
)

// ExecutorFromEnv picks local vs docker execution (same env as build-runner).
func ExecutorFromEnv() build.Executor {
	switch os.Getenv("TAPEHOST_BUILD_EXECUTOR") {
	case "local":
		return &build.LocalExecutor{AllowNode: os.Getenv("TAPEHOST_ALLOW_NODE_BUILD") == "1"}
	default:
		return &build.DockerExecutor{Opts: build.Options{
			DockerImage: envOr("TAPEHOST_BUILD_DOCKER_IMAGE", "node:20-bookworm-slim"),
			MemoryMB:    2048,
			CPUs:        1.0,
			PidsLimit:   256,
			Timeout:     15 * time.Minute,
		}}
	}
}

// Run executes one build from spec using env-configured executor and filesystem blob store.
func Run(ctx context.Context, spec job.Spec, log func(level, msg string)) (job.Result, error) {
	store, err := storage.NewFSStore(spec.ArtifactRoot)
	if err != nil {
		return job.Result{}, err
	}
	runner := &job.Runner{
		Executor: ExecutorFromEnv(),
		Store:    store,
		Log:      log,
	}
	if log == nil {
		runner.Log = func(level, msg string) {
			_ = level
			_ = msg
		}
	}
	return runner.Run(ctx, spec)
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}