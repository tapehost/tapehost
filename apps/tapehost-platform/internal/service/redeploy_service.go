package service

import (
	"context"
	"errors"
	"fmt"

	"tapeout/apps/tapehost-platform/internal/artifactstore"
	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

var (
	ErrNotRedeployable = errors.New("deployment is not eligible for redeploy")
	ErrArtifactMissing = errors.New("artifact storage missing or corrupt")
)

type RedeployService struct {
	projects    *store.ProjectRepo
	deployments *store.DeploymentRepo
	artifacts   *store.ArtifactRepo
	store       *artifactstore.Store
}

func NewRedeployService(projects *store.ProjectRepo, deployments *store.DeploymentRepo, artifacts *store.ArtifactRepo, store *artifactstore.Store) *RedeployService {
	return &RedeployService{projects: projects, deployments: deployments, artifacts: artifacts, store: store}
}

func (s *RedeployService) Redeploy(ctx context.Context, ownerID, sourceDeploymentID uuid.UUID, kind string) (store.Deployment, error) {
	return s.createFromArtifact(ctx, ownerID, sourceDeploymentID, kind)
}

func (s *RedeployService) Rollback(ctx context.Context, ownerID, sourceDeploymentID uuid.UUID) (store.Deployment, error) {
	return s.createFromArtifact(ctx, ownerID, sourceDeploymentID, "rollback")
}

func (s *RedeployService) createFromArtifact(ctx context.Context, ownerID, sourceID uuid.UUID, kind string) (store.Deployment, error) {
	if s.store == nil {
		return store.Deployment{}, fmt.Errorf("artifact store not configured")
	}
	src, err := s.deployments.ByID(ctx, sourceID)
	if err != nil {
		return store.Deployment{}, err
	}
	p, err := s.projects.ByID(ctx, src.ProjectID)
	if err != nil {
		return store.Deployment{}, err
	}
	if p.OwnerID != ownerID {
		return store.Deployment{}, ErrForbidden
	}
	if src.Status != deployment.StatusReady || src.VerificationStatus == nil || *src.VerificationStatus != "verified" {
		return store.Deployment{}, ErrNotRedeployable
	}
	if src.ArtifactRef == nil || *src.ArtifactRef == "" {
		return store.Deployment{}, ErrNotRedeployable
	}
	art, err := s.artifacts.ByDeployment(ctx, sourceID)
	if err != nil {
		return store.Deployment{}, ErrArtifactMissing
	}
	bundle := art.StorageRef
	if err := s.store.VerifyBundle(bundle, art.Manifest, art.ArtifactHash); err != nil {
		return store.Deployment{}, fmt.Errorf("%w: %v", ErrArtifactMissing, err)
	}
	net := ""
	if src.NetworkProfile != nil {
		net = *src.NetworkProfile
	}
	var chain int64
	if src.ChainID != nil {
		chain = *src.ChainID
	}
	if kind == "" {
		kind = "redeploy"
	}
	newDep, err := s.deployments.CreateRedeploy(ctx, src.ProjectID, store.RedeployInput{
		ParentID:     sourceID,
		Kind:         kind,
		Network:      net,
		ChainID:      chain,
		ArtifactRef:  *src.ArtifactRef,
		Framework:    src.FrameworkDetected,
		SourceKind:   src.SourceKind,
		SourceCommit: src.SourceCommitSHA,
		Install:      src.InstallCommand,
		Build:        src.BuildCommand,
		OutputDir:    src.OutputDirectory,
		Node:         src.NodeVersion,
	})
	if err != nil {
		return store.Deployment{}, err
	}
	if _, err := s.artifacts.CloneFrom(ctx, src.ProjectID, newDep.ID, art); err != nil {
		return store.Deployment{}, err
	}
	_ = s.artifacts.MarkRetained(ctx, art.ID)
	_, _ = s.deployments.AddLog(ctx, newDep.ID, "info", fmt.Sprintf("%s from deployment %s (artifact pinned)", kind, sourceID))
	return newDep, nil
}