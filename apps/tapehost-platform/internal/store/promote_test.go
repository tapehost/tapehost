//go:build integration

package store_test

import (
	"context"
	"testing"
	"time"

	"tapeout/apps/tapehost-platform/internal/auth"
	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

func TestPromoteProductionOrdering(t *testing.T) {
	db := testDB(t)
	ctx := context.Background()
	users := store.NewUserRepo(db)
	projects := store.NewProjectRepo(db)
	deployments := store.NewDeploymentRepo(db)

	hash, _ := auth.HashPassword("password1234")
	u, _ := users.Create(ctx, "promote-"+uuid.NewString()+"@example.com", hash)
	p, _ := projects.Create(ctx, u.ID, "P", "p-"+uuid.NewString()[:8], nil)

	older := insertReadyDeployment(t, db, ctx, deployments, p.ID, time.Now().Add(-2*time.Hour))
	newer := insertReadyDeployment(t, db, ctx, deployments, p.ID, time.Now().Add(-1*time.Hour))

	ok, err := projects.PromoteProductionIfNewer(ctx, p.ID, older.ID)
	if err != nil || !ok {
		t.Fatalf("first promote: ok=%v err=%v", ok, err)
	}
	ok, err = projects.PromoteProductionIfNewer(ctx, p.ID, newer.ID)
	if err != nil || !ok {
		t.Fatalf("second promote: ok=%v err=%v", ok, err)
	}
	got, _ := projects.ByID(ctx, p.ID)
	if got.ActiveProductionDeploymentID == nil || *got.ActiveProductionDeploymentID != newer.ID {
		t.Fatal("newer should be active production")
	}

	stale, err := projects.PromoteProductionIfNewer(ctx, p.ID, older.ID)
	if err != nil {
		t.Fatal(err)
	}
	if stale {
		t.Fatal("older ready deployment must not replace newer production pointer")
	}
	got, _ = projects.ByID(ctx, p.ID)
	if *got.ActiveProductionDeploymentID != newer.ID {
		t.Fatal("pointer unchanged")
	}
}

func insertReadyDeployment(t *testing.T, db *store.DB, ctx context.Context, deployments *store.DeploymentRepo, projectID uuid.UUID, at time.Time) store.Deployment {
	t.Helper()
	d, err := deployments.CreateQueued(ctx, projectID, "public-testnet-1952", 1952)
	if err != nil {
		t.Fatal(err)
	}
	if err := deployments.TransitionStatus(ctx, d.ID, deployment.StatusQueued, deployment.StatusBuilding, nil); err != nil {
		t.Fatal(err)
	}
	if err := deployments.SetBuildSuccess(ctx, d.ID, "static", t.TempDir()); err != nil {
		t.Fatal(err)
	}
	for _, step := range []struct{ from, to string }{
		{deployment.StatusValidating, deployment.StatusPublishing},
		{deployment.StatusPublishing, deployment.StatusVerifying},
	} {
		if err := deployments.TransitionStatus(ctx, d.ID, step.from, step.to, nil); err != nil {
			t.Fatal(err)
		}
	}
	if err := deployments.ApplyPublishOutcome(ctx, d.ID, deployment.StatusVerifying, store.PublishOutcome{
		Container:   "0xabc",
		Verified:    true,
		PublishedAt: at,
	}, deployment.StatusReady, nil); err != nil {
		t.Fatal(err)
	}
	_, _ = db.Pool.Exec(ctx, `UPDATE deployments SET created_at=$2 WHERE id=$1`, d.ID, at)
	return d
}