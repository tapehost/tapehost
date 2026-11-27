package service

import (
	"context"
	"log/slog"

	gh "tapeout/apps/tapehost-platform/internal/github"
	"tapeout/apps/tapehost-platform/internal/store"
)

type GitHubWebhookService struct {
	log           *slog.Logger
	deliveries    *store.GitHubWebhookRepo
	projects      *store.ProjectRepo
	installations *store.GitHubInstallationRepo
	github        *GitHubService
}

func (s *GitHubWebhookService) RecordDelivery(ctx context.Context, deliveryID string) error {
	return s.deliveries.RecordDelivery(ctx, deliveryID)
}

func NewGitHubWebhookService(
	log *slog.Logger,
	deliveries *store.GitHubWebhookRepo,
	projects *store.ProjectRepo,
	installations *store.GitHubInstallationRepo,
	github *GitHubService,
) *GitHubWebhookService {
	return &GitHubWebhookService{
		log: log, deliveries: deliveries, projects: projects,
		installations: installations, github: github,
	}
}

func (s *GitHubWebhookService) Handle(ctx context.Context, eventType string, body []byte) error {
	switch eventType {
	case "push":
		return s.handlePush(ctx, body)
	case "installation":
		return s.handleInstallation(ctx, body)
	case "installation_repositories":
		return s.handleInstallationRepos(ctx, body)
	default:
		return nil
	}
}

func (s *GitHubWebhookService) handlePush(ctx context.Context, body []byte) error {
	ev, err := gh.ParsePushEvent(body)
	if err != nil {
		return err
	}
	if ev.Deleted || ev.After == "" || ev.After == "0000000000000000000000000000000000000000" {
		return nil
	}
	branch := gh.BranchName(ev.Ref)
	if branch == "" {
		return nil
	}
	projects, err := s.projects.ListAutoDeployByRepoBranch(ctx, ev.Repository.ID, branch)
	if err != nil {
		return err
	}
	for _, p := range projects {
		if s.github == nil || !s.github.Enabled() {
			continue
		}
		if _, err := s.github.EnqueueGitHubDeployment(ctx, p, ev.After); err != nil {
			s.log.Error("github enqueue", "project", p.ID, "err", err)
		}
	}
	return nil
}

func (s *GitHubWebhookService) handleInstallation(ctx context.Context, body []byte) error {
	ev, err := gh.ParseInstallationEvent(body)
	if err != nil {
		return err
	}
	id := ev.Installation.ID
	switch ev.Action {
	case "suspend", "suspended":
		return s.installations.SetSuspended(ctx, id, true)
	case "unsuspend", "unsuspended":
		return s.installations.SetSuspended(ctx, id, false)
	case "deleted":
		_ = s.projects.ClearInstallationsRepo(ctx, id)
		return nil
	default:
		return nil
	}
}

func (s *GitHubWebhookService) handleInstallationRepos(ctx context.Context, body []byte) error {
	ev, err := gh.ParseInstallationRepositoriesEvent(body)
	if err != nil {
		return err
	}
	if ev.Action != "removed" {
		return nil
	}
	for _, r := range ev.RepositoriesRemoved {
		if err := s.projects.ClearByRepoID(ctx, r.ID); err != nil {
			s.log.Error("clear github repo", "repo", r.ID, "err", err)
		}
	}
	return nil
}