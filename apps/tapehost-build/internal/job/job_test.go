package job_test

import (
	"archive/zip"
	"context"
	"os"
	"path/filepath"
	"testing"

	"tapeout/apps/tapehost-build/internal/build"
	"tapeout/apps/tapehost-build/internal/job"
	"tapeout/apps/tapehost-build/internal/storage"
)

func plainZip(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	zpath := filepath.Join(dir, "site.zip")
	f, err := os.Create(zpath)
	if err != nil {
		t.Fatal(err)
	}
	w := zip.NewWriter(f)
	wr, _ := w.Create("index.html")
	_, _ = wr.Write([]byte("<!DOCTYPE html><title>hi</title>"))
	_ = w.Close()
	_ = f.Close()
	return zpath
}

func TestPlainHTMLPipeline(t *testing.T) {
	z := plainZip(t)
	work := t.TempDir()
	art := filepath.Join(t.TempDir(), "artifacts")
	store, err := storage.NewFSStore(art)
	if err != nil {
		t.Fatal(err)
	}
	runner := &job.Runner{
		Executor: &build.LocalExecutor{AllowNode: false},
		Store:    store,
	}
	spec := job.Spec{
		DeploymentID:   "dep-1",
		ProjectID:      "proj-1",
		SourceZip:      z,
		WorkspaceRoot:  work,
		ArtifactRoot:   art,
		NetworkProfile: "operator-testnet-1952",
	}
	res, err := runner.Run(context.Background(), spec)
	if err != nil {
		t.Fatal(err)
	}
	if res.Manifest.FileCount != 1 || res.Manifest.Framework != "static" {
		t.Fatalf("%#v", res.Manifest)
	}
	if _, err := os.Stat(res.BundleRef); err != nil {
		t.Fatal(err)
	}
}