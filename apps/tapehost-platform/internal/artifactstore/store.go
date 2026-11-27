package artifactstore

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

var (
	ErrMissingBundle = errors.New("artifact bundle missing from storage")
	ErrIntegrity     = errors.New("artifact integrity verification failed")
)

// Store verifies and retains immutable artifact bundles.
type Store struct {
	Root string
}

func New(root string) (*Store, error) {
	if root == "" {
		return nil, fmt.Errorf("artifact store root required")
	}
	if err := os.MkdirAll(root, 0o750); err != nil {
		return nil, err
	}
	return &Store{Root: root}, nil
}

type RetentionMeta struct {
	Retained           bool
	RetentionExpiresAt *time.Time
	ReferencedByReady  int
}

type manifestFiles struct {
	Files []struct {
		Path   string `json:"path"`
		SHA256 string `json:"sha256"`
		Size   int64  `json:"size"`
	} `json:"files"`
	ArtifactSHA256 string `json:"artifactSha256"`
}

// VerifyBundle ensures the on-disk bundle matches the stored manifest hash.
func (s *Store) VerifyBundle(bundleDir string, manifestJSON []byte, artifactHash string) error {
	if bundleDir == "" {
		return fmt.Errorf("%w: empty path", ErrMissingBundle)
	}
	st, err := os.Stat(bundleDir)
	if err != nil || !st.IsDir() {
		return fmt.Errorf("%w: %v", ErrMissingBundle, err)
	}
	var m manifestFiles
	if err := json.Unmarshal(manifestJSON, &m); err != nil {
		return fmt.Errorf("%w: manifest parse", ErrIntegrity)
	}
	for _, f := range m.Files {
		p := filepath.Join(bundleDir, filepath.FromSlash(f.Path))
		data, err := os.ReadFile(p)
		if err != nil {
			return fmt.Errorf("%w: missing file %s", ErrIntegrity, f.Path)
		}
		sum := sha256.Sum256(data)
		got := hex.EncodeToString(sum[:])
		if got != f.SHA256 {
			return fmt.Errorf("%w: file %s hash mismatch", ErrIntegrity, f.Path)
		}
	}
	recomputed := hashManifestFiles(m.Files)
	if artifactHash != "" && recomputed != artifactHash {
		return fmt.Errorf("%w: manifest aggregate hash mismatch", ErrIntegrity)
	}
	if m.ArtifactSHA256 != "" && recomputed != m.ArtifactSHA256 {
		return fmt.Errorf("%w: manifest hash mismatch", ErrIntegrity)
	}
	return nil
}

func hashManifestFiles(files []struct {
	Path   string `json:"path"`
	SHA256 string `json:"sha256"`
	Size   int64  `json:"size"`
}) string {
	type fileHash struct {
		Path   string `json:"path"`
		SHA256 string `json:"sha256"`
		Size   int64  `json:"size"`
	}
	payload := make([]fileHash, len(files))
	for i, f := range files {
		payload[i] = fileHash{Path: f.Path, SHA256: f.SHA256, Size: f.Size}
	}
	b, _ := json.Marshal(payload)
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// CleanupExpired removes bundles with expired retention not referenced by ready deployments.
func (s *Store) CleanupExpired(ctx context.Context, readyRefs map[string]bool, meta map[string]RetentionMeta) error {
	_ = ctx
	artifactsRoot := filepath.Join(s.Root, "artifacts")
	entries, err := os.ReadDir(artifactsRoot)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	for _, e := range entries {
		bundle := filepath.Join(artifactsRoot, e.Name(), "bundle")
		if readyRefs[bundle] {
			continue
		}
		m, ok := meta[bundle]
		if !ok || m.Retained {
			if m.ReferencedByReady > 0 {
				continue
			}
		}
		if m.RetentionExpiresAt != nil && time.Now().After(*m.RetentionExpiresAt) && m.ReferencedByReady == 0 {
			_ = os.RemoveAll(filepath.Join(artifactsRoot, e.Name()))
		}
	}
	return nil
}