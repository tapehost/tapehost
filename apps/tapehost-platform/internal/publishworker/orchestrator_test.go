package publishworker

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"testing"
	"time"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

type mockPublisher struct {
	res publish.PublishResult
	err error
}

func (m mockPublisher) Publish(context.Context, publish.PublishRequest) (publish.PublishResult, error) {
	return m.res, m.err
}

func TestPublishWorkerLocalWhenPublishDisabled(t *testing.T) {
	if os.Getenv("TAPEHOST_TEST_DATABASE_URL") == "" {
		t.Skip("TAPEHOST_TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	db, err := store.Connect(ctx, os.Getenv("TAPEHOST_TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	dir := filepath.Join("..", "..", "migrations")
	if err := store.MigrateUp(ctx, db, dir); err != nil {
		t.Fatal(err)
	}
	deployments := store.NewDeploymentRepo(db)
	artifacts := store.NewArtifactRepo(db)
	users := store.NewUserRepo(db)
	u, err := users.Create(ctx, "loc-"+uuid.NewString()+"@example.com", "hash")
	if err != nil {
		t.Fatal(err)
	}
	projects := store.NewProjectRepo(db)
	p, err := projects.Create(ctx, u.ID, "loc-proj", "loc-proj", nil)
	if err != nil {
		t.Fatal(err)
	}
	prof := "public-testnet-1952"
	d, err := deployments.CreateQueued(ctx, p.ID, prof, 1952)
	if err != nil {
		t.Fatal(err)
	}
	if err := deployments.TransitionStatus(ctx, d.ID, deployment.StatusQueued, deployment.StatusBuilding, nil); err != nil {
		t.Fatal(err)
	}
	ref := t.TempDir()
	manifest := json.RawMessage(`{"files":[{"path":"index.html","sha256":"abc","size":3,"contentType":"text/html"}]}`)
	_, err = artifacts.Create(ctx, p.ID, d.ID, ref, manifest, 3, 1, "abc")
	if err != nil {
		t.Fatal(err)
	}
	if err := deployments.SetBuildSuccess(ctx, d.ID, "static", ref); err != nil {
		t.Fatal(err)
	}

	cfg := config.Config{PublishEnabled: false}
	orch := NewOrchestrator(slog.New(slog.NewTextHandler(io.Discard, nil)), cfg, deployments, artifacts, projects)
	orch.TickOnce(ctx)
	got, err := deployments.ByID(ctx, d.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Status != deployment.StatusReady {
		t.Fatalf("status %s", got.Status)
	}
	if got.VerificationStatus == nil || *got.VerificationStatus != "local" {
		t.Fatalf("verification %#v", got.VerificationStatus)
	}
}

func TestPublishWorkerHappyPath(t *testing.T) {
	if os.Getenv("TAPEHOST_TEST_DATABASE_URL") == "" {
		t.Skip("TAPEHOST_TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	db, err := store.Connect(ctx, os.Getenv("TAPEHOST_TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	dir := filepath.Join("..", "..", "migrations")
	if err := store.MigrateUp(ctx, db, dir); err != nil {
		t.Fatal(err)
	}
	deployments := store.NewDeploymentRepo(db)
	artifacts := store.NewArtifactRepo(db)
	projects := store.NewProjectRepo(db)
	users := store.NewUserRepo(db)
	u, err := users.Create(ctx, "pub-"+uuid.NewString()+"@example.com", "hash")
	if err != nil {
		t.Fatal(err)
	}
	p, err := projects.Create(ctx, u.ID, "pub-proj", "pub-proj", nil)
	if err != nil {
		t.Fatal(err)
	}
	prof := "public-testnet-1952"
	d, err := deployments.CreateQueued(ctx, p.ID, prof, 1952)
	if err != nil {
		t.Fatal(err)
	}
	if err := deployments.TransitionStatus(ctx, d.ID, deployment.StatusQueued, deployment.StatusBuilding, nil); err != nil {
		t.Fatal(err)
	}
	ref := t.TempDir()
	manifest := json.RawMessage(`{"files":[{"path":"index.html","sha256":"abc","size":3,"contentType":"text/html"}]}`)
	_, err = artifacts.Create(ctx, p.ID, d.ID, ref, manifest, 3, 1, "abc")
	if err != nil {
		t.Fatal(err)
	}
	fw := "static"
	if err := deployments.SetBuildSuccess(ctx, d.ID, fw, ref); err != nil {
		t.Fatal(err)
	}

	cfg := config.Config{PublishEnabled: true, RepoRoot: findRepoRoot()}
	mock := mockPublisher{res: publish.PublishResult{
		DeploymentID: d.ID.String(),
		Container:    "0x1111111111111111111111111111111111111111",
		Processor:    "0x2222222222222222222222222222222222222222",
		TokenID:      "1",
		SiteRegistry: "0x3333333333333333333333333333333333333333",
		PublishedAt:  time.Now().UTC(),
		Files:        []publish.PublishedFile{{Path: "index.html", Verified: true, Size: 3}},
	}}
	orch := NewOrchestrator(slog.New(slog.NewTextHandler(io.Discard, nil)), cfg, deployments, artifacts, projects).WithPublisher(mock)
	orch.TickOnce(ctx)
	got, err := deployments.ByID(ctx, d.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Status != deployment.StatusReady {
		t.Fatalf("status %s", got.Status)
	}
	if got.ContainerAddress == nil || *got.ContainerAddress != mock.res.Container {
		t.Fatal("container not set")
	}
}