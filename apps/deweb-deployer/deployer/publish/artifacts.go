package publish

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// TestnetHarnessMaxFileBytes is from TapeoutTestnetSiteRegistry (8_400_000).
const TestnetHarnessMaxFileBytes = 8_400_000

// TestnetHarnessChunkBytes matches TapeoutTestnetSiteRegistry.CHUNK_MAX (RPC tx size on 1952).
const TestnetHarnessChunkBytes = 24_000

// Artifact is a validated file ready for putFile.
type Artifact struct {
	RelPath     string
	ContentType string
	Bytes       []byte
	SHA256Hex   string
}

// CollectArtifacts walks artifactRoot and returns files safe for publication.
func CollectArtifacts(artifactRoot string, maxFileBytes int64) ([]Artifact, error) {
	st, err := os.Stat(artifactRoot)
	if err != nil || !st.IsDir() {
		return nil, fmt.Errorf("%w: %s", ErrArtifactRoot, artifactRoot)
	}
	rootAbs, err := filepath.Abs(artifactRoot)
	if err != nil {
		return nil, err
	}

	var out []Artifact
	err = filepath.WalkDir(artifactRoot, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: %s", ErrSymlink, path)
		}
		// Lstat again: WalkDir does not tell symlink target on all platforms.
		li, err := os.Lstat(path)
		if err != nil {
			return err
		}
		if li.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: %s", ErrSymlink, path)
		}

		rel, err := filepath.Rel(artifactRoot, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		if rel == ".." || strings.HasPrefix(rel, "../") || strings.Contains(rel, "/../") {
			return fmt.Errorf("%w: %s", ErrPathTraversal, rel)
		}

		absPath, err := filepath.Abs(path)
		if err != nil {
			return err
		}
		if !strings.HasPrefix(absPath, rootAbs+string(os.PathSeparator)) && absPath != rootAbs {
			return fmt.Errorf("%w: %s", ErrPathTraversal, rel)
		}

		raw, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		if maxFileBytes > 0 && int64(len(raw)) > maxFileBytes {
			return fmt.Errorf("%w: %s (%d bytes, max %d)", ErrFileTooLarge, rel, len(raw), maxFileBytes)
		}

		sum := sha256.Sum256(raw)
		out = append(out, Artifact{
			RelPath:     rel,
			ContentType: MIMEType(rel),
			Bytes:       raw,
			SHA256Hex:   hex.EncodeToString(sum[:]),
		})
		return nil
	})
	if err != nil {
		return nil, err
	}
	if len(out) == 0 {
		return nil, ErrArtifactRoot
	}
	return out, nil
}

// SHA256Of returns lowercase hex digest without 0x prefix.
func SHA256Of(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}