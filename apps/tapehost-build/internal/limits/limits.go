package limits

// Default safety limits for ZIP extraction and artifacts.
const (
	MaxUploadBytes       = 100 << 20 // 100 MiB compressed upload
	MaxExpandedBytes     = 500 << 20 // 500 MiB total uncompressed
	MaxZipEntries        = 10_000
	MaxArtifactFiles     = 5_000
	MaxArtifactTotalSize = 450 << 20 // under on-chain chunk sum planning
	// TestnetHarnessFileBytes matches TapeoutTestnetSiteRegistry.putFile (8_400_000).
	TestnetHarnessFileBytes = 8_400_000
	DefaultBuildTimeoutSec  = 900
)