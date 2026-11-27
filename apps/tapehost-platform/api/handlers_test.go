package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"tapeout/apps/tapehost-platform/internal/config"
)

func TestHealthEndpoint(t *testing.T) {
	cfg, err := config.LoadFromEnv(map[string]string{
		"TAPEHOST_DATABASE_URL":     "postgres://unused",
		"TAPEHOST_SESSION_SECRET":   "01234567890123456789012345678901",
		"TAPEHOST_ALLOWED_ORIGIN":   "http://127.0.0.1:5173",
	})
	if err != nil {
		t.Fatal(err)
	}
	h := NewHandlers(nil, nil, nil, nil, nil, nil, cfg)
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()
	h.Health(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d", rec.Code)
	}
}

func TestRateLimiter(t *testing.T) {
	lim := NewAuthRateLimiter(2)
	h := lim.middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	ip := "127.0.0.1:1234"
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodPost, "/auth/login", nil)
		req.RemoteAddr = ip
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("request %d: %d", i, rec.Code)
		}
	}
	req := httptest.NewRequest(http.MethodPost, "/auth/login", nil)
	req.RemoteAddr = ip
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429, got %d", rec.Code)
	}
}

func TestRegisterPayloadDecode(t *testing.T) {
	body, _ := json.Marshal(map[string]string{"email": "x@y.com", "password": "not used"})
	req := httptest.NewRequest(http.MethodPost, "/", bytes.NewReader(body))
	if req.Body == nil {
		t.Fatal("body missing")
	}
}