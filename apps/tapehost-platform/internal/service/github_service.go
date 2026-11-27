package service

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"time"

	gh "tapeout/apps/tapehost-platform/internal/github"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

var ErrGitHubNotConfigured = errors.New("github integration not configured")

type GitHubService struct {
	projects      *store.ProjectRepo
	installations *store.GitHubInstallationRepo
	deployments   *store.DeploymentRepo
	client        *gh.Client
	appSlug       string
	stateSecret   []byte
	installURL    string
	defaultNet    string
	defaultChain  int64
}

func NewGitHubService(
	projects *store.ProjectRepo,
	installations *store.GitHubInstallationRepo,
	deployments *store.DeploymentRepo,
	client *gh.Client,
	appSlug string,
	stateSecret []byte,
	installURLBase string,
	defaultNetwork string,
	defaultChainID int64,
) *GitHubService {
	if installURLBase == "" {
		installURLBase = "https://github.com/apps"
	}
	return &GitHubService{
		projects:      projects,
		installations: installations,
		deployments:   deployments,
		client:        client,
		appSlug:       appSlug,
		stateSecret:   stateSecret,
		installURL:    strings.TrimRight(installURLBase, "/"),
		defaultNet:    defaultNetwork,
		defaultChain:  defaultChainID,
	}
}

func (s *GitHubService) Enabled() bool {
	return s.client != nil
}

func (s *GitHubService) InstallURL(userID uuid.UUID) (string, error) {
	if !s.Enabled() {
		return "", ErrGitHubNotConfigured
	}
	state, err := s.signState(userID, time.Now())
	if err != nil {
		return "", err
	}
	u := fmt.Sprintf("%s/%s/installations/new?state=%s", s.installURL, url.PathEscape(s.appSlug), url.QueryEscape(state))
	return u, nil
}

func (s *GitHubService) CompleteInstall(ctx context.Context, userID uuid.UUID, state string, installationID int64) error {
	if !s.Enabled() {
		return ErrGitHubNotConfigured
	}
	if err := s.verifyState(state, userID); err != nil {
		return ErrForbidden
	}
	return s.recordInstallation(ctx, userID, installationID)
}

// CompleteInstallFromState links an installation after GitHub Setup URL redirect (no session cookie).
func (s *GitHubService) CompleteInstallFromState(ctx context.Context, state string, installationID int64) error {
	if !s.Enabled() {
		return ErrGitHubNotConfigured
	}
	userID, err := s.userIDFromState(state)
	if err != nil {
		return ErrForbidden
	}
	return s.recordInstallation(ctx, userID, installationID)
}

func (s *GitHubService) recordInstallation(ctx context.Context, userID uuid.UUID, installationID int64) error {
	login, typ, err := s.client.GetInstallation(ctx, installationID)
	if err != nil {
		return err
	}
	_, err = s.installations.Upsert(ctx, installationID, login, typ, userID)
	return err
}

func (s *GitHubService) ListInstallations(ctx context.Context, userID uuid.UUID) ([]store.GitHubInstallation, error) {
	return s.installations.ListByUser(ctx, userID)
}

func (s *GitHubService) ListRepositories(ctx context.Context, userID uuid.UUID, installationID int64) ([]gh.Repository, error) {
	if !s.Enabled() {
		return nil, ErrGitHubNotConfigured
	}
	inst, err := s.installations.ByID(ctx, installationID)
	if err != nil {
		return nil, err
	}
	if inst.TapehostUserID != userID {
		return nil, ErrForbidden
	}
	if inst.Suspended {
		return nil, fmt.Errorf("installation suspended")
	}
	tok, err := s.client.InstallationToken(ctx, installationID)
	if err != nil {
		return nil, err
	}
	return s.client.InstallationRepositories(ctx, installationID, tok.Token)
}

type ConnectGitHubInput struct {
	InstallationID  int64
	RepoOwner       string
	RepoName        string
	RepoID          int64
	Branch          string
	RootDirectory   string
	InstallCommand  *string
	BuildCommand    *string
	OutputDirectory string
	NodeVersion     *string
	AutoDeploy      bool
	NetworkProfile  *string
	ChainID         *int64
}

func (s *GitHubService) ConnectProject(ctx context.Context, ownerID, projectID uuid.UUID, in ConnectGitHubInput) (store.Project, error) {
	if !s.Enabled() {
		return store.Project{}, ErrGitHubNotConfigured
	}
	p, err := s.projects.ByID(ctx, projectID)
	if err != nil {
		return store.Project{}, err
	}
	if p.OwnerID != ownerID {
		return store.Project{}, ErrForbidden
	}
	inst, err := s.installations.ByID(ctx, in.InstallationID)
	if err != nil {
		return store.Project{}, err
	}
	if inst.TapehostUserID != ownerID {
		return store.Project{}, ErrForbidden
	}
	repos, err := s.ListRepositories(ctx, ownerID, in.InstallationID)
	if err != nil {
		return store.Project{}, err
	}
	var found bool
	for _, r := range repos {
		if r.ID == in.RepoID && strings.EqualFold(r.Owner.Login, in.RepoOwner) && r.Name == in.RepoName {
			found = true
			break
		}
	}
	if !found {
		return store.Project{}, fmt.Errorf("repository not authorized for installation")
	}
	if strings.TrimSpace(in.Branch) == "" {
		return store.Project{}, fmt.Errorf("branch required")
	}
	net := in.NetworkProfile
	chain := in.ChainID
	if net == nil || *net == "" {
		def := s.defaultNet
		net = &def
	}
	if chain == nil || *chain == 0 {
		c := s.defaultChain
		chain = &c
	}
	return s.projects.SetGitHubConnection(ctx, projectID, ownerID, store.GitHubProjectConfig{
		InstallationID:  in.InstallationID,
		RepoOwner:       in.RepoOwner,
		RepoName:        in.RepoName,
		RepoID:          in.RepoID,
		Branch:          in.Branch,
		RootDirectory:   in.RootDirectory,
		InstallCommand:  in.InstallCommand,
		BuildCommand:    in.BuildCommand,
		OutputDirectory: in.OutputDirectory,
		NodeVersion:     in.NodeVersion,
		AutoDeploy:      in.AutoDeploy,
		NetworkProfile:  net,
		ChainID:         chain,
	})
}

func (s *GitHubService) DisconnectProject(ctx context.Context, ownerID, projectID uuid.UUID) (store.Project, error) {
	return s.projects.ClearGitHubConnection(ctx, projectID, ownerID)
}

func (s *GitHubService) RemoveInstallation(ctx context.Context, userID uuid.UUID, installationID int64) error {
	if err := s.projects.ClearInstallationsRepo(ctx, installationID); err != nil {
		return err
	}
	return s.installations.Delete(ctx, installationID, userID)
}

func (s *GitHubService) ResolveBranchHead(ctx context.Context, p store.Project) (string, error) {
	if p.GitHubRepoOwner == nil || p.GitHubRepoName == nil || p.GitHubBranch == nil {
		return "", fmt.Errorf("github repository not connected")
	}
	tok, err := s.InstallationTokenForProject(ctx, p)
	if err != nil {
		return "", err
	}
	return s.client.BranchHeadSHA(ctx, *p.GitHubRepoOwner, *p.GitHubRepoName, *p.GitHubBranch, tok.Token)
}

func (s *GitHubService) EnqueueGitHubDeployment(ctx context.Context, p store.Project, commitSHA string) (store.Deployment, error) {
	if commitSHA == "" || commitSHA == "0000000000000000000000000000000000000000" {
		return store.Deployment{}, fmt.Errorf("invalid commit")
	}
	net := s.defaultNet
	chain := s.defaultChain
	if p.DefaultNetworkProfile != nil && *p.DefaultNetworkProfile != "" {
		net = *p.DefaultNetworkProfile
	}
	if p.DefaultChainID != nil && *p.DefaultChainID != 0 {
		chain = *p.DefaultChainID
	}
	outDir := p.GitHubOutputDirectory
	if outDir == "" {
		outDir = "dist"
	}
	d, err := s.deployments.CreateWithGitHub(ctx, p.ID, net, chain, commitSHA, store.CreateWithSourceInput{
		InstallCommand:  p.GitHubInstallCommand,
		BuildCommand:    p.GitHubBuildCommand,
		OutputDirectory: outDir,
		NodeVersion:     p.GitHubNodeVersion,
	})
	if err != nil {
		return store.Deployment{}, err
	}
	_, _ = s.deployments.AddLog(ctx, d.ID, "info", fmt.Sprintf("queued from github commit %s", commitSHA[:min(7, len(commitSHA))]))
	_ = s.projects.SetGitHubLastCommit(ctx, p.ID, commitSHA)
	return d, nil
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func (s *GitHubService) signState(userID uuid.UUID, now time.Time) (string, error) {
	if len(s.stateSecret) < 16 {
		return "", fmt.Errorf("github state secret too short")
	}
	payload := fmt.Sprintf("%s:%d", userID.String(), now.Unix())
	mac := hmac.New(sha256.New, s.stateSecret)
	_, _ = mac.Write([]byte(payload))
	sig := hex.EncodeToString(mac.Sum(nil))
	raw := payload + ":" + sig
	return base64.RawURLEncoding.EncodeToString([]byte(raw)), nil
}

func (s *GitHubService) userIDFromState(state string) (uuid.UUID, error) {
	parts, err := s.parseStateParts(state)
	if err != nil {
		return uuid.Nil, err
	}
	id, err := uuid.Parse(parts[0])
	if err != nil {
		return uuid.Nil, fmt.Errorf("bad state user")
	}
	return id, nil
}

func (s *GitHubService) verifyState(state string, userID uuid.UUID) error {
	parts, err := s.parseStateParts(state)
	if err != nil {
		return err
	}
	if parts[0] != userID.String() {
		return fmt.Errorf("state user mismatch")
	}
	return nil
}

func (s *GitHubService) parseStateParts(state string) ([]string, error) {
	if len(s.stateSecret) < 16 {
		return nil, fmt.Errorf("github state secret too short")
	}
	raw, err := base64.RawURLEncoding.DecodeString(state)
	if err != nil {
		return nil, err
	}
	parts := strings.Split(string(raw), ":")
	if len(parts) != 3 {
		return nil, fmt.Errorf("bad state")
	}
	ts, err := strconv.ParseInt(parts[1], 10, 64)
	if err != nil {
		return nil, err
	}
	if time.Since(time.Unix(ts, 0)) > 30*time.Minute {
		return nil, fmt.Errorf("state expired")
	}
	mac := hmac.New(sha256.New, s.stateSecret)
	_, _ = mac.Write([]byte(parts[0] + ":" + parts[1]))
	expected := hex.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(expected), []byte(parts[2])) {
		return nil, fmt.Errorf("state signature mismatch")
	}
	return parts, nil
}

// InstallationTokenForProject resolves a short-lived clone token for the project's installation.
func (s *GitHubService) InstallationTokenForProject(ctx context.Context, p store.Project) (gh.InstallationToken, error) {
	if !s.Enabled() || p.GitHubInstallationID == nil {
		return gh.InstallationToken{}, fmt.Errorf("github not connected")
	}
	inst, err := s.installations.ByID(ctx, *p.GitHubInstallationID)
	if err != nil {
		return gh.InstallationToken{}, err
	}
	if inst.Suspended {
		return gh.InstallationToken{}, fmt.Errorf("installation suspended")
	}
	return s.client.InstallationToken(ctx, *p.GitHubInstallationID)
}