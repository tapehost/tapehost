package service

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/security"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

type DeploymentService struct {
	projects    *store.ProjectRepo
	deployments *store.DeploymentRepo
	uploads     *store.UploadRepo
	artifacts   *store.ArtifactRepo
	github      *GitHubService
}

func NewDeploymentService(projects *store.ProjectRepo, deployments *store.DeploymentRepo, uploads *store.UploadRepo, artifacts *store.ArtifactRepo, github *GitHubService) *DeploymentService {
	return &DeploymentService{projects: projects, deployments: deployments, uploads: uploads, artifacts: artifacts, github: github}
}

type CreateDeploymentInput struct {
	NetworkProfile  string
	ChainID         int64
	UploadID        *uuid.UUID
	SourceGitHub    bool
	CommitSHA       *string
	InstallCommand  *string
	BuildCommand    *string
	OutputDirectory *string
	NodeVersion     *string
}

type DeploymentView struct {
	store.Deployment
	ArtifactFileCount    *int
	ArtifactTotalSize    *int64
	ArtifactHash         *string
	TransactionHashes    []string
	PublishedAt          *time.Time
	IsActiveProduction bool
	ParentDeploymentID *string
}

func (s *DeploymentService) Create(ctx context.Context, ownerID, projectID uuid.UUID, in CreateDeploymentInput) (store.Deployment, error) {
	p, err := s.projects.ByID(ctx, projectID)
	if err != nil {
		return store.Deployment{}, err
	}
	if p.OwnerID != ownerID {
		return store.Deployment{}, ErrForbidden
	}
	if in.NetworkProfile == "" {
		return store.Deployment{}, fmt.Errorf("network_profile required")
	}
	if err := security.ValidateDeploymentNetwork(in.NetworkProfile, in.ChainID); err != nil {
		return store.Deployment{}, err
	}
	if in.ChainID == 0 {
		in.ChainID = security.AllowedChainID
	}
	var d store.Deployment
	if in.SourceGitHub {
		if s.github == nil || !s.github.Enabled() {
			return store.Deployment{}, fmt.Errorf("github integration disabled")
		}
		if p.GitHubRepoID == nil {
			return store.Deployment{}, fmt.Errorf("project has no github repository connection")
		}
		commit := ""
		if in.CommitSHA != nil {
			commit = *in.CommitSHA
		}
		if commit == "" {
			commit, err = s.github.ResolveBranchHead(ctx, p)
			if err != nil {
				return store.Deployment{}, err
			}
		}
		d, err = s.github.EnqueueGitHubDeployment(ctx, p, commit)
	} else if in.UploadID != nil {
		u, err := s.uploads.ByID(ctx, *in.UploadID)
		if err != nil {
			return store.Deployment{}, err
		}
		if u.ProjectID != projectID {
			return store.Deployment{}, ErrForbidden
		}
		outDir := "dist"
		if in.OutputDirectory != nil && *in.OutputDirectory != "" {
			outDir = *in.OutputDirectory
		}
		d, err = s.deployments.CreateWithSource(ctx, projectID, in.NetworkProfile, in.ChainID, store.CreateWithSourceInput{
			UploadID:        u.ID,
			InstallCommand:  in.InstallCommand,
			BuildCommand:    in.BuildCommand,
			OutputDirectory: outDir,
			NodeVersion:     in.NodeVersion,
		})
	} else {
		d, err = s.deployments.CreateQueued(ctx, projectID, in.NetworkProfile, in.ChainID)
	}
	if err != nil {
		return store.Deployment{}, err
	}
	_, _ = s.deployments.AddLog(ctx, d.ID, "info", "deployment queued")
	return d, nil
}

func (s *DeploymentService) GetView(ctx context.Context, ownerID, deploymentID uuid.UUID) (DeploymentView, error) {
	d, err := s.Get(ctx, ownerID, deploymentID)
	if err != nil {
		return DeploymentView{}, err
	}
	p, _ := s.projects.ByID(ctx, d.ProjectID)
	view := DeploymentView{Deployment: d}
	if d.ParentDeploymentID != nil {
		pid := d.ParentDeploymentID.String()
		view.ParentDeploymentID = &pid
	}
	if p.ActiveProductionDeploymentID != nil && *p.ActiveProductionDeploymentID == d.ID {
		view.IsActiveProduction = true
	}
	a, err := s.artifacts.ByDeployment(ctx, deploymentID)
	if err == nil {
		view.ArtifactFileCount = &a.FileCount
		view.ArtifactTotalSize = &a.TotalSize
		view.ArtifactHash = &a.ArtifactHash
	}
	view.TransactionHashes = publishTxHashes(d.TransactionMetadata)
	if d.PublishedAt != nil {
		view.PublishedAt = d.PublishedAt
	}
	return view, nil
}

func publishTxHashes(meta json.RawMessage) []string {
	if len(meta) == 0 {
		return nil
	}
	var doc struct {
		TransactionHashes []string `json:"transactionHashes"`
	}
	if json.Unmarshal(meta, &doc) != nil {
		return nil
	}
	return doc.TransactionHashes
}

func (s *DeploymentService) Get(ctx context.Context, ownerID, deploymentID uuid.UUID) (store.Deployment, error) {
	d, err := s.deployments.ByID(ctx, deploymentID)
	if err != nil {
		return store.Deployment{}, err
	}
	if err := s.assertProjectOwner(ctx, ownerID, d.ProjectID); err != nil {
		return store.Deployment{}, err
	}
	return d, nil
}

func (s *DeploymentService) ListByProject(ctx context.Context, ownerID, projectID uuid.UUID) ([]store.Deployment, error) {
	if _, err := s.GetProjectForOwner(ctx, ownerID, projectID); err != nil {
		return nil, err
	}
	return s.deployments.ListByProject(ctx, projectID)
}

func (s *DeploymentService) Logs(ctx context.Context, ownerID, deploymentID uuid.UUID) ([]store.DeploymentLog, error) {
	if _, err := s.Get(ctx, ownerID, deploymentID); err != nil {
		return nil, err
	}
	return s.deployments.ListLogs(ctx, deploymentID)
}

func (s *DeploymentService) GetProjectForOwner(ctx context.Context, ownerID, projectID uuid.UUID) (store.Project, error) {
	p, err := s.projects.ByID(ctx, projectID)
	if err != nil {
		return store.Project{}, err
	}
	if p.OwnerID != ownerID {
		return store.Project{}, ErrForbidden
	}
	return p, nil
}

func (s *DeploymentService) Transition(ctx context.Context, ownerID, deploymentID uuid.UUID, from, to string, failurePhase *string) error {
	if _, err := s.Get(ctx, ownerID, deploymentID); err != nil {
		return err
	}
	if !deployment.ValidStatus(to) {
		return fmt.Errorf("invalid status")
	}
	return s.deployments.TransitionStatus(ctx, deploymentID, from, to, failurePhase)
}

func (s *DeploymentService) assertProjectOwner(ctx context.Context, ownerID, projectID uuid.UUID) error {
	_, err := s.GetProjectForOwner(ctx, ownerID, projectID)
	return err
}