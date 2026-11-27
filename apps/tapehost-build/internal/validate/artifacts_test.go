package validate

import (
	"os"
	"path/filepath"
	"testing"

	"tapeout/apps/deweb-deployer/deployer/publish"
)

func TestWalkRejectsSecret(t *testing.T) {
	root := t.TempDir()
	key := "-----BEGIN PRIVATE KEY-----\nMIIEvQ\n-----END PRIVATE KEY-----"
	if err := os.WriteFile(filepath.Join(root, "leak.pem"), []byte(key), 0o644); err != nil {
		t.Fatal(err)
	}
	_, _, err := WalkOutput(root, string(publish.ProfilePublicTestnet1952))
	if err == nil {
		t.Fatal("expected secret error")
	}
}

func TestWalkEnforcesTestnetFileSize(t *testing.T) {
	root := t.TempDir()
	big := make([]byte, 8_400_001)
	if err := os.WriteFile(filepath.Join(root, "huge.bin"), big, 0o644); err != nil {
		t.Fatal(err)
	}
	_, _, err := WalkOutput(root, string(publish.ProfilePublicTestnet1952))
	if err == nil {
		t.Fatal("expected size error")
	}
}