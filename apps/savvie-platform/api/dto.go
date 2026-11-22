package api

import (
	"encoding/json"
	"time"

	"tapeout/apps/savvie-platform/internal/service"
	"tapeout/apps/savvie-platform/internal/store"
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

type projectDTO struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Description *string   `json:"description,omitempty"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

func toProjectDTO(p store.Project) projectDTO {
	return projectDTO{
		ID: p.ID.String(), Name: p.Name, Slug: p.Slug,
		Description: p.Description, CreatedAt: p.CreatedAt, UpdatedAt: p.UpdatedAt,
	}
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
	TransactionMetadata json.RawMessage `json:"transactionMetadata,omitempty"`
	CreatedAt           time.Time       `json:"createdAt"`
	StartedAt           *time.Time      `json:"startedAt,omitempty"`
	CompletedAt         *time.Time      `json:"completedAt,omitempty"`
}

func toDeploymentDTO(d store.Deployment) deploymentDTO {
	dto := deploymentDTO{
		ID: d.ID.String(), ProjectID: d.ProjectID.String(), Status: d.Status,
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

func toDeploymentViewDTO(v service.DeploymentView, viewerBase string) deploymentDTO {
	dto := toDeploymentDTO(v.Deployment)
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