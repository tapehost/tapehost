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
	if res.BuildCommand != "pnpm run build" {
		t.Fatalf("build %q", res.BuildCommand)
	}
}

func TestDetectViteNpmLockUsesNpmRunBuild(t *testing.T) {
	root := t.TempDir()
	pkg := `{"scripts":{"build":"tsc -b && vite build"},"devDependencies":{"vite":"^8.0.0","typescript":"^7.0.0"}}`
	if err := os.WriteFile(filepath.Join(root, "package.json"), []byte(pkg), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "package-lock.json"), []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	res, err := Detect(root)
	if err != nil {
		t.Fatal(err)
	}
	if res.Framework != "vite" || res.InstallCommand != "npm ci" || res.BuildCommand != "npm run build" {
		t.Fatalf("%#v", res)
	}
}

func TestDetectWithFallbackMonorepoRoot(t *testing.T) {
	root := t.TempDir()
	pkg := `{"name":"mono","private":true,"scripts":{"website:build":"pnpm -r build"}}`
	if err := os.WriteFile(filepath.Join(root, "package.json"), []byte(pkg), 0o644); err != nil {
		t.Fatal(err)
	}
	_, err := Detect(root)
	if err == nil {
		t.Fatal("expected missing scripts.build")
	}
	res, err := DetectWithFallback(root, "pnpm --filter @active/website build", "apps/website/dist")
	if err != nil {
		t.Fatal(err)
	}
	if res.Framework != "configured" {
		t.Fatalf("framework %s", res.Framework)
	}
	merged := MergeUser(res, "", "pnpm --filter @active/website build", "apps/website/dist", "")
	if merged.BuildCommand == "" || merged.OutputDir != "apps/website/dist" {
		t.Fatalf("%#v", merged)
	}
}

func TestMergeUserOverride(t *testing.T) {
	base := Result{Framework: "vite", BuildCommand: "npm run build", OutputDir: "dist"}
	got := MergeUser(base, "", "pnpm build", "build", "22")
	if got.BuildCommand != "pnpm build" || got.OutputDir != "build" || got.NodeVersion != "22" {
		t.Fatalf("%#v", got)
	}
}