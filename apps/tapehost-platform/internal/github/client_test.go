package github

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestInstallationTokenMock(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/app/installations/1/access_tokens" {
			http.NotFound(w, r)
			return
		}
		if r.Header.Get("Authorization") == "" {
			t.Fatal("missing auth")
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"token": "ghs_mocktoken1234567890", "expires_at": "2099-01-01T00:00:00Z"})
	}))
	defer srv.Close()

	c := &Client{
		App:     AppCredentials{AppID: 1, PrivateKey: key},
		HTTP:    srv.Client(),
		APIBase: srv.URL,
	}
	tok, err := c.InstallationToken(context.Background(), 1)
	if err != nil {
		t.Fatal(err)
	}
	if tok.Token != "ghs_mocktoken1234567890" {
		t.Fatalf("token %q", tok.Token)
	}
}