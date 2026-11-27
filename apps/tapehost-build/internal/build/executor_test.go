package build

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestLocalExecutorRejectsNodeWithoutFlag(t *testing.T) {
	dir := t.TempDir()
	exec := &LocalExecutor{AllowNode: false}
	err := exec.Run(context.Background(), dir, "npm ci", "npm run build", func(LogLine) {})
	if err == nil {
		t.Fatal("expected rejection")
	}
}

func TestLocalExecutorPlainCopy(t *testing.T) {
	dir := t.TempDir()
	exec := &LocalExecutor{AllowNode: false}
	if err := exec.Run(context.Background(), dir, "", "", func(LogLine) {}); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(dir, "x"), []byte("1"), 0o644)
}