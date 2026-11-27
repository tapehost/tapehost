package api

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"tapeout/apps/tapehost-platform/internal/auth"
	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/ops"
	"tapeout/apps/tapehost-platform/internal/service"

	"github.com/google/uuid"
)

type Handlers struct {
	auth        *service.AuthService
	projects    *service.ProjectService
	deployments *service.DeploymentService
	uploads     *service.UploadService
	sites       *service.SiteManifestService
	redeploy    *service.RedeployService
	cfg         config.Config
}

func NewHandlers(authSvc *service.AuthService, projects *service.ProjectService, deployments *service.DeploymentService, uploads *service.UploadService, sites *service.SiteManifestService, redeploy *service.RedeployService, cfg config.Config) *Handlers {
	return &Handlers{auth: authSvc, projects: projects, deployments: deployments, uploads: uploads, sites: sites, redeploy: redeploy, cfg: cfg}
}

func (h *Handlers) Register(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid json")
		return
	}
	if body.Email == "" || body.Password == "" {
		writeError(w, r, http.StatusBadRequest, "bad_request", "email and password are required")
		return
	}
	res, err := h.auth.Register(r.Context(), body.Email, body.Password)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	setSessionCookie(w, h.cfg, res.CookieValue)
	writeJSON(w, http.StatusCreated, map[string]any{
		"user":    toUserDTO(res.User),
		"session": sessionDTO{CSRFToken: res.Session.CSRFToken},
	})
}

func (h *Handlers) Login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid json")
		return
	}
	res, err := h.auth.Login(r.Context(), body.Email, body.Password)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	setSessionCookie(w, h.cfg, res.CookieValue)
	writeJSON(w, http.StatusOK, map[string]any{
		"user":    toUserDTO(res.User),
		"session": sessionDTO{CSRFToken: res.Session.CSRFToken},
	})
}

func (h *Handlers) Logout(w http.ResponseWriter, r *http.Request) {
	c, err := r.Cookie(sessionCookieName)
	if err == nil {
		if raw, sig, perr := auth.ParseSessionCookie(c.Value); perr == nil && auth.VerifySessionSignature(h.cfg.SessionSecret, raw, sig) {
			_ = h.auth.Logout(r.Context(), auth.HashSessionToken(raw))
		}
	}
	clearSessionCookie(w, h.cfg)
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handlers) Me(w http.ResponseWriter, r *http.Request) {
	c, err := r.Cookie(sessionCookieName)
	if err != nil {
		writeError(w, r, http.StatusUnauthorized, "unauthorized", "sign in required")
		return
	}
	raw, sig, err := auth.ParseSessionCookie(c.Value)
	if err != nil || !auth.VerifySessionSignature(h.cfg.SessionSecret, raw, sig) {
		writeError(w, r, http.StatusUnauthorized, "unauthorized", "invalid session")
		return
	}
	u, sess, err := h.auth.UserFromSession(r.Context(), auth.HashSessionToken(raw))
	if err != nil {
		writeError(w, r, http.StatusUnauthorized, "unauthorized", "session expired")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user":    toUserDTO(u),
		"session": sessionDTO{CSRFToken: sess.CSRFToken},
	})
}

func (h *Handlers) CreateProject(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name        string  `json:"name"`
		Description *string `json:"description"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid json")
		return
	}
	p, err := h.projects.Create(r.Context(), userID(r), service.CreateProjectInput{Name: body.Name, Description: body.Description})
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, toProjectDTO(p))
}

func (h *Handlers) ListProjects(w http.ResponseWriter, r *http.Request) {
	list, err := h.projects.List(r.Context(), userID(r))
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	out := make([]projectDTO, len(list))
	for i := range list {
		out[i] = toProjectDTO(list[i])
	}
	writeJSON(w, http.StatusOK, map[string]any{"projects": out})
}

func (h *Handlers) GetProject(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	p, err := h.projects.Get(r.Context(), userID(r), id)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectDTO(p))
}

func (h *Handlers) UpdateProject(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	var body struct {
		Name        string  `json:"name"`
		Description *string `json:"description"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid json")
		return
	}
	p, err := h.projects.Update(r.Context(), userID(r), id, service.UpdateProjectInput{Name: body.Name, Description: body.Description})
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectDTO(p))
}

func (h *Handlers) DeleteProject(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	if err := h.projects.Delete(r.Context(), userID(r), id); err != nil {
		mapServiceError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handlers) UploadSource(w http.ResponseWriter, r *http.Request) {
	projectID, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, h.cfg.MaxUploadBytes+1024)
	if err := r.ParseMultipartForm(h.cfg.MaxUploadBytes); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "multipart too large or invalid")
		return
	}
	file, header, err := r.FormFile("archive")
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "archive file required")
		return
	}
	defer file.Close()
	u, err := h.uploads.SaveZip(r.Context(), userID(r), projectID, header.Filename, file)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"id": u.ID.String(), "projectId": u.ProjectID.String(),
		"originalName": u.OriginalName, "sizeBytes": u.SizeBytes, "sha256": u.SHA256,
	})
}

func (h *Handlers) CreateDeployment(w http.ResponseWriter, r *http.Request) {
	projectID, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	var body struct {
		NetworkProfile  string  `json:"networkProfile"`
		ChainID         int64   `json:"chainId"`
		UploadID        *string `json:"uploadId,omitempty"`
		SourceGitHub    bool    `json:"sourceGitHub,omitempty"`
		CommitSHA       *string `json:"commitSha,omitempty"`
		InstallCommand  *string `json:"installCommand,omitempty"`
		BuildCommand    *string `json:"buildCommand,omitempty"`
		OutputDirectory *string `json:"outputDirectory,omitempty"`
		NodeVersion     *string `json:"nodeVersion,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid json")
		return
	}
	in := service.CreateDeploymentInput{
		NetworkProfile:  body.NetworkProfile,
		ChainID:         body.ChainID,
		SourceGitHub:    body.SourceGitHub,
		CommitSHA:       body.CommitSHA,
		InstallCommand:  body.InstallCommand,
		BuildCommand:    body.BuildCommand,
		OutputDirectory: body.OutputDirectory,
		NodeVersion:     body.NodeVersion,
	}
	if body.UploadID != nil {
		id, err := uuid.Parse(*body.UploadID)
		if err != nil {
			writeError(w, r, http.StatusBadRequest, "bad_request", "invalid upload id")
			return
		}
		in.UploadID = &id
	}
	d, err := h.deployments.Create(r.Context(), userID(r), projectID, in)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, toDeploymentDTO(d))
}

func (h *Handlers) ListDeployments(w http.ResponseWriter, r *http.Request) {
	projectID, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	list, err := h.deployments.ListByProject(r.Context(), userID(r), projectID)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	out := make([]deploymentDTO, len(list))
	for i := range list {
		out[i] = toDeploymentDTO(list[i])
	}
	writeJSON(w, http.StatusOK, map[string]any{"deployments": out})
}

func (h *Handlers) GetDeployment(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("deploymentID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid deployment id")
		return
	}
	view, err := h.deployments.GetView(r.Context(), userID(r), id)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toDeploymentViewDTO(view, h.cfg.TestnetViewerURL))
}

func (h *Handlers) PublicSiteManifest(w http.ResponseWriter, r *http.Request) {
	container := r.PathValue("container")
	m, err := h.sites.ByContainer(r.Context(), container)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, m)
}

func (h *Handlers) OpenSite(w http.ResponseWriter, r *http.Request) {
	container := r.PathValue("container")
	if container == "" {
		writeError(w, r, http.StatusBadRequest, "bad_request", "container required")
		return
	}
	u := h.cfg.TestnetViewerURL + "#" + container
	http.Redirect(w, r, u, http.StatusFound)
}

func (h *Handlers) Redeploy(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("deploymentID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid deployment id")
		return
	}
	if h.redeploy == nil {
		writeError(w, r, http.StatusServiceUnavailable, "unavailable", "redeploy not configured")
		return
	}
	d, err := h.redeploy.Redeploy(r.Context(), userID(r), id, "redeploy")
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, toDeploymentDTO(d))
}

func (h *Handlers) Rollback(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("deploymentID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid deployment id")
		return
	}
	var body struct {
		Confirm bool `json:"confirm"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<10)).Decode(&body); err != nil || !body.Confirm {
		writeError(w, r, http.StatusBadRequest, "bad_request", "confirm rollback with {\"confirm\":true}")
		return
	}
	if h.redeploy == nil {
		writeError(w, r, http.StatusServiceUnavailable, "unavailable", "rollback not configured")
		return
	}
	d, err := h.redeploy.Rollback(r.Context(), userID(r), id)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, toDeploymentDTO(d))
}

func (h *Handlers) DeploymentLogs(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.PathValue("deploymentID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid deployment id")
		return
	}
	logs, err := h.deployments.Logs(r.Context(), userID(r), id)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	out := make([]logDTO, len(logs))
	for i := range logs {
		out[i] = toLogDTO(logs[i])
	}
	writeJSON(w, http.StatusOK, map[string]any{"logs": out})
}

func (h *Handlers) Health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "metrics": ops.Default.Snapshot()})
}

func (h *Handlers) Ready(dbPing func() error) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := dbPing(); err != nil {
			writeError(w, r, http.StatusServiceUnavailable, "not_ready", "database unavailable")
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
	}
}

// ParsePathUUID helper for tests.
func ParsePathUUID(s string) (uuid.UUID, error) {
	if s == "" {
		return uuid.UUID{}, errors.New("empty")
	}
	return uuid.Parse(s)
}