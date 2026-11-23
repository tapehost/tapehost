package store

import (
	"errors"

	"github.com/jackc/pgx/v5/pgconn"
)

type scannable interface {
	Scan(dest ...any) error
}

func isUniqueViolation(err error) bool {
	var pg *pgconn.PgError
	if errors.As(err, &pg) {
		return pg.Code == "23505"
	}
	return false
}