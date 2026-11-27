package store

import (
	"os"
	"path/filepath"
	"testing"
)

func TestMigrationFilesPresent(t *testing.T) {
	dir := filepath.Join("..", "..", "migrations")
	entries, err := os.ReadDir(filepath.Clean(dir))
	if err != nil {
		t.Fatal(err)
	}
	var foundUp bool
	for _, e := range entries {
		if e.Name() == "001_init.up.sql" {
			foundUp = true
		}
	}
	if !foundUp {
		t.Fatal("missing 001_init.up.sql")
	}
}