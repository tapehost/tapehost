package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"tapeout/apps/tapehost-platform/api"
	"tapeout/apps/tapehost-platform/internal/artifactstore"
	"tapeout/apps/tapehost-platform/internal/buildworker"
	"tapeout/apps/tapehost-platform/internal/publishworker"
	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/service"
	"tapeout/apps/tapehost-platform/internal/store"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	cfg, err := config.Load()
	if err != nil {
		log.Error("config", "err", err)
		os.Exit(1)
	}

	ctx := context.Background()
	db, err := store.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Error("database", "err", err)
		os.Exit(1)
	}
	defer db.Close()

	migDir := cfg.MigrationsDir
	if !filepath.IsAbs(migDir) {
		migDir, err = filepath.Abs(migDir)
		if err != nil {
			log.Error("migrations path", "err", err)
			os.Exit(1)
		}
	}
	if err := store.MigrateUp(ctx, db, migDir); err != nil {
		log.Error("migrate", "err", err)
		os.Exit(1)
	}

	users := store.NewUserRepo(db)
	sessions := store.NewSessionRepo(db)
	projects := store.NewProjectRepo(db)
	deployments := store.NewDeploymentRepo(db)
	uploads := store.NewUploadRepo(db)
	artifacts := store.NewArtifactRepo(db)
	ghInstallations := store.NewGitHubInstallationRepo(db)
	ghDeliveries := store.NewGitHubWebhookRepo(db)

	if err := os.MkdirAll(cfg.DataDir, 0o750); err != nil {
		log.Error("data dir", "err", err)
		os.Exit(1)
	}

	authSvc := service.NewAuthService(users, sessions, cfg)
	projectSvc := service.NewProjectService(projects, deployments)
	uploadSvc := service.NewUploadService(projects, uploads, cfg.DataDir, cfg.MaxUploadBytes)

	ghClient, err := config.GitHubClient(cfg)
	if err != nil {
		log.Error("github client", "err", err)
		os.Exit(1)
	}
	ghSvc := service.NewGitHubService(
		projects, ghInstallations, deployments, ghClient,
		cfg.GitHubAppSlug, cfg.GitHubStateSecret, "https://github.com/apps",
		cfg.DefaultNetworkProfile, cfg.DefaultChainID,
	)
	ghWebhook := service.NewGitHubWebhookService(log, ghDeliveries, projects, ghInstallations, ghSvc)
	ghHandlers := api.NewGitHubHandlers(ghSvc, ghWebhook, cfg.GitHubWebhookSecret, cfg.AllowedOrigin)

	artifactStore, err := artifactstore.New(cfg.DataDir)
	if err != nil {
		log.Error("artifact store", "err", err)
		os.Exit(1)
	}
	redeploySvc := service.NewRedeployService(projects, deployments, artifacts, artifactStore)

	deploymentSvc := service.NewDeploymentService(projects, deployments, uploads, artifacts, ghSvc)
	siteSvc := service.NewSiteManifestService(deployments, artifacts)

	workerCtx, workerStop := context.WithCancel(ctx)
	defer workerStop()
	go buildworker.NewOrchestrator(log, cfg, deployments, uploads, artifacts, projects, ghSvc).Run(workerCtx)
	go publishworker.NewOrchestrator(log, cfg, deployments, artifacts, projects).Run(workerCtx)

	srv := api.NewServer(log, cfg, db, authSvc, projectSvc, deploymentSvc, uploadSvc, siteSvc, redeploySvc, ghHandlers)
	httpSrv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Info("tapehost-api listening", "addr", cfg.HTTPAddr)
		if cfg.GitHubAppID > 0 && cfg.GitHubAppSlug != "" {
			log.Info("github app", "setupCallbackURL", cfg.GitHubInstallCallbackURL(),
				"hint", "Set this URL as the GitHub App Setup URL (API port, not Vite unless pnpm dev stays up)")
		}
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Error("listen", "err", err)
			os.Exit(1)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()
	if err := httpSrv.Shutdown(shutdownCtx); err != nil {
		log.Error("shutdown", "err", err)
	}
	fmt.Println("tapehost-api stopped")
}