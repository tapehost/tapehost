package deployer

import (
	"os"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/shared/env"
	"tapeout/apps/shared/paths"
)

// LegacyViewerPatchEnabled is true when DEWEB_PATCH_VIEWER_DEFAULTS=1 (proof-testnet only).
func LegacyViewerPatchEnabled() bool {
	return os.Getenv("DEWEB_PATCH_VIEWER_DEFAULTS") == "1"
}

// LocalProofPublishRequest builds a PublishRequest for the local Anvil proof flow.
func LocalProofPublishRequest(cfg *env.Config, buildDir string) publish.PublishRequest {
	if buildDir == "" {
		buildDir = env.EnvOr("DEWEB_BUILD_DIR", paths.ProofSiteDir(cfg.RepoRoot))
	}
	return publish.PublishRequest{
		Profile:         publish.ProfileLocalFork,
		ArtifactDir:     buildDir,
		DeploymentID:    env.EnvOr("DEWEB_DEPLOYMENT_ID", "local-proof"),
		ContainerPolicy: publish.ContainerReuseFixedCircuit,
		Processor:       env.EnvOr("DEWEB_PROCESSOR", ""),
		TokenID:         env.EnvOr("DEWEB_TOKEN_ID", ""),
		OpenFeeWei:      env.EnvOr("DEWEB_OPEN_FEE_WEI", ""),
		RPC:             env.LocalAnvilRPC(),
		FoundryBin:      cfg.FoundryBin,
		FallbackPath:    env.EnvOr("DEWEB_FALLBACK_PATH", ""),
	}
}

// TestnetProofPublishRequest builds a PublishRequest for public testnet proof flow.
func TestnetProofPublishRequest(cfg *env.Config, buildDir string) publish.PublishRequest {
	if buildDir == "" {
		buildDir = env.EnvOr("DEWEB_BUILD_DIR", paths.ProofSiteDir(cfg.RepoRoot))
	}
	return publish.PublishRequest{
		Profile:             publish.ProfilePublicTestnet1952,
		ArtifactDir:         buildDir,
		DeploymentID:        env.EnvOr("DEWEB_DEPLOYMENT_ID", "testnet-proof"),
		ContainerPolicy:     publish.ContainerNewPerDeployment,
		RepoRoot:            cfg.RepoRoot,
		FoundryBin:          cfg.FoundryBin,
		RPC:                 cfg.XLayerTestnetRPC,
		PatchViewerDefaults: LegacyViewerPatchEnabled(),
		FallbackPath:        env.EnvOr("DEWEB_FALLBACK_PATH", ""),
	}
}