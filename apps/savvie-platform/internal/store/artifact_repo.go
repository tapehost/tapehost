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

const artifactColumns = `id, project_id, deployment_id, storage_ref, manifest, total_size, file_count,
	artifact_hash, source_artifact_id, retained, retention_expires_at, created_at`

func (r *ArtifactRepo) ByDeployment(ctx context.Context, deploymentID uuid.UUID) (Artifact, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT `+artifactColumns+`
		FROM artifacts WHERE deployment_id=$1 ORDER BY created_at DESC LIMIT 1`, deploymentID)
	return scanArtifact(row)
}

func (r *ArtifactRepo) ByID(ctx context.Context, id uuid.UUID) (Artifact, error) {
	row := r.db.Pool.QueryRow(ctx, `SELECT `+artifactColumns+` FROM artifacts WHERE id=$1`, id)
	a, err := scanArtifact(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Artifact{}, ErrNotFound
	}
	return a, err
}

func (r *ArtifactRepo) Create(ctx context.Context, projectID, deploymentID uuid.UUID, storageRef string, manifest json.RawMessage, total int64, count int, hash string) (Artifact, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO artifacts (
			project_id, deployment_id, storage_ref, manifest, total_size, file_count,
			artifact_hash, source_artifact_id, retained
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, true)
		RETURNING `+artifactColumns,
		projectID, deploymentID, storageRef, manifest, total, count, hash)
	return scanArtifact(row)
}

func (r *ArtifactRepo) CloneFrom(ctx context.Context, projectID, newDeploymentID uuid.UUID, source Artifact) (Artifact, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO artifacts (
			project_id, deployment_id, storage_ref, manifest, total_size, file_count,
			artifact_hash, source_artifact_id, retained
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
		RETURNING `+artifactColumns,
		projectID, newDeploymentID, source.StorageRef, source.Manifest, source.TotalSize, source.FileCount,
		source.ArtifactHash, source.ID)
	return scanArtifact(row)
}

func (r *ArtifactRepo) MarkRetained(ctx context.Context, id uuid.UUID) error {
	_, err := r.db.Pool.Exec(ctx, `UPDATE artifacts SET retained=true WHERE id=$1`, id)
	return err
}

func (r *ArtifactRepo) ListReadyStorageRefs(ctx context.Context) (map[string]int, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT a.storage_ref, COUNT(*)::int
		FROM artifacts a
		JOIN deployments d ON d.id = a.deployment_id
		WHERE d.status = 'ready' AND d.verification_status = 'verified'
		GROUP BY a.storage_ref`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var ref string
		var n int
		if err := rows.Scan(&ref, &n); err != nil {
			return nil, err
		}
		out[ref] = n
	}
	return out, rows.Err()
}

func scanArtifact(row scannable) (Artifact, error) {
	var a Artifact
	err := row.Scan(
		&a.ID, &a.ProjectID, &a.DeploymentID, &a.StorageRef, &a.Manifest, &a.TotalSize, &a.FileCount,
		&a.ArtifactHash, &a.SourceArtifactID, &a.Retained, &a.RetentionExpires, &a.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return Artifact{}, ErrNotFound
	}
	return a, err
}