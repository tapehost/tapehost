package store

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID           uuid.UUID
	Email        string
	PasswordHash string
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

type Session struct {
	ID        uuid.UUID
	UserID    uuid.UUID
	TokenHash []byte
	CSRFToken string
	ExpiresAt time.Time
	CreatedAt time.Time
}

type Project struct {
	ID          uuid.UUID
	OwnerID     uuid.UUID
	Name        string
	Slug        string
	Description *string
	CreatedAt   time.Time
	UpdatedAt   time.Time

	GitHubInstallationID  *int64
	GitHubRepoOwner       *string
	GitHubRepoName        *string
	GitHubRepoID          *int64
	GitHubBranch          *string
	GitHubRootDirectory   string
	GitHubInstallCommand  *string
	GitHubBuildCommand    *string
	GitHubOutputDirectory string
	GitHubNodeVersion     *string
	GitHubAutoDeploy      bool
	GitHubLastCommitSHA   *string
	DefaultNetworkProfile          *string
	DefaultChainID                   *int64
	ActiveProductionDeploymentID     *uuid.UUID
}

type GitHubInstallation struct {
	InstallationID int64
	AccountLogin   string
	AccountType    string
	TapehostUserID   uuid.UUID
	Suspended      bool
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

type Deployment struct {
	ID                   uuid.UUID
	ProjectID            uuid.UUID
	Status               string
	FailurePhase         *string
	NetworkProfile       *string
	ChainID              *int64
	ProcessorAddress     *string
	TokenID              *string
	ContainerAddress     *string
	RegistryAddress      *string
	ArtifactRef          *string
	SourceKind           string
	SourceCommitSHA      *string
	SourceUploadID       *uuid.UUID
	InstallCommand       *string
	BuildCommand         *string
	OutputDirectory      string
	FrameworkDetected    *string
	NodeVersion          *string
	VerificationStatus   *string
	PublishedAt          *time.Time
	TransactionMetadata  json.RawMessage
	CreatedAt            time.Time
	StartedAt            *time.Time
	CompletedAt          *time.Time
	ParentDeploymentID   *uuid.UUID
	DeploymentKind     string
}

type Artifact struct {
	ID           uuid.UUID
	ProjectID    uuid.UUID
	DeploymentID uuid.UUID
	StorageRef   string
	Manifest     json.RawMessage
	TotalSize    int64
	FileCount    int
	ArtifactHash     string
	SourceArtifactID *uuid.UUID
	Retained         bool
	RetentionExpires *time.Time
	CreatedAt        time.Time
}

type DeploymentLog struct {
	ID           uuid.UUID
	DeploymentID uuid.UUID
	LoggedAt     time.Time
	Level        string
	Message      string
}