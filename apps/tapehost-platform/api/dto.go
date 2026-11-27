package api

import (
	"encoding/json"
	"time"

	"tapeout/apps/tapehost-platform/internal/service"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

type userDTO struct {
	ID        string    `json:"id"`
	Email     string    `json:"email"`
	CreatedAt time.Time `json:"createdAt"`
}

func toUserDTO(u store.User) userDTO {
	return userDTO{ID: u.ID.String(), Email: u.Email, CreatedAt: u.CreatedAt}
}

type sessionDTO struct {
	CSRFToken string `json:"csrfToken"`
}

type projectGitHubDTO struct {
	InstallationID  *int64  `json:"installationId,omitempty"`
	RepoOwner       *string `json:"repoOwner,omitempty"`
	RepoName        *string `json:"repoName,omitempty"`
	RepoID          *int64  `json:"repoId,omitempty"`
	Branch          *string `json:"branch,omitempty"`
	RootDirectory   string  `json:"rootDirectory"`
	InstallCommand  *string `json:"installCommand,omitempty"`
	BuildCommand    *string `json:"buildCommand,omitempty"`
	OutputDirectory string  `json:"outputDirectory"`
	NodeVersion     *string `json:"nodeVersion,omitempty"`
	AutoDeploy      bool    `json:"autoDeploy"`
	LastCommitSHA   *string `json:"lastCommitSha,omitempty"`
}

type projectDTO struct {
	ID          string            `json:"id"`
	Name        string            `json:"name"`
	Slug        string            `json:"slug"`
	Description *string           `json:"description,omitempty"`
	GitHub      *projectGitHubDTO `json:"github,omitempty"`
	ActiveProductionDeploymentID *string   `json:"activeProductionDeploymentId,omitempty"`
	CreatedAt                    time.Time `json:"createdAt"`
	UpdatedAt                    time.Time `json:"updatedAt"`
}

func toProjectDTO(p store.Project) projectDTO {
	dto := projectDTO{
		ID: p.ID.String(), Name: p.Name, Slug: p.Slug,
		Description: p.Description, CreatedAt: p.CreatedAt, UpdatedAt: p.UpdatedAt,
	}
	if p.ActiveProductionDeploymentID != nil {
		s := p.ActiveProductionDeploymentID.String()
		dto.ActiveProductionDeploymentID = &s
	}
	if p.GitHubRepoID != nil {
		dto.GitHub = &projectGitHubDTO{
			InstallationID: p.GitHubInstallationID,
			RepoOwner:      p.GitHubRepoOwner,
			RepoName:       p.GitHubRepoName,
			RepoID:         p.GitHubRepoID,
			Branch:         p.GitHubBranch,
			RootDirectory:  p.GitHubRootDirectory,
			InstallCommand: p.GitHubInstallCommand,
			BuildCommand:   p.GitHubBuildCommand,
			OutputDirectory: p.GitHubOutputDirectory,
			NodeVersion:    p.GitHubNodeVersion,
			AutoDeploy:     p.GitHubAutoDeploy,
			LastCommitSHA:  p.GitHubLastCommitSHA,
		}
	}
	return dto
}

type deploymentDTO struct {
	ID                  string          `json:"id"`
	ProjectID           string          `json:"projectId"`
	Status              string          `json:"status"`
	FailurePhase        *string         `json:"failurePhase,omitempty"`
	NetworkProfile      *string         `json:"networkProfile,omitempty"`
	ChainID             *int64          `json:"chainId,omitempty"`
	ProcessorAddress    *string         `json:"processorAddress,omitempty"`
	TokenID             *string         `json:"tokenId,omitempty"`
	ContainerAddress    *string         `json:"containerAddress,omitempty"`
	RegistryAddress     *string         `json:"registryAddress,omitempty"`
	ArtifactRef         *string         `json:"artifactRef,omitempty"`
	FrameworkDetected   *string         `json:"frameworkDetected,omitempty"`
	OutputDirectory     *string         `json:"outputDirectory,omitempty"`
	ArtifactFileCount   *int            `json:"artifactFileCount,omitempty"`
	ArtifactTotalSize   *int64          `json:"artifactTotalSize,omitempty"`
	ArtifactHash        *string         `json:"artifactHash,omitempty"`
	VerificationStatus  *string         `json:"verificationStatus,omitempty"`
	PublishedAt         *time.Time      `json:"publishedAt,omitempty"`
	TransactionHashes   []string        `json:"transactionHashes,omitempty"`
	OpenSiteURL         *string         `json:"openSiteUrl,omitempty"`
	SourceKind          string          `json:"sourceKind"`
	SourceCommitSHA     *string         `json:"sourceCommitSha,omitempty"`
	DeploymentKind      string          `json:"deploymentKind"`
	ParentDeploymentID  *string         `json:"parentDeploymentId,omitempty"`
	IsActiveProduction  bool            `json:"isActiveProduction"`
	TransactionMetadata json.RawMessage `json:"transactionMetadata,omitempty"`
	CreatedAt           time.Time       `json:"createdAt"`
	StartedAt           *time.Time      `json:"startedAt,omitempty"`
	CompletedAt         *time.Time      `json:"completedAt,omitempty"`
}

func toDeploymentDTO(d store.Deployment) deploymentDTO {
	dto := deploymentDTO{
		ID: d.ID.String(), ProjectID: d.ProjectID.String(), Status: d.Status,
		SourceKind: d.SourceKind, SourceCommitSHA: d.SourceCommitSHA,
		DeploymentKind:     deploymentKind(d.DeploymentKind),
		ParentDeploymentID: ptrUUID(d.ParentDeploymentID),
		FailurePhase: d.FailurePhase, NetworkProfile: d.NetworkProfile, ChainID: d.ChainID,
		ProcessorAddress: d.ProcessorAddress, TokenID: d.TokenID,
		ContainerAddress: d.ContainerAddress, RegistryAddress: d.RegistryAddress,
		ArtifactRef: d.ArtifactRef, FrameworkDetected: d.FrameworkDetected,
		VerificationStatus: d.VerificationStatus, PublishedAt: d.PublishedAt,
		TransactionMetadata: d.TransactionMetadata,
		CreatedAt: d.CreatedAt, StartedAt: d.StartedAt, CompletedAt: d.CompletedAt,
	}
	if d.OutputDirectory != "" {
		dto.OutputDirectory = &d.OutputDirectory
	}
	return dto
}

func deploymentKind(k string) string {
	if k == "" {
		return "build"
	}
	return k
}

func ptrUUID(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func toDeploymentViewDTO(v service.DeploymentView, viewerBase string) deploymentDTO {
	dto := toDeploymentDTO(v.Deployment)
	dto.ParentDeploymentID = v.ParentDeploymentID
	dto.IsActiveProduction = v.IsActiveProduction
	dto.ArtifactFileCount = v.ArtifactFileCount
	dto.ArtifactTotalSize = v.ArtifactTotalSize
	dto.ArtifactHash = v.ArtifactHash
	dto.VerificationStatus = v.Deployment.VerificationStatus
	if v.PublishedAt != nil {
		dto.PublishedAt = v.PublishedAt
	}
	dto.TransactionHashes = v.TransactionHashes
	if v.Deployment.ContainerAddress != nil && viewerBase != "" {
		u := viewerBase + "#" + *v.Deployment.ContainerAddress
		dto.OpenSiteURL = &u
	}
	return dto
}

type logDTO struct {
	ID        string    `json:"id"`
	Timestamp time.Time `json:"timestamp"`
	Level     string    `json:"level"`
	Message   string    `json:"message"`
}

func toLogDTO(l store.DeploymentLog) logDTO {
	return logDTO{ID: l.ID.String(), Timestamp: l.LoggedAt, Level: l.Level, Message: l.Message}
}