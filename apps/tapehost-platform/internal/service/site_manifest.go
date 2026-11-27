package service

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/store"
)

type SiteManifestService struct {
	deployments *store.DeploymentRepo
	artifacts   *store.ArtifactRepo
}

func NewSiteManifestService(deployments *store.DeploymentRepo, artifacts *store.ArtifactRepo) *SiteManifestService {
	return &SiteManifestService{deployments: deployments, artifacts: artifacts}
}

type PublicSiteManifest struct {
	DeploymentID  string              `json:"deploymentId"`
	ProjectID     string              `json:"projectId"`
	Container     string              `json:"container"`
	ChainID       int64               `json:"chainId"`
	NetworkProfile string             `json:"networkProfile"`
	FallbackPath  string              `json:"fallbackPath"`
	Files         []manifestFileEntry `json:"files"`
}

type manifestFileEntry struct {
	Path        string `json:"path"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
	SHA256      string `json:"sha256"`
}

func (s *SiteManifestService) ByContainer(ctx context.Context, container string) (PublicSiteManifest, error) {
	container = strings.TrimSpace(container)
	if !strings.HasPrefix(strings.ToLower(container), "0x") || len(container) != 42 {
		return PublicSiteManifest{}, fmt.Errorf("invalid container address")
	}
	d, err := s.deployments.ByContainerAddress(ctx, container)
	if err != nil {
		return PublicSiteManifest{}, err
	}
	if d.Status != deployment.StatusReady {
		return PublicSiteManifest{}, store.ErrNotFound
	}
	if d.ContainerAddress == nil || !strings.EqualFold(*d.ContainerAddress, container) {
		return PublicSiteManifest{}, store.ErrNotFound
	}
	art, err := s.artifacts.ByDeployment(ctx, d.ID)
	if err != nil {
		return PublicSiteManifest{}, err
	}
	var built struct {
		Files []manifestFileEntry `json:"files"`
	}
	if err := json.Unmarshal(art.Manifest, &built); err != nil {
		return PublicSiteManifest{}, err
	}
	fallback := fallbackFromArtifactFiles(built.Files)
	chainID := int64(0)
	if d.ChainID != nil {
		chainID = *d.ChainID
	}
	profile := ""
	if d.NetworkProfile != nil {
		profile = *d.NetworkProfile
	}
	return PublicSiteManifest{
		DeploymentID:   d.ID.String(),
		ProjectID:      d.ProjectID.String(),
		Container:      *d.ContainerAddress,
		ChainID:        chainID,
		NetworkProfile: profile,
		FallbackPath:   fallback,
		Files:          built.Files,
	}, nil
}

func fallbackFromArtifactFiles(files []manifestFileEntry) string {
	for _, f := range files {
		if strings.EqualFold(f.Path, "index.html") {
			return f.Path
		}
	}
	if len(files) > 0 {
		return files[0].Path
	}
	return "index.html"
}