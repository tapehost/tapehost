package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"tapeout/apps/tapehost-build/archive"

	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

var ErrInvalidArchive = errors.New("invalid archive")

type UploadService struct {
	projects *store.ProjectRepo
	uploads  *store.UploadRepo
	dataDir  string
	maxBytes int64
}

func NewUploadService(projects *store.ProjectRepo, uploads *store.UploadRepo, dataDir string, maxBytes int64) *UploadService {
	if maxBytes <= 0 {
		maxBytes = 100 << 20
	}
	return &UploadService{projects: projects, uploads: uploads, dataDir: dataDir, maxBytes: maxBytes}
}

func (s *UploadService) SaveZip(ctx context.Context, ownerID, projectID uuid.UUID, originalName string, body io.Reader) (store.SourceUpload, error) {
	p, err := s.projects.ByID(ctx, projectID)
	if err != nil {
		return store.SourceUpload{}, err
	}
	if p.OwnerID != ownerID {
		return store.SourceUpload{}, ErrForbidden
	}
	uploadID := uuid.New()
	dir := filepath.Join(s.dataDir, "uploads", projectID.String())
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return store.SourceUpload{}, err
	}
	tempPath := filepath.Join(dir, uploadID.String()+".upload.zip")
	finalPath := filepath.Join(dir, uploadID.String()+".zip")
	f, err := os.OpenFile(tempPath, os.O_CREATE|os.O_RDWR|os.O_TRUNC, 0o600)
	if err != nil {
		return store.SourceUpload{}, err
	}
	defer func() {
		_ = f.Close()
		_ = os.Remove(tempPath)
	}()

	hasher := sha256.New()
	limited := io.LimitReader(body, s.maxBytes+1)
	n, err := io.Copy(io.MultiWriter(f, hasher), limited)
	if err != nil {
		return store.SourceUpload{}, err
	}
	if n > s.maxBytes {
		return store.SourceUpload{}, fmt.Errorf("%w: exceeds %d bytes", ErrInvalidArchive, s.maxBytes)
	}
	if err := f.Close(); err != nil {
		return store.SourceUpload{}, err
	}
	if err := archive.InspectZip(tempPath); err != nil {
		return store.SourceUpload{}, fmt.Errorf("%w: %v", ErrInvalidArchive, err)
	}
	if err := os.Rename(tempPath, finalPath); err != nil {
		return store.SourceUpload{}, err
	}
	sha := hex.EncodeToString(hasher.Sum(nil))
	ref := filepath.Join("uploads", projectID.String(), uploadID.String()+".zip")
	return s.uploads.Create(ctx, projectID, ref, originalName, n, sha)
}