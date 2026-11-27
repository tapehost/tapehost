package manifest

import (
	"testing"

	"tapeout/apps/tapehost-build/internal/validate"
)

func TestManifestDeterministicHash(t *testing.T) {
	files := []validate.FileEntry{{Path: "a.html", SHA256: "abc", Size: 3, ContentType: "text/html"}}
	m1 := New("d1", "p1", "src.zip", "static", "", "", ".", files, 3)
	m2 := New("d1", "p1", "src.zip", "static", "", "", ".", files, 3)
	if m1.ArtifactSHA256 != m2.ArtifactSHA256 {
		t.Fatalf("hash drift %s %s", m1.ArtifactSHA256, m2.ArtifactSHA256)
	}
	if err := m1.Validate(); err != nil {
		t.Fatal(err)
	}
}