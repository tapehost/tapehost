package service

import (
	"context"
	"testing"
)

func TestContainerValidation(t *testing.T) {
	s := &SiteManifestService{}
	_, err := s.ByContainer(context.Background(), "not-an-address")
	if err == nil {
		t.Fatal("expected error")
	}
}

func TestFallbackFromArtifactFilesPrefersIndex(t *testing.T) {
	t.Parallel()
	files := []manifestFileEntry{
		{Path: "404.html"},
		{Path: "assets/index.js"},
		{Path: "index.html"},
	}
	if got := fallbackFromArtifactFiles(files); got != "index.html" {
		t.Fatalf("fallback = %q, want index.html", got)
	}
}

func TestFallbackFromArtifactFilesWithoutIndex(t *testing.T) {
	t.Parallel()
	files := []manifestFileEntry{{Path: "404.html"}, {Path: "about.html"}}
	if got := fallbackFromArtifactFiles(files); got != "404.html" {
		t.Fatalf("fallback = %q, want 404.html", got)
	}
}