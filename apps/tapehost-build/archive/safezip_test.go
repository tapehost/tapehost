package archive

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func writeZip(t *testing.T, entries map[string]string) string {
	t.Helper()
	dir := t.TempDir()
	path := filepath.Join(dir, "test.zip")
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	w := zip.NewWriter(f)
	for name, body := range entries {
		hdr := &zip.FileHeader{Name: name, Method: zip.Deflate}
		wr, err := w.CreateHeader(hdr)
		if err != nil {
			t.Fatal(err)
		}
		_, _ = wr.Write([]byte(body))
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	_ = f.Close()
	return path
}

func TestExtractPlainHTML(t *testing.T) {
	z := writeZip(t, map[string]string{"index.html": "<html></html>"})
	dest := filepath.Join(t.TempDir(), "out")
	if err := os.MkdirAll(dest, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := ExtractZip(z, dest); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dest, "index.html")); err != nil {
		t.Fatal(err)
	}
}

func TestRejectTraversal(t *testing.T) {
	z := writeZip(t, map[string]string{"../evil.txt": "x"})
	dest := t.TempDir()
	err := ExtractZip(z, dest)
	if err == nil {
		t.Fatal("expected traversal error")
	}
}

func TestRejectAbsolutePath(t *testing.T) {
	z := writeZip(t, map[string]string{"/etc/passwd": "x"})
	if err := InspectZip(z); err == nil {
		t.Fatal("expected error")
	}
}

func TestInspectSmallZip(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "many.zip")
	f, _ := os.Create(path)
	w := zip.NewWriter(f)
	for i := 0; i < 5; i++ {
		name := filepath.Join("f", string(rune('a'+i))+".txt")
		wr, _ := w.Create(name)
		_, _ = wr.Write([]byte("x"))
	}
	_ = w.Close()
	_ = f.Close()
	if err := InspectZip(path); err != nil {
		t.Fatal(err)
	}
	_ = bytes.Buffer{}
}