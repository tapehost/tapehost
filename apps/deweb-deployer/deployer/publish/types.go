package publish

import "time"

// NetworkProfile identifies distinct publishing environments (same chain ID ≠ same contracts).
type NetworkProfile string

const (
	// ProfileLocalFork is Anvil chain 1952 forked from X Layer mainnet (TapeKit pins).
	ProfileLocalFork NetworkProfile = "local-fork"
	// ProfilePublicTestnet1952 is public X Layer testnet with the practice harness contracts.
	ProfilePublicTestnet1952 NetworkProfile = "public-testnet-1952"
)

// ContainerPolicy describes how a container is chosen for a deployment.
type ContainerPolicy string

const (
	// ContainerNewPerDeployment mints/opens a fresh container (public testnet hosting default).
	ContainerNewPerDeployment ContainerPolicy = "new-per-deployment"
	// ContainerReuseFixedCircuit reuses processor+token on a local fork (legacy proof only).
	ContainerReuseFixedCircuit ContainerPolicy = "reuse-fixed-circuit"
)

// PublishRequest is the hosting-oriented entry point for on-chain site publication.
type PublishRequest struct {
	Profile        NetworkProfile
	ArtifactDir    string
	DeploymentID   string
	FallbackPath   string
	ContainerPolicy ContainerPolicy

	// Local fork (ProfileLocalFork + ContainerReuseFixedCircuit).
	Processor   string
	TokenID     string
	OpenFeeWei  string
	RPC         string
	FoundryBin  string

	// Public testnet (ProfilePublicTestnet1952).
	PrivateKey string
	RepoRoot   string

	// Legacy proof compatibility: never set true for multi-tenant hosting.
	PatchViewerDefaults bool

	// Chain overrides RPC for tests; hosting callers leave this nil.
	chain ChainClient `json:"-"`
}

// PublishedFile describes one artifact written to SiteRegistry.
type PublishedFile struct {
	Path        string `json:"path"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
	SHA256      string `json:"sha256"`
	Verified    bool   `json:"verified"`
	TxHash      string `json:"txHash,omitempty"`
	PublishErr  string `json:"error,omitempty"`
}

// PublishResult is the structured outcome for Savvie's control plane.
type PublishResult struct {
	DeploymentID   string          `json:"deploymentId"`
	Profile        NetworkProfile  `json:"profile"`
	ChainID        uint64          `json:"chainId"`
	Processor      string          `json:"processor"`
	TokenID        string          `json:"tokenId"`
	Container      string          `json:"container"`
	SiteRegistry   string          `json:"siteRegistry"`
	Opener         string          `json:"opener,omitempty"`
	PublishedAt    time.Time       `json:"publishedAt"`
	Files          []PublishedFile `json:"files"`
	TransactionHashes []string     `json:"transactionHashes,omitempty"`
	PartialFailure bool            `json:"partialFailure"`
}