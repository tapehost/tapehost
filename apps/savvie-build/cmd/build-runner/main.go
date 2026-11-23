package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"time"

	"tapeout/apps/savvie-build/internal/build"
	"tapeout/apps/savvie-build/internal/job"
	"tapeout/apps/savvie-build/internal/storage"
)

func main() {
	specPath := os.Getenv("SAVVIE_BUILD_SPEC")
	if specPath == "" && len(os.Args) > 1 {
		specPath = os.Args[1]
	}
	if specPath == "" {
		fmt.Fprintln(os.Stderr, "usage: build-runner <spec.json>")
		os.Exit(2)
	}
	data, err := os.ReadFile(specPath)
	if err != nil {
		exitErr(err)
	}
	var spec job.Spec
	if err := json.Unmarshal(data, &spec); err != nil {
		exitErr(err)
	}
	store, err := storage.NewFSStore(spec.ArtifactRoot)
	if err != nil {
		exitErr(err)
	}
	var exec build.Executor
	switch os.Getenv("SAVVIE_BUILD_EXECUTOR") {
	case "local":
		exec = &build.LocalExecutor{AllowNode: os.Getenv("SAVVIE_ALLOW_NODE_BUILD") == "1"}
	default:
		exec = &build.DockerExecutor{Opts: build.Options{
			DockerImage: envOr("SAVVIE_BUILD_DOCKER_IMAGE", "node:20-bookworm-slim"),
			MemoryMB:    2048,
			CPUs:        1.0,
			PidsLimit:   256,
			Timeout:     15 * time.Minute,
		}}
	}
	runner := &job.Runner{
		Executor: exec,
		Store:    store,
		Log: func(level, msg string) {
			fmt.Printf("{\"level\":%q,\"message\":%q}\n", level, msg)
		},
	}
	ctx := context.Background()
	res, err := runner.Run(ctx, spec)
	if err != nil {
		fmt.Fprintf(os.Stderr, "%v\n", err)
		os.Exit(1)
	}
	outPath := os.Getenv("SAVVIE_BUILD_RESULT")
	if outPath == "" {
		outPath = specPath + ".result.json"
	}
	b, _ := json.MarshalIndent(res, "", "  ")
	if err := os.WriteFile(outPath, b, 0o644); err != nil {
		exitErr(err)
	}
	fmt.Println("build ok", res.Manifest.ArtifactSHA256)
}

func exitErr(err error) {
	fmt.Fprintln(os.Stderr, err)
	os.Exit(1)
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}