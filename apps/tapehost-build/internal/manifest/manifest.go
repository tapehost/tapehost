package manifest

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"sort"
	"time"

	"tapeout/apps/tapehost-build/internal/validate"
)

// BuildManifest is the immutable artifact description for a successful build.
type BuildManifest struct {
	BuildID         string              `json:"buildId"`
	ProjectID       string              `json:"projectId"`
	DeploymentID    string              `json:"deploymentId"`
	SourceRef       string              `json:"sourceArchiveRef"`
	Framework       string              `json:"frameworkDetected"`
	InstallCommand  string              `json:"installCommand,omitempty"`
	BuildCommand    string              `json:"buildCommand"`
	OutputDirectory string              `json:"outputDirectory"`
	BuiltAt         time.Time           `json:"builtAt"`
	Files           []validate.FileEntry `json:"files"`
	FileCount       int                 `json:"fileCount"`
	TotalSize       int64               `json:"totalSize"`
	ArtifactSHA256  string              `json:"artifactSha256"`
}

// New builds a manifest with deterministic file ordering and overall hash.
func New(deploymentID, projectID, sourceRef string, framework, install, build, outDir string, files []validate.FileEntry, total int64) BuildManifest {
	sorted := append([]validate.FileEntry(nil), files...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].Path < sorted[j].Path })
	m := BuildManifest{
		BuildID:         deploymentID,
		ProjectID:       projectID,
		DeploymentID:    deploymentID,
		SourceRef:       sourceRef,
		Framework:       framework,
		InstallCommand:  install,
		BuildCommand:    build,
		OutputDirectory: outDir,
		BuiltAt:         time.Now().UTC(),
		Files:           sorted,
		FileCount:       len(sorted),
		TotalSize:       total,
	}
	m.ArtifactSHA256 = hashManifest(m)
	return m
}

func hashManifest(m BuildManifest) string {
	// Deterministic payload: files only (no timestamps).
	type fileHash struct {
		Path   string `json:"path"`
		SHA256 string `json:"sha256"`
		Size   int64  `json:"size"`
	}
	var payload []fileHash
	for _, f := range m.Files {
		payload = append(payload, fileHash{Path: f.Path, SHA256: f.SHA256, Size: f.Size})
	}
	b, _ := json.Marshal(payload)
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// CanonicalJSON returns stable JSON bytes for storage.
func (m BuildManifest) CanonicalJSON() ([]byte, error) {
	return json.MarshalIndent(m, "", "  ")
}

func (m BuildManifest) Validate() error {
	if m.BuildID == "" || m.ProjectID == "" {
		return fmt.Errorf("manifest: missing ids")
	}
	if m.FileCount != len(m.Files) {
		return fmt.Errorf("manifest: file count mismatch")
	}
	return nil
}