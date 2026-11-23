package publish

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCollectArtifactsHappyPath(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("<html></html>"), 0o644); err != nil {
		t.Fatal(err)
	}
	sub := filepath.Join(root, "assets")
	if err := os.Mkdir(sub, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(sub, "a.css"), []byte("body{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	arts, err := CollectArtifacts(root, TestnetHarnessMaxFileBytes)
	if err != nil {
		t.Fatal(err)
	}
	if len(arts) != 2 {
		t.Fatalf("want 2 artifacts, got %d", len(arts))
	}
	if arts[0].SHA256Hex == "" {
		t.Fatal("expected sha256")
	}
}

func TestCollectArtifactsRejectsSymlink(t *testing.T) {
	root := t.TempDir()
	target := filepath.Join(root, "real.txt")
	if err := os.WriteFile(target, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(root, "link.txt")
	if err := os.Symlink(target, link); err != nil {
		t.Skip("symlinks unavailable")
	}
	_, err := CollectArtifacts(root, 0)
	if err == nil {
		t.Fatal("expected symlink error")
	}
}

func TestCollectArtifactsRejectsOversizeTestnet(t *testing.T) {
	root := t.TempDir()
	big := make([]byte, TestnetHarnessMaxFileBytes+1)
	if err := os.WriteFile(filepath.Join(root, "big.bin"), big, 0o644); err != nil {
		t.Fatal(err)
	}
	_, err := CollectArtifacts(root, TestnetHarnessMaxFileBytes)
	if err == nil {
		t.Fatal("expected size error")
	}
}

func TestSHA256Of(t *testing.T) {
	got := SHA256Of([]byte("hello"))
	if len(got) != 64 {
		t.Fatalf("sha length %d", len(got))
	}
}