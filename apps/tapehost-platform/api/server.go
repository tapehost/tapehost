package api

import (
	"context"
	"log/slog"
	"net/http"

	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/service"
	"tapeout/apps/tapehost-platform/internal/store"
)

// Server exposes the Tapehost HTTP API using net/http ServeMux (Go 1.22+).
// No third-party router: path patterns and middleware chains stay explicit and small.
type Server struct {
	log     *slog.Logger
	cfg     config.Config
	handler http.Handler
}

func NewServer(log *slog.Logger, cfg config.Config, db *store.DB,
	authSvc *service.AuthService, projects *service.ProjectService, deployments *service.DeploymentService,
	uploads *service.UploadService, sites *service.SiteManifestService,
	redeploy *service.RedeployService,
	ghHandlers *GitHubHandlers) *Server {
	h := NewHandlers(authSvc, projects, deployments, uploads, sites, redeploy, cfg)
	sa := newSessionAuth(authSvc, cfg)
	limit := NewAuthRateLimiter(cfg.RateLimitAuthPerM)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", h.Health)
	mux.HandleFunc("GET /readyz", h.Ready(func() error { return db.Ping(context.Background()) }))

	v1 := http.NewServeMux()
	v1.Handle("POST /auth/register", limit.middleware(http.HandlerFunc(h.Register)))
	v1.Handle("POST /auth/login", limit.middleware(http.HandlerFunc(h.Login)))
	v1.Handle("POST /auth/logout", chain(sa.middleware, sa.csrf)(http.HandlerFunc(h.Logout)))
	v1.HandleFunc("GET /auth/me", h.Me)

	needAuth := sa.middleware
	needMutate := chain(sa.middleware, sa.csrf)

	v1.Handle("POST /projects", needMutate(http.HandlerFunc(h.CreateProject)))
	v1.Handle("GET /projects", needAuth(http.HandlerFunc(h.ListProjects)))
	v1.Handle("GET /projects/{projectID}", needAuth(http.HandlerFunc(h.GetProject)))
	v1.Handle("PATCH /projects/{projectID}", needMutate(http.HandlerFunc(h.UpdateProject)))
	v1.Handle("DELETE /projects/{projectID}", needMutate(http.HandlerFunc(h.DeleteProject)))

	v1.Handle("POST /projects/{projectID}/uploads", needMutate(http.HandlerFunc(h.UploadSource)))
	v1.Handle("POST /projects/{projectID}/deployments", needMutate(http.HandlerFunc(h.CreateDeployment)))
	v1.Handle("GET /projects/{projectID}/deployments", needAuth(http.HandlerFunc(h.ListDeployments)))
	v1.Handle("GET /deployments/{deploymentID}", needAuth(http.HandlerFunc(h.GetDeployment)))
	v1.Handle("GET /deployments/{deploymentID}/logs", needAuth(http.HandlerFunc(h.DeploymentLogs)))
	v1.Handle("POST /deployments/{deploymentID}/redeploy", needMutate(http.HandlerFunc(h.Redeploy)))
	v1.Handle("POST /deployments/{deploymentID}/rollback", needMutate(http.HandlerFunc(h.Rollback)))
	v1.HandleFunc("GET /public/sites/{container}/manifest", h.PublicSiteManifest)

	if ghHandlers != nil {
		v1.Handle("GET /github/install", needAuth(http.HandlerFunc(ghHandlers.InstallURL)))
		v1.HandleFunc("GET /github/installations/callback", ghHandlers.InstallCallback)
		v1.Handle("GET /github/installations", needAuth(http.HandlerFunc(ghHandlers.ListInstallations)))
		v1.Handle("GET /github/installations/{installationID}/repositories", needAuth(http.HandlerFunc(ghHandlers.ListInstallationRepos)))
		v1.Handle("DELETE /github/installations/{installationID}", needMutate(http.HandlerFunc(ghHandlers.RemoveInstallation)))
		v1.Handle("PUT /projects/{projectID}/github", needMutate(http.HandlerFunc(ghHandlers.ConnectProject)))
		v1.Handle("DELETE /projects/{projectID}/github", needMutate(http.HandlerFunc(ghHandlers.DisconnectProject)))
	}
	mux.HandleFunc("POST /api/v1/github/webhook", func(w http.ResponseWriter, r *http.Request) {
		if ghHandlers != nil {
			ghHandlers.Webhook(w, r)
			return
		}
		w.WriteHeader(http.StatusServiceUnavailable)
	})

	mux.Handle("/api/v1/", http.StripPrefix("/api/v1", v1))
	mux.HandleFunc("GET /open/{container}", h.OpenSite)

	handler := withCORS(cfg)(withRecover(log)(withLogging(log)(withRequestID(mux))))

	return &Server{log: log, cfg: cfg, handler: handler}
}

func (s *Server) Handler() http.Handler { return s.handler }

func chain(mw ...func(http.Handler) http.Handler) func(http.Handler) http.Handler {
	return func(final http.Handler) http.Handler {
		h := final
		for i := len(mw) - 1; i >= 0; i-- {
			h = mw[i](h)
		}
		return h
	}
}