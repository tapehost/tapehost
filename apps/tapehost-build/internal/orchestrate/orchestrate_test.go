package orchestrate

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestFetchSourceZipSendsTokenAndWritesFile(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer secret" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		_, _ = w.Write([]byte("PK\x03\x04zip-bytes"))
	}))
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "nested", "source.zip")
	if err := FetchSourceZip(srv.URL+"/internal/deployment-worker/source/dep1", "secret", dest); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(dest)
	if err != nil || string(got) != "PK\x03\x04zip-bytes" {
		t.Fatalf("unexpected file contents %q err=%v", got, err)
	}
	if err := FetchSourceZip(srv.URL, "wrong", dest); err == nil {
		t.Fatal("expected error for bad token")
	}
}
