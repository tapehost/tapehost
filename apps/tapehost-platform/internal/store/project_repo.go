package store

import (
	"context"
	"errors"

	depl "tapeout/apps/tapehost-platform/internal/deployment"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const projectColumns = `id, owner_id, name, slug, description, created_at, updated_at,
	github_installation_id, github_repo_owner, github_repo_name, github_repo_id, github_branch,
	github_root_directory, github_install_command, github_build_command, github_output_directory,
	github_node_version, github_auto_deploy, github_last_commit_sha,
	default_network_profile, default_chain_id, active_production_deployment_id`

type ProjectRepo struct {
	db *DB
}

func NewProjectRepo(db *DB) *ProjectRepo { return &ProjectRepo{db: db} }

func (r *ProjectRepo) Create(ctx context.Context, ownerID uuid.UUID, name, slug string, description *string) (Project, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO projects (owner_id, name, slug, description)
		VALUES ($1, $2, $3, $4)
		RETURNING `+projectColumns,
		ownerID, name, slug, description)
	return scanProject(row)
}

func (r *ProjectRepo) ListByOwner(ctx context.Context, ownerID uuid.UUID) ([]Project, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT `+projectColumns+`
		FROM projects WHERE owner_id=$1 ORDER BY created_at DESC`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Project
	for rows.Next() {
		p, err := scanProject(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *ProjectRepo) ByID(ctx context.Context, id uuid.UUID) (Project, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT `+projectColumns+` FROM projects WHERE id=$1`, id)
	p, err := scanProject(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Project{}, ErrNotFound
	}
	return p, err
}

func (r *ProjectRepo) Update(ctx context.Context, id, ownerID uuid.UUID, name string, description *string) (Project, error) {
	row := r.db.Pool.QueryRow(ctx, `
		UPDATE projects SET name=$1, description=$2, updated_at=now()
		WHERE id=$3 AND owner_id=$4
		RETURNING `+projectColumns,
		name, description, id, ownerID)
	p, err := scanProject(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Project{}, ErrNotFound
	}
	return p, err
}

func (r *ProjectRepo) Delete(ctx context.Context, id, ownerID uuid.UUID) error {
	tag, err := r.db.Pool.Exec(ctx, `DELETE FROM projects WHERE id=$1 AND owner_id=$2`, id, ownerID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

type GitHubProjectConfig struct {
	InstallationID  int64
	RepoOwner       string
	RepoName        string
	RepoID          int64
	Branch          string
	RootDirectory   string
	InstallCommand  *string
	BuildCommand    *string
	OutputDirectory string
	NodeVersion     *string
	AutoDeploy      bool
	NetworkProfile  *string
	ChainID         *int64
}

func (r *ProjectRepo) SetGitHubConnection(ctx context.Context, projectID, ownerID uuid.UUID, cfg GitHubProjectConfig) (Project, error) {
	outDir := cfg.OutputDirectory
	if outDir == "" {
		outDir = "dist"
	}
	row := r.db.Pool.QueryRow(ctx, `
		UPDATE projects SET
			github_installation_id=$1,
			github_repo_owner=$2,
			github_repo_name=$3,
			github_repo_id=$4,
			github_branch=$5,
			github_root_directory=$6,
			github_install_command=$7,
			github_build_command=$8,
			github_output_directory=$9,
			github_node_version=$10,
			github_auto_deploy=$11,
			default_network_profile=$12,
			default_chain_id=$13,
			updated_at=now()
		WHERE id=$14 AND owner_id=$15
		RETURNING `+projectColumns,
		cfg.InstallationID, cfg.RepoOwner, cfg.RepoName, cfg.RepoID, cfg.Branch,
		cfg.RootDirectory, cfg.InstallCommand, cfg.BuildCommand, outDir, cfg.NodeVersion,
		cfg.AutoDeploy, cfg.NetworkProfile, cfg.ChainID,
		projectID, ownerID)
	p, err := scanProject(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Project{}, ErrNotFound
	}
	return p, err
}

func (r *ProjectRepo) ClearGitHubConnection(ctx context.Context, projectID, ownerID uuid.UUID) (Project, error) {
	row := r.db.Pool.QueryRow(ctx, `
		UPDATE projects SET
			github_installation_id=NULL,
			github_repo_owner=NULL,
			github_repo_name=NULL,
			github_repo_id=NULL,
			github_branch=NULL,
			github_root_directory='',
			github_install_command=NULL,
			github_build_command=NULL,
			github_output_directory='dist',
			github_node_version=NULL,
			github_auto_deploy=false,
			github_last_commit_sha=NULL,
			updated_at=now()
		WHERE id=$1 AND owner_id=$2
		RETURNING `+projectColumns,
		projectID, ownerID)
	p, err := scanProject(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return Project{}, ErrNotFound
	}
	return p, err
}

func (r *ProjectRepo) ListAutoDeployByRepoBranch(ctx context.Context, repoID int64, branch string) ([]Project, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT `+projectColumns+`
		FROM projects
		WHERE github_repo_id=$1 AND github_branch=$2 AND github_auto_deploy=true
		  AND github_installation_id IS NOT NULL`,
		repoID, branch)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Project
	for rows.Next() {
		p, err := scanProject(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *ProjectRepo) SetGitHubLastCommit(ctx context.Context, projectID uuid.UUID, sha string) error {
	_, err := r.db.Pool.Exec(ctx, `
		UPDATE projects SET github_last_commit_sha=$1, updated_at=now() WHERE id=$2`, sha, projectID)
	return err
}

func (r *ProjectRepo) PromoteProductionIfNewer(ctx context.Context, projectID, deploymentID uuid.UUID) (bool, error) {
	tag, err := r.db.Pool.Exec(ctx, `
		UPDATE projects p SET active_production_deployment_id = $2, updated_at = now()
		FROM deployments d
		WHERE p.id = $1 AND d.id = $2
		  AND d.project_id = p.id
		  AND d.status = $3
		  AND d.verification_status = 'verified'
		  AND (
		    p.active_production_deployment_id IS NULL
		    OR EXISTS (
		      SELECT 1 FROM deployments cur
		      WHERE cur.id = p.active_production_deployment_id
		        AND cur.created_at < d.created_at
		    )
		  )`,
		projectID, deploymentID, depl.StatusReady)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *ProjectRepo) ClearByRepoID(ctx context.Context, repoID int64) error {
	_, err := r.db.Pool.Exec(ctx, `
		UPDATE projects SET
			github_installation_id=NULL,
			github_repo_owner=NULL,
			github_repo_name=NULL,
			github_repo_id=NULL,
			github_branch=NULL,
			github_auto_deploy=false,
			github_last_commit_sha=NULL,
			updated_at=now()
		WHERE github_repo_id=$1`, repoID)
	return err
}

func (r *ProjectRepo) ClearInstallationsRepo(ctx context.Context, installationID int64) error {
	_, err := r.db.Pool.Exec(ctx, `
		UPDATE projects SET
			github_installation_id=NULL,
			github_repo_owner=NULL,
			github_repo_name=NULL,
			github_repo_id=NULL,
			github_branch=NULL,
			github_auto_deploy=false,
			github_last_commit_sha=NULL,
			updated_at=now()
		WHERE github_installation_id=$1`, installationID)
	return err
}

func scanProject(row scannable) (Project, error) {
	var p Project
	if err := row.Scan(
		&p.ID, &p.OwnerID, &p.Name, &p.Slug, &p.Description, &p.CreatedAt, &p.UpdatedAt,
		&p.GitHubInstallationID, &p.GitHubRepoOwner, &p.GitHubRepoName, &p.GitHubRepoID, &p.GitHubBranch,
		&p.GitHubRootDirectory, &p.GitHubInstallCommand, &p.GitHubBuildCommand, &p.GitHubOutputDirectory,
		&p.GitHubNodeVersion, &p.GitHubAutoDeploy, &p.GitHubLastCommitSHA,
		&p.DefaultNetworkProfile, &p.DefaultChainID, &p.ActiveProductionDeploymentID,
	); err != nil {
		return Project{}, err
	}
	return p, nil
}