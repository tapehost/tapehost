package publish

import "time"

// NetworkProfile identifies distinct publishing environments (same chain ID ≠ same contracts).
type NetworkProfile string

const (
	// ProfileLocalFork is Anvil chain 1952 forked from X Layer mainnet (TapeKit pins).
	ProfileLocalFork NetworkProfile = "local-fork"
	// ProfilePublicTestnet1952 is public X Layer testnet with the practice harness contracts.
	ProfilePublicTestnet1952 NetworkProfile = "public-testnet-1952"
	// ProfileOperatorDelegatedFork reuses a customer container; txs signed by per-customer operator EOA.
	ProfileOperatorDelegatedFork NetworkProfile = "operator-delegated-fork"
	// ProfileOperatorTestnet1952 is public X Layer testnet; mint/open/update via customer operator EOA.
	ProfileOperatorTestnet1952 NetworkProfile = "operator-testnet-1952"
	// ProfileOperatorMainnetFork is local Anvil chain 196 (--optimism) forked from X Layer mainnet; operator-signed publishes.
	ProfileOperatorMainnetFork NetworkProfile = "operator-mainnet-fork"
)

// ContainerPolicy describes how a container is chosen for a deployment.
type ContainerPolicy string

const (
	// ContainerNewPerDeployment mints/opens a fresh container (public testnet hosting default).
	ContainerNewPerDeployment ContainerPolicy = "new-per-deployment"
	// ContainerReuseFixedCircuit reuses processor+token on a local fork (legacy proof only).
	ContainerReuseFixedCircuit ContainerPolicy = "reuse-fixed-circuit"
	// ContainerReuseExisting reuses a known container (operator-delegated updates).
	ContainerReuseExisting ContainerPolicy = "reuse-existing"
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
	Container   string
	Opener      string
	OpenFeeWei  string
	RPC         string
	FoundryBin  string

	// Public testnet (ProfilePublicTestnet1952).
	PrivateKey string
	RepoRoot   string

	// Legacy proof compatibility: never set true for multi-tenant hosting.
	PatchViewerDefaults bool

	// Operator-delegated publishing (ProfileOperatorDelegatedFork).
	OperatorWalletID   string
	OperatorAddress    string
	ApplicationID      string
	QueueID            string
	SigningAPIURL      string
	SigningBearerToken string
	IdempotencyKey     string
	SiteRegistry       string

	// TapeBindOnly skips mint/upload and retries DomainBinding on an existing container.
	TapeBindOnly bool

	// Chain overrides RPC for tests; hosting callers leave this nil.
	chain ChainClient `json:"-"`

	signing OperatorSigningClient `json:"-"`
	nonce   *operatorNonceTracker   `json:"-"`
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

// PublishResult is the structured outcome for Tapehost's control plane.
type PublishResult struct {
	DeploymentID   string          `json:"deploymentId"`
	Profile        NetworkProfile  `json:"profile"`
	ChainID        uint64          `json:"chainId"`
	Processor      string          `json:"processor"`
	TokenID        string          `json:"tokenId"`
	Container      string          `json:"container"`
	SiteRegistry   string          `json:"siteRegistry"`
	Factory        string          `json:"factory,omitempty"`
	Opener         string          `json:"opener,omitempty"`
	PublishedAt    time.Time       `json:"publishedAt"`
	Files          []PublishedFile `json:"files"`
	TransactionHashes []string     `json:"transactionHashes,omitempty"`
	PartialFailure    bool           `json:"partialFailure"`
	TapeBinding       *TapeBindingOutcome `json:"tapeBinding,omitempty"`
	TapeUrlReady      bool                `json:"tapeUrlReady,omitempty"`
}