package api

import (
	"encoding/json"
	"errors"
	"net/http"

	"tapeout/apps/tapehost-platform/internal/auth"
	"tapeout/apps/tapehost-platform/internal/security"
	"tapeout/apps/tapehost-platform/internal/service"
	"tapeout/apps/tapehost-platform/internal/store"
)

type errorBody struct {
	Error   string `json:"error"`
	Code    string `json:"code,omitempty"`
	Request string `json:"requestId,omitempty"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, r *http.Request, status int, code, msg string) {
	writeJSON(w, status, errorBody{Error: msg, Code: code, Request: requestID(r)})
}

func mapServiceError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, r, http.StatusNotFound, "not_found", "resource not found")
	case errors.Is(err, store.ErrConflict):
		writeError(w, r, http.StatusConflict, "conflict", "resource already exists")
	case errors.Is(err, service.ErrNotRedeployable):
		writeError(w, r, http.StatusConflict, "not_redeployable", err.Error())
	case errors.Is(err, service.ErrArtifactMissing):
		writeError(w, r, http.StatusUnprocessableEntity, "artifact_missing", err.Error())
	case errors.Is(err, service.ErrForbidden):
		writeError(w, r, http.StatusForbidden, "forbidden", "not allowed")
	case errors.Is(err, service.ErrInvalidCredentials):
		writeError(w, r, http.StatusUnauthorized, "invalid_credentials", "invalid email or password")
	case errors.Is(err, service.ErrRegistrationClosed):
		writeError(w, r, http.StatusForbidden, "registration_closed", "registration is disabled")
	case errors.Is(err, service.ErrProjectBusy):
		writeError(w, r, http.StatusConflict, "project_busy", "project has an active deployment")
	case errors.Is(err, service.ErrInvalidArchive):
		writeError(w, r, http.StatusBadRequest, "invalid_archive", err.Error())
	case errors.Is(err, auth.ErrPasswordTooShort):
		writeError(w, r, http.StatusBadRequest, "bad_request", auth.ErrPasswordTooShort.Error())
	case errors.Is(err, service.ErrInvalidInput):
		writeError(w, r, http.StatusBadRequest, "bad_request", err.Error())
	case errors.Is(err, security.ErrMainnetDisabled), errors.Is(err, security.ErrUnsupportedNetwork), errors.Is(err, security.ErrChainIDMismatch):
		writeError(w, r, http.StatusBadRequest, "bad_request", err.Error())
	case errors.Is(err, service.ErrGitHubNotConfigured):
		writeError(w, r, http.StatusServiceUnavailable, "github_disabled", "GitHub integration is not configured")
	default:
		writeError(w, r, http.StatusInternalServerError, "internal", "internal error")
	}
}