package validate

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/tapehost-build/internal/limits"
)

var (
	ErrPathEscape = fmt.Errorf("validate: path outside output root")
	ErrSymlink    = fmt.Errorf("validate: symlinks not allowed")
	ErrSecret     = fmt.Errorf("validate: secret material detected")
	ErrFileSize   = fmt.Errorf("validate: file exceeds network limit")
	ErrTotals     = fmt.Errorf("validate: artifact totals exceeded")
)

// FileEntry is one static file in the output directory.
type FileEntry struct {
	Path        string `json:"path"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
	SHA256      string `json:"sha256"`
}

// WalkOutput validates build output for DeWEB publication.
func WalkOutput(outputRoot string, networkProfile string) ([]FileEntry, int64, error) {
	absRoot, err := filepath.Abs(outputRoot)
	if err != nil {
		return nil, 0, err
	}
	st, err := os.Stat(absRoot)
	if err != nil || !st.IsDir() {
		return nil, 0, fmt.Errorf("output directory missing: %s", outputRoot)
	}

	maxFile := int64(0)
	if networkProfile == string(publish.ProfilePublicTestnet1952) {
		maxFile = limits.TestnetHarnessFileBytes
	}

	var files []FileEntry
	var total int64
	err = filepath.WalkDir(absRoot, func(p string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		rel, err := filepath.Rel(absRoot, p)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		if d.IsDir() {
			if rel == ".git" || strings.HasPrefix(rel, ".git/") {
				return filepath.SkipDir
			}
			return nil
		}
		li, err := os.Lstat(p)
		if err != nil {
			return err
		}
		if li.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: %s", ErrSymlink, rel)
		}
		abs, _ := filepath.Abs(p)
		if !strings.HasPrefix(abs, absRoot+string(os.PathSeparator)) {
			return fmt.Errorf("%w: %s", ErrPathEscape, rel)
		}
		if strings.Contains(rel, "..") {
			return fmt.Errorf("%w: %s", ErrPathEscape, rel)
		}
		raw, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		if maxFile > 0 && int64(len(raw)) > maxFile {
			return fmt.Errorf("%w: %s", ErrFileSize, rel)
		}
		if secret, why := looksLikeSecret(rel, raw); secret {
			return fmt.Errorf("%w: %s (%s)", ErrSecret, rel, why)
		}
		sum := sha256.Sum256(raw)
		entry := FileEntry{
			Path:        rel,
			ContentType: publish.MIMEType(rel),
			Size:        int64(len(raw)),
			SHA256:      hex.EncodeToString(sum[:]),
		}
		files = append(files, entry)
		total += entry.Size
		if len(files) > limits.MaxArtifactFiles {
			return ErrTotals
		}
		if total > limits.MaxArtifactTotalSize {
			return ErrTotals
		}
		return nil
	})
	return files, total, err
}

func looksLikeSecret(path string, raw []byte) (bool, string) {
	lower := strings.ToLower(path)
	if strings.Contains(lower, ".env") && !strings.HasSuffix(lower, ".example") {
		return true, "env file"
	}
	if strings.Contains(lower, "id_rsa") || strings.Contains(lower, "private.key") {
		return true, "private key filename"
	}
	s := string(raw)
	if strings.Contains(s, "BEGIN RSA PRIVATE KEY") || strings.Contains(s, "BEGIN OPENSSH PRIVATE KEY") ||
		strings.Contains(s, "BEGIN PRIVATE KEY") || strings.Contains(s, "BEGIN EC PRIVATE KEY") {
		return true, "pem private key"
	}
	if len(raw) > 8 && strings.HasPrefix(s, "0x") && len(s) == 66 {
		return false, ""
	}
	return false, ""
}

// CopyArtifacts copies validated files into bundleDir preserving paths.
func CopyArtifacts(files []FileEntry, outputRoot, bundleDir string) error {
	for _, f := range files {
		src := filepath.Join(outputRoot, filepath.FromSlash(f.Path))
		dst := filepath.Join(bundleDir, filepath.FromSlash(f.Path))
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			return err
		}
		in, err := os.Open(src)
		if err != nil {
			return err
		}
		out, err := os.Create(dst)
		if err != nil {
			in.Close()
			return err
		}
		_, err = io.Copy(out, in)
		in.Close()
		out.Close()
		if err != nil {
			return err
		}
	}
	return nil
}