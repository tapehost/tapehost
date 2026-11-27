package service

import (
	"context"
	"errors"
	"fmt"

	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

var ErrForbidden = errors.New("forbidden")
var ErrProjectBusy = errors.New("project has active deployment")

type ProjectService struct {
	projects    *store.ProjectRepo
	deployments *store.DeploymentRepo
}

func NewProjectService(projects *store.ProjectRepo, deployments *store.DeploymentRepo) *ProjectService {
	return &ProjectService{projects: projects, deployments: deployments}
}

type CreateProjectInput struct {
	Name        string
	Description *string
}

func (s *ProjectService) Create(ctx context.Context, ownerID uuid.UUID, in CreateProjectInput) (store.Project, error) {
	name := in.Name
	if name == "" {
		return store.Project{}, fmt.Errorf("name required")
	}
	slug := Slugify(name)
	return s.projects.Create(ctx, ownerID, name, slug, in.Description)
}

func (s *ProjectService) List(ctx context.Context, ownerID uuid.UUID) ([]store.Project, error) {
	return s.projects.ListByOwner(ctx, ownerID)
}

func (s *ProjectService) Get(ctx context.Context, ownerID, projectID uuid.UUID) (store.Project, error) {
	p, err := s.projects.ByID(ctx, projectID)
	if err != nil {
		return store.Project{}, err
	}
	if p.OwnerID != ownerID {
		return store.Project{}, ErrForbidden
	}
	return p, nil
}

type UpdateProjectInput struct {
	Name        string
	Description *string
}

func (s *ProjectService) Update(ctx context.Context, ownerID, projectID uuid.UUID, in UpdateProjectInput) (store.Project, error) {
	if _, err := s.Get(ctx, ownerID, projectID); err != nil {
		return store.Project{}, err
	}
	return s.projects.Update(ctx, projectID, ownerID, in.Name, in.Description)
}

func (s *ProjectService) Delete(ctx context.Context, ownerID, projectID uuid.UUID) error {
	if _, err := s.Get(ctx, ownerID, projectID); err != nil {
		return err
	}
	active, err := s.deployments.HasActiveByProject(ctx, projectID)
	if err != nil {
		return err
	}
	if active {
		return ErrProjectBusy
	}
	return s.projects.Delete(ctx, projectID, ownerID)
}