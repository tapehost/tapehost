package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"

	"tapeout/apps/tapehost-build/internal/job"
	"tapeout/apps/tapehost-build/internal/runnerenv"
)

func main() {
	specPath := os.Getenv("TAPEHOST_BUILD_SPEC")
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
	ctx := context.Background()
	res, err := runnerenv.Run(ctx, spec, func(level, msg string) {
		fmt.Printf("{\"level\":%q,\"message\":%q}\n", level, msg)
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "%v\n", err)
		os.Exit(1)
	}
	outPath := os.Getenv("TAPEHOST_BUILD_RESULT")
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
