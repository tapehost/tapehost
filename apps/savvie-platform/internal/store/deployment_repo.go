package store

import (
	"context"
	"errors"
	"time"

	depl "tapeout/apps/savvie-platform/internal/deployment"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const deploymentColumns = `id, project_id, status, failure_phase, network_profile, chain_id,
	processor_address, token_id, container_address, registry_address, artifact_ref,
	source_upload_id, install_command, build_command, output_directory, framework_detected, node_version,
	verification_status, transaction_metadata, published_at, created_at, started_at, completed_at`

// deploymentReturning qualifies columns for UPDATE…FROM (avoids ambiguous "id" in RETURNING).
const deploymentReturning = `d.id, d.project_id, d.status, d.failure_phase, d.network_profile, d.chain_id,
	d.processor_address, d.token_id, d.container_address, d.registry_address, d.artifact_ref,
	d.source_upload_id, d.install_command, d.build_command, d.output_directory, d.framework_detected, d.node_version,
	d.verification_status, d.transaction_metadata, d.published_at, d.created_at, d.started_at, d.completed_at`

type DeploymentRepo struct {
	db *DB
}

func NewDeploymentRepo(db *DB) *DeploymentRepo { return &DeploymentRepo{db: db} }

func (r *DeploymentRepo) CreateQueued(ctx context.Context, projectID uuid.UUID, networkProfile string, chainID int64) (Deployment, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO deployments (project_id, status, network_profile, chain_id)
		VALUES ($1, $2, $3, $4)
		RETURNING `+deploymentColumns,
		projectID, depl.StatusQueued, networkProfile, chainID)
	return scanDeployment(row)
}

type CreateWithSourceInput struct {
	UploadID         uuid.UUID
	InstallCommand   *string
	BuildCommand     *string
	OutputDirectory  string
	NodeVersion      *string
}

func (r *DeploymentRepo) CreateWithSource(ctx context.Context, projectID uuid.UUID, networkProfile string, chainID int64, in CreateWithSourceInput) (Deployment, error) {
	outDir := in.OutputDirectory
	if outDir == "" {
		outDir = "dist"
	}
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO deployments (
			project_id, status, network_profile, chain_id,
			source_upload_id, install_command, build_command, output_directory, node_version
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING `+deploymentColumns,
		projectID, depl.StatusQueued, networkProfile, chainID,
		in.UploadID, in.InstallCommand, in.BuildCommand, outDir, in.NodeVersion)
	return scanDeployment(row)
}

func (r *DeploymentRepo) ByID(ctx context.Context, id uuid.UUID) (Deployment, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT `+deploymentColumns+` FROM deployments WHERE id=$1`, id)
	d, err := scanDeployment(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Deployment{}, ErrNotFound
	}
	return d, err
}

func (r *DeploymentRepo) ListByProject(ctx context.Context, projectID uuid.UUID) ([]Deployment, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT `+deploymentColumns+`
		FROM deployments WHERE project_id=$1 ORDER BY created_at DESC`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Deployment
	for rows.Next() {
		d, err := scanDeployment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

func (r *DeploymentRepo) HasActiveByProject(ctx context.Context, projectID uuid.UUID) (bool, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM deployments
			WHERE project_id=$1 AND status IN ($2, $3, $4, $5, $6)
		)`, projectID,
		depl.StatusQueued, depl.StatusBuilding, depl.StatusValidating, depl.StatusPublishing, depl.StatusVerifying)
	var ok bool
	return ok, row.Scan(&ok)
}

func (r *DeploymentRepo) ClaimNextQueuedBuild(ctx context.Context) (Deployment, error) {
	row := r.db.Pool.QueryRow(ctx, `
		UPDATE deployments d SET status=$1,
			started_at = COALESCE(started_at, now())
		FROM (
			SELECT id FROM deployments
			WHERE status=$2 AND source_upload_id IS NOT NULL
			ORDER BY created_at ASC
			FOR UPDATE SKIP LOCKED
			LIMIT 1
		) pick
		WHERE d.id = pick.id
		RETURNING `+deploymentReturning, depl.StatusBuilding, depl.StatusQueued)
	d, err := scanDeployment(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Deployment{}, ErrNotFound
	}
	return d, err
}

func (r *DeploymentRepo) TransitionStatus(ctx context.Context, id uuid.UUID, from, to string, failurePhase *string) error {
	tx, err := r.db.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	tag, err := tx.Exec(ctx, `
		UPDATE deployments SET status=$1, failure_phase=$2,
			started_at = COALESCE(started_at, CASE WHEN $1 <> $8 THEN now() END),
			completed_at = CASE WHEN $1 IN ($3, $4, $5) THEN now() ELSE completed_at END
		WHERE id=$6 AND status=$7`,
		to, failurePhase, depl.StatusReady, depl.StatusFailed, depl.StatusCancelled,
		id, from, depl.StatusQueued)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return tx.Commit(ctx)
}

func (r *DeploymentRepo) ClaimNextValidatingForPublish(ctx context.Context) (Deployment, error) {
	row := r.db.Pool.QueryRow(ctx, `
		UPDATE deployments d SET status=$1
		FROM (
			SELECT id FROM deployments
			WHERE status=$2 AND artifact_ref IS NOT NULL AND artifact_ref <> ''
			ORDER BY created_at ASC
			FOR UPDATE SKIP LOCKED
			LIMIT 1
		) pick
		WHERE d.id = pick.id
		RETURNING `+deploymentReturning, depl.StatusPublishing, depl.StatusValidating)
	d, err := scanDeployment(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Deployment{}, ErrNotFound
	}
	return d, err
}

type PublishOutcome struct {
	Processor    string
	TokenID      string
	Container    string
	Registry     string
	Metadata     []byte
	Verified     bool
	PublishedAt  time.Time
}

func (r *DeploymentRepo) ApplyPublishOutcome(ctx context.Context, id uuid.UUID, fromStatus string, out PublishOutcome, toStatus string, failurePhase *string) error {
	tx, err := r.db.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	ver := "verified"
	if !out.Verified {
		ver = "failed"
	}
	tag, err := tx.Exec(ctx, `
		UPDATE deployments SET
			status=$1,
			failure_phase=$2,
			processor_address=$3,
			token_id=$4,
			container_address=$5,
			registry_address=$6,
			transaction_metadata=$7,
			verification_status=$8,
			published_at=$9,
			completed_at = CASE WHEN $1 IN ($10, $11) THEN now() ELSE completed_at END
		WHERE id=$12 AND status=$13`,
		toStatus, failurePhase,
		nullIfEmpty(out.Processor), nullIfEmpty(out.TokenID), nullIfEmpty(out.Container), nullIfEmpty(out.Registry),
		out.Metadata, ver, out.PublishedAt,
		depl.StatusReady, depl.StatusFailed,
		id, fromStatus)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return tx.Commit(ctx)
}

func nullIfEmpty(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func (r *DeploymentRepo) ByContainerAddress(ctx context.Context, container string) (Deployment, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT `+deploymentColumns+`
		FROM deployments
		WHERE LOWER(container_address) = LOWER($1)
		  AND status = $2
		ORDER BY published_at DESC NULLS LAST
		LIMIT 1`, container, depl.StatusReady)
	d, err := scanDeployment(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Deployment{}, ErrNotFound
	}
	return d, err
}

func (r *DeploymentRepo) SetBuildSuccess(ctx context.Context, id uuid.UUID, framework, artifactRef string) error {
	tag, err := r.db.Pool.Exec(ctx, `
		UPDATE deployments SET status=$1, framework_detected=$2, artifact_ref=$3
		WHERE id=$4 AND status=$5`,
		depl.StatusValidating, framework, artifactRef, id, depl.StatusBuilding)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *DeploymentRepo) AddLog(ctx context.Context, deploymentID uuid.UUID, level, message string) (DeploymentLog, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO deployment_logs (deployment_id, level, message)
		VALUES ($1, $2, $3)
		RETURNING id, deployment_id, logged_at, level, message`, deploymentID, level, message)
	var l DeploymentLog
	if err := row.Scan(&l.ID, &l.DeploymentID, &l.LoggedAt, &l.Level, &l.Message); err != nil {
		return DeploymentLog{}, err
	}
	return l, nil
}

func (r *DeploymentRepo) ListLogs(ctx context.Context, deploymentID uuid.UUID) ([]DeploymentLog, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT id, deployment_id, logged_at, level, message
		FROM deployment_logs WHERE deployment_id=$1 ORDER BY logged_at ASC`, deploymentID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []DeploymentLog
	for rows.Next() {
		var l DeploymentLog
		if err := rows.Scan(&l.ID, &l.DeploymentID, &l.LoggedAt, &l.Level, &l.Message); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func scanDeployment(row scannable) (Deployment, error) {
	var d Deployment
	err := row.Scan(
		&d.ID, &d.ProjectID, &d.Status, &d.FailurePhase, &d.NetworkProfile, &d.ChainID,
		&d.ProcessorAddress, &d.TokenID, &d.ContainerAddress, &d.RegistryAddress, &d.ArtifactRef,
		&d.SourceUploadID, &d.InstallCommand, &d.BuildCommand, &d.OutputDirectory, &d.FrameworkDetected, &d.NodeVersion,
		&d.VerificationStatus, &d.TransactionMetadata, &d.PublishedAt, &d.CreatedAt, &d.StartedAt, &d.CompletedAt,
	)
	return d, err
}