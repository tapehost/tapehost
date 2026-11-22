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
}

type Artifact struct {
	ID           uuid.UUID
	ProjectID    uuid.UUID
	DeploymentID uuid.UUID
	StorageRef   string
	Manifest     json.RawMessage
	TotalSize    int64
	FileCount    int
	ArtifactHash string
	CreatedAt    time.Time
}

type DeploymentLog struct {
	ID           uuid.UUID
	DeploymentID uuid.UUID
	LoggedAt     time.Time
	Level        string
	Message      string
}