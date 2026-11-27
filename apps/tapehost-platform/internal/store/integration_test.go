//go:build integration

package store_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"tapeout/apps/tapehost-platform/internal/auth"
	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/service"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

func testDB(t *testing.T) *store.DB {
	t.Helper()
	dsn := os.Getenv("TAPEHOST_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TAPEHOST_TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	db, err := store.Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	root, _ := filepath.Abs(filepath.Join("..", "..", "migrations"))
	if err := store.MigrateUp(ctx, db, root); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	return db
}

func TestIntegrationProjectCRUDAndAuthz(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	users := store.NewUserRepo(db)
	projects := store.NewProjectRepo(db)
	deployments := store.NewDeploymentRepo(db)

	hash, _ := auth.HashPassword("password1234")
	u1, err := users.Create(ctx, "a@example.com", hash)
	if err != nil {
		t.Fatal(err)
	}
	hash2, _ := auth.HashPassword("password1234")
	u2, err := users.Create(ctx, "b@example.com", hash2)
	if err != nil {
		t.Fatal(err)
	}

	p, err := projects.Create(ctx, u1.ID, "Site A", "site-a", nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := projects.ByID(ctx, p.ID)
	if err != nil || got.OwnerID != u1.ID {
		t.Fatal("project owner mismatch")
	}
	_, err = deployments.CreateQueued(ctx, p.ID, "public-testnet-1952", 1952)
	if err != nil {
		t.Fatal(err)
	}
	active, err := deployments.HasActiveByProject(ctx, p.ID)
	if err != nil || !active {
		t.Fatal("expected active deployment")
	}
	if err := projects.Delete(ctx, p.ID, u2.ID); err == nil {
		t.Fatal("other user should not delete")
	}
	// u2 cannot delete u1's project (authorization enforced at service layer).
	_, err = projects.ByID(ctx, p.ID)
	if err != nil {
		t.Fatal(err)
	}
	_ = u2
}

func TestIntegrationCrossUserProjectForbidden(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	users := store.NewUserRepo(db)
	projects := store.NewProjectRepo(db)
	deployments := store.NewDeploymentRepo(db)
	svc := service.NewDeploymentService(projects, deployments, store.NewUploadRepo(db), store.NewArtifactRepo(db), nil)

	hash, _ := auth.HashPassword("password1234")
	u1, _ := users.Create(ctx, "a-"+uuid.NewString()+"@example.com", hash)
	u2, _ := users.Create(ctx, "b-"+uuid.NewString()+"@example.com", hash)
	p, _ := projects.Create(ctx, u1.ID, "Owned", "owned-"+uuid.NewString()[:8], nil)

	_, err := svc.ListByProject(ctx, u2.ID, p.ID)
	if err != service.ErrForbidden {
		t.Fatalf("list: got %v", err)
	}
	_, err = svc.Create(ctx, u2.ID, p.ID, service.CreateDeploymentInput{
		NetworkProfile: "public-testnet-1952",
		ChainID:        1952,
	})
	if err != service.ErrForbidden {
		t.Fatalf("create: got %v", err)
	}
}

func TestIntegrationDeploymentTransition(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	users := store.NewUserRepo(db)
	projects := store.NewProjectRepo(db)
	deployments := store.NewDeploymentRepo(db)

	hash, _ := auth.HashPassword("password1234")
	u, _ := users.Create(ctx, uuid.NewString()+"@example.com", hash)
	p, _ := projects.Create(ctx, u.ID, "T", "t", nil)
	d, err := deployments.CreateQueued(ctx, p.ID, "local-fork", 1952)
	if err != nil {
		t.Fatal(err)
	}
	if err := deployments.TransitionStatus(ctx, d.ID, deployment.StatusQueued, deployment.StatusBuilding, nil); err != nil {
		t.Fatal(err)
	}
	phase := deployment.FailurePublish
	if err := deployments.TransitionStatus(ctx, d.ID, deployment.StatusBuilding, deployment.StatusFailed, &phase); err != nil {
		t.Fatal(err)
	}
	got, _ := deployments.ByID(ctx, d.ID)
	if got.Status != deployment.StatusFailed || got.FailurePhase == nil || *got.FailurePhase != deployment.FailurePublish {
		t.Fatalf("got %+v", got)
	}
}