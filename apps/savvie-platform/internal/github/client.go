package github

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// HTTPDoer is implemented by *http.Client and test mocks.
type HTTPDoer interface {
	Do(req *http.Request) (*http.Response, error)
}

type Client struct {
	App        AppCredentials
	HTTP       HTTPDoer
	APIBase    string
}

func NewClient(app AppCredentials) *Client {
	return &Client{
		App:     app,
		HTTP:    &http.Client{Timeout: 30 * time.Second},
		APIBase: "https://api.github.com",
	}
}

type InstallationToken struct {
	Token     string
	ExpiresAt time.Time
}

func (c *Client) InstallationToken(ctx context.Context, installationID int64) (InstallationToken, error) {
	jwt, err := AppJWT(c.App.AppID, c.App.PrivateKey)
	if err != nil {
		return InstallationToken{}, err
	}
	url := fmt.Sprintf("%s/app/installations/%d/access_tokens", c.APIBase, installationID)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, nil)
	if err != nil {
		return InstallationToken{}, err
	}
	req.Header.Set("Authorization", "Bearer "+jwt)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	res, err := c.HTTP.Do(req)
	if err != nil {
		return InstallationToken{}, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return InstallationToken{}, fmt.Errorf("github token: %s: %s", res.Status, RedactSecrets(string(body)))
	}
	var doc struct {
		Token     string    `json:"token"`
		ExpiresAt time.Time `json:"expires_at"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return InstallationToken{}, err
	}
	if doc.Token == "" {
		return InstallationToken{}, fmt.Errorf("github token: empty response")
	}
	return InstallationToken{Token: doc.Token, ExpiresAt: doc.ExpiresAt}, nil
}

type Repository struct {
	ID      int64  `json:"id"`
	Name    string `json:"name"`
	FullName string `json:"full_name"`
	Private bool   `json:"private"`
	Owner   struct {
		Login string `json:"login"`
	} `json:"owner"`
	DefaultBranch string `json:"default_branch"`
}

func (c *Client) InstallationRepositories(ctx context.Context, installationID int64, token string) ([]Repository, error) {
	var all []Repository
	page := 1
	for page <= 20 {
		url := fmt.Sprintf("%s/installation/repositories?per_page=100&page=%d", c.APIBase, page)
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Accept", "application/vnd.github+json")
		req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
		res, err := c.HTTP.Do(req)
		if err != nil {
			return nil, err
		}
		body, _ := io.ReadAll(io.LimitReader(res.Body, 4<<20))
		res.Body.Close()
		if res.StatusCode < 200 || res.StatusCode >= 300 {
			return nil, fmt.Errorf("github repos: %s: %s", res.Status, RedactSecrets(string(body)))
		}
		var doc struct {
			Repositories []Repository `json:"repositories"`
		}
		if err := json.Unmarshal(body, &doc); err != nil {
			return nil, err
		}
		all = append(all, doc.Repositories...)
		if len(doc.Repositories) < 100 {
			break
		}
		page++
	}
	return all, nil
}

func (c *Client) GetInstallation(ctx context.Context, installationID int64) (accountLogin, accountType string, err error) {
	jwt, err := AppJWT(c.App.AppID, c.App.PrivateKey)
	if err != nil {
		return "", "", err
	}
	url := fmt.Sprintf("%s/app/installations/%d", c.APIBase, installationID)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Authorization", "Bearer "+jwt)
	req.Header.Set("Accept", "application/vnd.github+json")
	res, err := c.HTTP.Do(req)
	if err != nil {
		return "", "", err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode == http.StatusNotFound {
		return "", "", fmt.Errorf("github installation not found")
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return "", "", fmt.Errorf("github installation: %s", res.Status)
	}
	var doc struct {
		Account struct {
			Login string `json:"login"`
			Type  string `json:"type"`
		} `json:"account"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return "", "", err
	}
	return doc.Account.Login, doc.Account.Type, nil
}

// PostJSON helper for tests.
func PostJSON(ctx context.Context, client HTTPDoer, url, bearer string, payload any) ([]byte, int, error) {
	b, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(b))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Authorization", "Bearer "+bearer)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/vnd.github+json")
	res, err := client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	return body, res.StatusCode, nil
}

// RepositoryCloneURL returns a credential-free HTTPS clone URL.
func (c *Client) BranchHeadSHA(ctx context.Context, owner, repo, branch, token string) (string, error) {
	url := fmt.Sprintf("%s/repos/%s/%s/commits/%s", c.APIBase, owner, repo, branch)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/vnd.github+json")
	res, err := c.HTTP.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return "", fmt.Errorf("github branch head: %s", res.Status)
	}
	var doc struct {
		SHA string `json:"sha"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return "", err
	}
	if doc.SHA == "" {
		return "", fmt.Errorf("empty branch head")
	}
	return doc.SHA, nil
}

func RepositoryCloneURL(owner, name string) string {
	owner = strings.TrimSpace(owner)
	name = strings.TrimSpace(name)
	return fmt.Sprintf("https://github.com/%s/%s.git", owner, name)
}