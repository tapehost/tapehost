package storage

import (
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
)

// BlobStore saves immutable artifacts (filesystem first; S3 later).
type BlobStore interface {
	SaveBundle(deploymentID string, bundleDir string) (ref string, err error)
	SaveManifest(deploymentID string, data []byte) (ref string, err error)
}

// FSStore stores bundles under a root directory.
type FSStore struct {
	Root string
}

func NewFSStore(root string) (*FSStore, error) {
	if root == "" {
		return nil, fmt.Errorf("storage root required")
	}
	if err := os.MkdirAll(root, 0o750); err != nil {
		return nil, err
	}
	return &FSStore{Root: root}, nil
}

func (s *FSStore) deploymentDir(id string) string {
	return filepath.Join(s.Root, "artifacts", id)
}

func (s *FSStore) SaveBundle(deploymentID, bundleDir string) (string, error) {
	dest := filepath.Join(s.deploymentDir(deploymentID), "bundle")
	if err := os.RemoveAll(dest); err != nil {
		return "", err
	}
	if err := copyDir(bundleDir, dest); err != nil {
		return "", err
	}
	return dest, nil
}

func (s *FSStore) SaveManifest(deploymentID string, data []byte) (string, error) {
	dir := s.deploymentDir(deploymentID)
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return "", err
	}
	path := filepath.Join(dir, "manifest.json")
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return "", err
	}
	return path, nil
}

func copyDir(src, dst string) error {
	return filepath.WalkDir(src, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(src, p)
		if err != nil {
			return err
		}
		target := filepath.Join(dst, rel)
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		in, err := os.Open(p)
		if err != nil {
			return err
		}
		defer in.Close()
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		out, err := os.Create(target)
		if err != nil {
			return err
		}
		_, cpErr := io.Copy(out, in)
		closeErr := out.Close()
		if cpErr != nil {
			return cpErr
		}
		return closeErr
	})
}