package store

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type SourceUpload struct {
	ID           uuid.UUID
	ProjectID    uuid.UUID
	StorageRef   string
	OriginalName string
	SizeBytes    int64
	SHA256       string
}

type UploadRepo struct {
	db *DB
}

func NewUploadRepo(db *DB) *UploadRepo { return &UploadRepo{db: db} }

func (r *UploadRepo) Create(ctx context.Context, projectID uuid.UUID, ref, name string, size int64, sha string) (SourceUpload, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO source_uploads (project_id, storage_ref, original_name, size_bytes, sha256)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, project_id, storage_ref, original_name, size_bytes, sha256`,
		projectID, ref, name, size, sha)
	var u SourceUpload
	if err := row.Scan(&u.ID, &u.ProjectID, &u.StorageRef, &u.OriginalName, &u.SizeBytes, &u.SHA256); err != nil {
		return SourceUpload{}, err
	}
	return u, nil
}

func (r *UploadRepo) ByID(ctx context.Context, id uuid.UUID) (SourceUpload, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT id, project_id, storage_ref, original_name, size_bytes, sha256 FROM source_uploads WHERE id=$1`, id)
	var u SourceUpload
	if err := row.Scan(&u.ID, &u.ProjectID, &u.StorageRef, &u.OriginalName, &u.SizeBytes, &u.SHA256); err != nil {
		if err == pgx.ErrNoRows {
			return SourceUpload{}, ErrNotFound
		}
		return SourceUpload{}, err
	}
	return u, nil
}