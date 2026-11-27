package artifactstore

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestVerifyBundleOK(t *testing.T) {
	dir := t.TempDir()
	bundle := filepath.Join(dir, "bundle")
	_ = os.MkdirAll(bundle, 0o755)
	_ = os.WriteFile(filepath.Join(bundle, "index.html"), []byte("hi\n"), 0o644)
	sha := "98ea6e4f216f2fb4b69fff9b3a44842c38686ca685f3f55dc48c5d3fb1107be4"
	files := []struct {
		Path   string `json:"path"`
		SHA256 string `json:"sha256"`
		Size   int64  `json:"size"`
	}{{Path: "index.html", SHA256: sha, Size: 3}}
	agg := hashManifestFiles(files)
	doc := map[string]any{"files": files, "artifactSha256": agg}
	raw, _ := json.Marshal(doc)
	st, _ := New(dir)
	if err := st.VerifyBundle(bundle, raw, agg); err != nil {
		t.Fatal(err)
	}
}

func TestVerifyBundleMissing(t *testing.T) {
	st, _ := New(t.TempDir())
	err := st.VerifyBundle("/no/such/bundle", []byte(`{}`), "abc")
	if err == nil {
		t.Fatal("expected error")
	}
}

func TestVerifyBundleTamper(t *testing.T) {
	dir := t.TempDir()
	bundle := filepath.Join(dir, "bundle")
	_ = os.MkdirAll(bundle, 0o755)
	_ = os.WriteFile(filepath.Join(bundle, "index.html"), []byte("bad"), 0o644)
	files := []struct {
		Path   string `json:"path"`
		SHA256 string `json:"sha256"`
		Size   int64  `json:"size"`
	}{{Path: "index.html", SHA256: "98ea6e4f216f2fb4b69fff9b3a44842c38686ca685f3f55dc48c5d3fb1107be4", Size: 3}}
	agg := hashManifestFiles(files)
	raw, _ := json.Marshal(map[string]any{"files": files, "artifactSha256": agg})
	st, _ := New(dir)
	if err := st.VerifyBundle(bundle, raw, agg); err == nil {
		t.Fatal("expected tamper error")
	}
}