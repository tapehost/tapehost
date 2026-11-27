package archive

import (
	"archive/zip"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"tapeout/apps/tapehost-build/internal/limits"
)

var (
	ErrTraversal    = fmt.Errorf("archive: path traversal")
	ErrSymlink      = fmt.Errorf("archive: symlinks not allowed")
	ErrAbsolute     = fmt.Errorf("archive: absolute paths not allowed")
	ErrTooLarge     = fmt.Errorf("archive: expanded size limit exceeded")
	ErrTooManyFiles = fmt.Errorf("archive: file count limit exceeded")
	ErrUnsafeType   = fmt.Errorf("archive: unsafe entry type")
	ErrUploadTooBig = fmt.Errorf("archive: upload too large")
)

// ExtractZip safely extracts a zip into destRoot (must exist).
func ExtractZip(zipPath, destRoot string) error {
	info, err := os.Stat(zipPath)
	if err != nil {
		return err
	}
	if info.Size() > limits.MaxUploadBytes {
		return fmt.Errorf("%w (%d bytes)", ErrUploadTooBig, info.Size())
	}
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer r.Close()

	destRoot, err = filepath.Abs(destRoot)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(destRoot, 0o755); err != nil {
		return err
	}

	var expanded int64
	var count int
	for _, f := range r.File {
		if f.FileInfo().Mode()&os.ModeSymlink != 0 {
			return ErrSymlink
		}
		name := filepath.Clean(filepath.FromSlash(f.Name))
		if strings.HasPrefix(name, "..") || strings.Contains(name, ".."+string(os.PathSeparator)) {
			return ErrTraversal
		}
		if filepath.IsAbs(name) || strings.HasPrefix(f.Name, "/") {
			return ErrAbsolute
		}
		target := filepath.Join(destRoot, name)
		if !strings.HasPrefix(target, destRoot+string(os.PathSeparator)) && target != destRoot {
			return ErrTraversal
		}
		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(target, 0o755); err != nil {
				return err
			}
			continue
		}
		count++
		if count > limits.MaxZipEntries {
			return ErrTooManyFiles
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		if err := extractFile(f, target, &expanded); err != nil {
			return err
		}
	}
	return nil
}

func extractFile(f *zip.File, target string, expanded *int64) error {
	rc, err := f.Open()
	if err != nil {
		return err
	}
	defer rc.Close()

	mode := f.Mode() & os.ModePerm
	if mode&os.ModeSymlink != 0 {
		return ErrSymlink
	}
	if !f.FileInfo().Mode().IsRegular() && !f.FileInfo().IsDir() {
		return ErrUnsafeType
	}

	out, err := os.OpenFile(target, os.O_CREATE|os.O_EXCL|os.O_WRONLY, mode|0o644)
	if err != nil {
		out, err = os.OpenFile(target, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, mode|0o644)
		if err != nil {
			return err
		}
	}
	defer out.Close()

	n, err := io.Copy(out, io.LimitReader(rc, limits.MaxExpandedBytes-*expanded+1))
	*expanded += n
	if *expanded > limits.MaxExpandedBytes {
		return ErrTooLarge
	}
	return err
}

// InspectZip validates structure without full extraction (pre-check).
func InspectZip(zipPath string) error {
	info, err := os.Stat(zipPath)
	if err != nil {
		return err
	}
	if info.Size() > limits.MaxUploadBytes {
		return fmt.Errorf("%w (%d bytes)", ErrUploadTooBig, info.Size())
	}
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer r.Close()
	var count int
	var expanded int64
	for _, f := range r.File {
		count++
		if count > limits.MaxZipEntries {
			return ErrTooManyFiles
		}
		expanded += int64(f.UncompressedSize64)
		if expanded > limits.MaxExpandedBytes {
			return ErrTooLarge
		}
		name := filepath.Clean(filepath.FromSlash(f.Name))
		if strings.Contains(name, "..") || filepath.IsAbs(name) {
			return ErrTraversal
		}
	}
	return nil
}