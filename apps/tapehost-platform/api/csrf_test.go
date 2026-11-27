package api

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/store"
)

func TestCSRFRequiredOnMutate(t *testing.T) {
	cfg := config.Config{SessionSecret: []byte("01234567890123456789012345678901")}
	sa := newSessionAuth(nil, cfg)
	called := false
	h := chain(sa.middleware, sa.csrf)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))
	req := httptest.NewRequest(http.MethodPost, "/projects", nil)
	req.AddCookie(&http.Cookie{Name: sessionCookieName, Value: "bad"})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if called {
		t.Fatal("handler should not run")
	}
	if rec.Code != http.StatusUnauthorized && rec.Code != http.StatusForbidden {
		t.Fatalf("code %d", rec.Code)
	}
	_ = store.Session{}
}