package store

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type ProjectRepo struct {
	db *DB
}

func NewProjectRepo(db *DB) *ProjectRepo { return &ProjectRepo{db: db} }

func (r *ProjectRepo) Create(ctx context.Context, ownerID uuid.UUID, name, slug string, description *string) (Project, error) {
	row := r.db.Pool.QueryRow(ctx, `
		INSERT INTO projects (owner_id, name, slug, description)
		VALUES ($1, $2, $3, $4)
		RETURNING id, owner_id, name, slug, description, created_at, updated_at`,
		ownerID, name, slug, description)
	return scanProject(row)
}

func (r *ProjectRepo) ListByOwner(ctx context.Context, ownerID uuid.UUID) ([]Project, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT id, owner_id, name, slug, description, created_at, updated_at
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
		SELECT id, owner_id, name, slug, description, created_at, updated_at FROM projects WHERE id=$1`, id)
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
		RETURNING id, owner_id, name, slug, description, created_at, updated_at`,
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

type scannable interface {
	Scan(dest ...any) error
}

func scanProject(row scannable) (Project, error) {
	var p Project
	if err := row.Scan(&p.ID, &p.OwnerID, &p.Name, &p.Slug, &p.Description, &p.CreatedAt, &p.UpdatedAt); err != nil {
		return Project{}, err
	}
	return p, nil
}