package store

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type ArtifactRepo struct {
	db *DB
}

func NewArtifactRepo(db *DB) *ArtifactRepo { return &ArtifactRepo{db: db} }

func (r *ArtifactRepo) ByDeployment(ctx context.Context, deploymentID uuid.UUID) (Artifact, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT id, project_id, deployment_id, storage_ref, manifest, total_size, file_count, artifact_hash, created_at
		FROM artifacts WHERE deployment_id=$1 ORDER BY created_at DESC LIMIT 1`, deploymentID)
	var a Artifact
	if err := row.Scan(&a.ID, &a.ProjectID, &a.DeploymentID, &a.StorageRef, &a.Manifest, &a.TotalSize, &a.FileCount, &a.ArtifactHash, &a.CreatedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Artifact{}, ErrNotFound
		}
		return Artifact{}, err
	}
	return a, nil
}

func (r *ArtifactRepo) Create(ctx context.Context, projectID, deploymentID uuid.UUID, storageRef string, manifest json.RawMessage, total int64, count int, hash string) (Artifact, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO artifacts (project_id, deployment_id, storage_ref, manifest, total_size, file_count, artifact_hash)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, project_id, deployment_id, storage_ref, manifest, total_size, file_count, artifact_hash, created_at`,
		projectID, deploymentID, storageRef, manifest, total, count, hash)
	var a Artifact
	if err := row.Scan(&a.ID, &a.ProjectID, &a.DeploymentID, &a.StorageRef, &a.Manifest, &a.TotalSize, &a.FileCount, &a.ArtifactHash, &a.CreatedAt); err != nil {
		return Artifact{}, err
	}
	return a, nil
}