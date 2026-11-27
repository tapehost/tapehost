package store

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgconn"
)

type GitHubWebhookRepo struct {
	db *DB
}

func NewGitHubWebhookRepo(db *DB) *GitHubWebhookRepo {
	return &GitHubWebhookRepo{db: db}
}

var ErrDuplicateDelivery = errors.New("duplicate webhook delivery")

// RecordDelivery inserts a delivery id; returns ErrDuplicateDelivery if seen before.
func (r *GitHubWebhookRepo) RecordDelivery(ctx context.Context, deliveryID string) error {
	_, err := r.db.Pool.Exec(ctx, `
		INSERT INTO github_webhook_deliveries (delivery_id) VALUES ($1)`, deliveryID)
	if err != nil {
		var pg *pgconn.PgError
		if errors.As(err, &pg) && pg.Code == "23505" {
			return ErrDuplicateDelivery
		}
		return err
	}
	return nil
}