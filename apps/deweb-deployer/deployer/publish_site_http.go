package deployer

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/shared/env"
)

// PublishSiteFromSpec runs DeWEB publish from a PublishSiteSpec (HTTP worker).
func PublishSiteFromSpec(spec PublishSiteSpec) (publish.PublishResult, error) {
	if strings.TrimSpace(spec.ArtifactDir) == "" {
		return publish.PublishResult{}, fmt.Errorf("artifactDir required")
	}
	if strings.TrimSpace(spec.DeploymentID) == "" {
		return publish.PublishResult{}, fmt.Errorf("deploymentId required")
	}

	legacyMigration := strings.TrimSpace(os.Getenv("TAPEHOST_LEGACY_MIGRATION_TOOL")) == "1"
	profile := publish.ProfileOperatorTestnet1952
	if p := strings.TrimSpace(spec.Profile); p != "" {
		profile = publish.NetworkProfile(p)
	}
	if profile == publish.ProfilePublicTestnet1952 && !legacyMigration {
		return publish.PublishResult{}, fmt.Errorf(
			"%w: public harness disabled; use %s",
			publish.ErrSharedKeyForbidden,
			publish.ProfileOperatorTestnet1952,
		)
	}

	fallback := strings.TrimSpace(spec.FallbackPath)
	if fallback == "" {
		fallback = "index.html"
	}

	root := strings.TrimSpace(spec.RepoRoot)
	cfg, err := env.Load()
	if err != nil {
		return publish.PublishResult{}, err
	}
	if root == "" {
		root = cfg.RepoRoot
	}

	pk := strings.TrimSpace(spec.PrivateKey)
	if profile == publish.ProfileOperatorTestnet1952 ||
		profile == publish.ProfileOperatorMainnetFork ||
		profile == publish.ProfileOperatorDelegatedFork {
		pk = ""
	}
	if pk == "" && profile == publish.ProfilePublicTestnet1952 && legacyMigration {
		pk = strings.TrimSpace(os.Getenv("TAPEHOST_TESTNET_PRIVATE_KEY"))
		if pk == "" {
			pk = strings.TrimSpace(os.Getenv("TESTNET_PRIVATE_KEY"))
		}
	}
	if pk != "" && profile != publish.ProfilePublicTestnet1952 {
		return publish.PublishResult{}, publish.ErrSharedKeyForbidden
	}

	containerPolicy := publish.ContainerNewPerDeployment
	if strings.TrimSpace(spec.ContainerPolicy) == string(publish.ContainerReuseExisting) {
		containerPolicy = publish.ContainerReuseExisting
	} else if profile == publish.ProfileOperatorDelegatedFork {
		containerPolicy = publish.ContainerReuseExisting
	} else if strings.TrimSpace(spec.Container) != "" {
		containerPolicy = publish.ContainerReuseExisting
	}

	req := publish.PublishRequest{
		Profile:             profile,
		ArtifactDir:         spec.ArtifactDir,
		DeploymentID:        spec.DeploymentID,
		ContainerPolicy:     containerPolicy,
		RepoRoot:            root,
		FoundryBin:          cfg.FoundryBin,
		FallbackPath:        fallback,
		PrivateKey:          pk,
		PatchViewerDefaults: false,
	}
	if profile == publish.ProfileLocalFork {
		req = LocalProofPublishRequest(cfg, spec.ArtifactDir)
		req.DeploymentID = spec.DeploymentID
		req.FallbackPath = fallback
	}
	if profile == publish.ProfileOperatorDelegatedFork ||
		profile == publish.ProfileOperatorTestnet1952 ||
		profile == publish.ProfileOperatorMainnetFork {
		req.PrivateKey = ""
		req.Container = strings.TrimSpace(spec.Container)
		req.Processor = strings.TrimSpace(spec.Processor)
		req.TokenID = strings.TrimSpace(spec.TokenID)
		req.SiteRegistry = strings.TrimSpace(spec.SiteRegistry)
		req.Opener = strings.TrimSpace(spec.Opener)
		req.ApplicationID = strings.TrimSpace(spec.ApplicationID)
		req.QueueID = strings.TrimSpace(spec.QueueID)
		req.OperatorWalletID = strings.TrimSpace(spec.OperatorWalletID)
		req.OperatorAddress = strings.TrimSpace(spec.OperatorAddress)
		req.IdempotencyKey = strings.TrimSpace(spec.IdempotencyKey)
		req.TapeBindOnly = spec.TapeBindOnly
	}

	return publish.PublishSite(context.Background(), req)
}

// PublishSiteFromJSON unmarshals spec and returns publish result.
func PublishSiteFromJSON(body []byte) (publish.PublishResult, error) {
	var spec PublishSiteSpec
	if err := json.Unmarshal(body, &spec); err != nil {
		return publish.PublishResult{}, err
	}
	return PublishSiteFromSpec(spec)
}