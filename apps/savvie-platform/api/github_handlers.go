package api

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"

	gh "tapeout/apps/savvie-platform/internal/github"
	"tapeout/apps/savvie-platform/internal/service"
	"tapeout/apps/savvie-platform/internal/store"

	"github.com/google/uuid"
)

type GitHubHandlers struct {
	github         *service.GitHubService
	webhook        *service.GitHubWebhookService
	secret         string
	allowedOrigin  string
}

func NewGitHubHandlers(github *service.GitHubService, webhook *service.GitHubWebhookService, webhookSecret, allowedOrigin string) *GitHubHandlers {
	return &GitHubHandlers{github: github, webhook: webhook, secret: webhookSecret, allowedOrigin: allowedOrigin}
}

func (h *GitHubHandlers) InstallURL(w http.ResponseWriter, r *http.Request) {
	if h.github == nil || !h.github.Enabled() {
		writeError(w, r, http.StatusServiceUnavailable, "github_disabled", "GitHub integration is not configured")
		return
	}
	url, err := h.github.InstallURL(userID(r))
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"url": url})
}

func (h *GitHubHandlers) InstallCallback(w http.ResponseWriter, r *http.Request) {
	if h.github == nil || !h.github.Enabled() {
		writeError(w, r, http.StatusServiceUnavailable, "github_disabled", "GitHub integration is not configured")
		return
	}
	state := r.URL.Query().Get("state")
	idStr := r.URL.Query().Get("installation_id")
	installationID, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil || state == "" {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid installation callback")
		return
	}
	// GitHub redirects from github.com; session cookies may not be sent (cross-site). State is HMAC-bound to the user.
	if err := h.github.CompleteInstallFromState(r.Context(), state, installationID); err != nil {
		mapServiceError(w, r, err)
		return
	}
	loc := strings.TrimRight(h.allowedOrigin, "/") + "/projects?github=installed"
	http.Redirect(w, r, loc, http.StatusFound)
}

func (h *GitHubHandlers) ListInstallations(w http.ResponseWriter, r *http.Request) {
	if h.github == nil || !h.github.Enabled() {
		writeJSON(w, http.StatusOK, map[string]any{"installations": []any{}})
		return
	}
	list, err := h.github.ListInstallations(r.Context(), userID(r))
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	out := make([]map[string]any, len(list))
	for i, g := range list {
		out[i] = map[string]any{
			"installationId": g.InstallationID,
			"accountLogin":   g.AccountLogin,
			"accountType":    g.AccountType,
			"suspended":      g.Suspended,
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"installations": out})
}

func (h *GitHubHandlers) ListInstallationRepos(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("installationID"), 10, 64)
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid installation id")
		return
	}
	if h.github == nil || !h.github.Enabled() {
		writeError(w, r, http.StatusServiceUnavailable, "github_disabled", "GitHub integration is not configured")
		return
	}
	repos, err := h.github.ListRepositories(r.Context(), userID(r), id)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	out := make([]map[string]any, len(repos))
	for i, repo := range repos {
		out[i] = map[string]any{
			"id": repo.ID, "name": repo.Name, "fullName": repo.FullName,
			"owner": repo.Owner.Login, "defaultBranch": repo.DefaultBranch,
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"repositories": out})
}

func (h *GitHubHandlers) ConnectProject(w http.ResponseWriter, r *http.Request) {
	projectID, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	var body struct {
		InstallationID  int64   `json:"installationId"`
		RepoOwner       string  `json:"repoOwner"`
		RepoName        string  `json:"repoName"`
		RepoID          int64   `json:"repoId"`
		Branch          string  `json:"branch"`
		RootDirectory   string  `json:"rootDirectory"`
		InstallCommand  *string `json:"installCommand"`
		BuildCommand    *string `json:"buildCommand"`
		OutputDirectory string  `json:"outputDirectory"`
		NodeVersion     *string `json:"nodeVersion"`
		AutoDeploy      bool    `json:"autoDeploy"`
		NetworkProfile  *string `json:"networkProfile"`
		ChainID         *int64  `json:"chainId"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid json")
		return
	}
	if h.github == nil || !h.github.Enabled() {
		writeError(w, r, http.StatusServiceUnavailable, "github_disabled", "GitHub integration is not configured")
		return
	}
	p, err := h.github.ConnectProject(r.Context(), userID(r), projectID, service.ConnectGitHubInput{
		InstallationID: body.InstallationID, RepoOwner: body.RepoOwner, RepoName: body.RepoName,
		RepoID: body.RepoID, Branch: body.Branch, RootDirectory: body.RootDirectory,
		InstallCommand: body.InstallCommand, BuildCommand: body.BuildCommand,
		OutputDirectory: body.OutputDirectory, NodeVersion: body.NodeVersion, AutoDeploy: body.AutoDeploy,
		NetworkProfile: body.NetworkProfile, ChainID: body.ChainID,
	})
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectDTO(p))
}

func (h *GitHubHandlers) DisconnectProject(w http.ResponseWriter, r *http.Request) {
	projectID, err := uuid.Parse(r.PathValue("projectID"))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid project id")
		return
	}
	p, err := h.github.DisconnectProject(r.Context(), userID(r), projectID)
	if err != nil {
		mapServiceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectDTO(p))
}

func (h *GitHubHandlers) RemoveInstallation(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("installationID"), 10, 64)
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid installation id")
		return
	}
	if err := h.github.RemoveInstallation(r.Context(), userID(r), id); err != nil {
		mapServiceError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *GitHubHandlers) Webhook(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 8<<20))
	if err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", "invalid body")
		return
	}
	if err := gh.VerifyWebhookSignature(h.secret, r.Header.Get("X-Hub-Signature-256"), body); err != nil {
		writeError(w, r, http.StatusUnauthorized, "unauthorized", "invalid webhook signature")
		return
	}
	delivery := r.Header.Get("X-GitHub-Delivery")
	if delivery == "" {
		writeError(w, r, http.StatusBadRequest, "bad_request", "missing delivery id")
		return
	}
	if h.webhook == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err := h.webhook.RecordDelivery(r.Context(), delivery); err != nil {
		if err == store.ErrDuplicateDelivery {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		writeError(w, r, http.StatusInternalServerError, "internal", "delivery record failed")
		return
	}
	event := r.Header.Get("X-GitHub-Event")
	if err := h.webhook.Handle(r.Context(), event, body); err != nil {
		writeError(w, r, http.StatusBadRequest, "bad_request", err.Error())
		return
	}
	w.WriteHeader(http.StatusAccepted)
}