package detect

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDetectStatic(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("<html></html>"), 0o644); err != nil {
		t.Fatal(err)
	}
	res, err := Detect(root)
	if err != nil {
		t.Fatal(err)
	}
	if res.Framework != "static" || res.OutputDir != "." {
		t.Fatalf("got %#v", res)
	}
}

func TestDetectVite(t *testing.T) {
	root := t.TempDir()
	pkg := `{"scripts":{"build":"vite build"},"devDependencies":{"vite":"^5.0.0"}}`
	if err := os.WriteFile(filepath.Join(root, "package.json"), []byte(pkg), 0o644); err != nil {
		t.Fatal(err)
	}
	res, err := Detect(root)
	if err != nil {
		t.Fatal(err)
	}
	if res.Framework != "vite" {
		t.Fatalf("framework %s", res.Framework)
	}
}

func TestMergeUserOverride(t *testing.T) {
	base := Result{Framework: "vite", BuildCommand: "npm run build", OutputDir: "dist"}
	got := MergeUser(base, "", "pnpm build", "build", "22")
	if got.BuildCommand != "pnpm build" || got.OutputDir != "build" || got.NodeVersion != "22" {
		t.Fatalf("%#v", got)
	}
}