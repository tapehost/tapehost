package store

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type GitHubInstallationRepo struct {
	db *DB
}

func NewGitHubInstallationRepo(db *DB) *GitHubInstallationRepo {
	return &GitHubInstallationRepo{db: db}
}

func (r *GitHubInstallationRepo) Upsert(ctx context.Context, installationID int64, accountLogin, accountType string, userID uuid.UUID) (GitHubInstallation, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO github_installations (installation_id, account_login, account_type, tapehost_user_id, suspended)
		VALUES ($1, $2, $3, $4, false)
		ON CONFLICT (installation_id) DO UPDATE SET
			account_login = EXCLUDED.account_login,
			account_type = EXCLUDED.account_type,
			tapehost_user_id = EXCLUDED.tapehost_user_id,
			suspended = false,
			updated_at = now()
		RETURNING installation_id, account_login, account_type, tapehost_user_id, suspended, created_at, updated_at`,
		installationID, accountLogin, accountType, userID)
	return scanGitHubInstallation(row)
}

func (r *GitHubInstallationRepo) ByID(ctx context.Context, installationID int64) (GitHubInstallation, error) {
	row := r.db.Pool.QueryRow(ctx, `
		SELECT installation_id, account_login, account_type, tapehost_user_id, suspended, created_at, updated_at
		FROM github_installations WHERE installation_id=$1`, installationID)
	inst, err := scanGitHubInstallation(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return GitHubInstallation{}, ErrNotFound
	}
	return inst, err
}

func (r *GitHubInstallationRepo) ListByUser(ctx context.Context, userID uuid.UUID) ([]GitHubInstallation, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT installation_id, account_login, account_type, tapehost_user_id, suspended, created_at, updated_at
		FROM github_installations WHERE tapehost_user_id=$1 ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []GitHubInstallation
	for rows.Next() {
		inst, err := scanGitHubInstallation(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, inst)
	}
	return out, rows.Err()
}

func (r *GitHubInstallationRepo) SetSuspended(ctx context.Context, installationID int64, suspended bool) error {
	tag, err := r.db.Pool.Exec(ctx, `
		UPDATE github_installations SET suspended=$1, updated_at=now() WHERE installation_id=$2`,
		suspended, installationID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *GitHubInstallationRepo) Delete(ctx context.Context, installationID int64, userID uuid.UUID) error {
	tag, err := r.db.Pool.Exec(ctx, `
		DELETE FROM github_installations WHERE installation_id=$1 AND tapehost_user_id=$2`,
		installationID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func scanGitHubInstallation(row scannable) (GitHubInstallation, error) {
	var g GitHubInstallation
	err := row.Scan(&g.InstallationID, &g.AccountLogin, &g.AccountType, &g.TapehostUserID, &g.Suspended, &g.CreatedAt, &g.UpdatedAt)
	return g, err
}