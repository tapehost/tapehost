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

	profile := publish.ProfilePublicTestnet1952
	if p := strings.TrimSpace(spec.Profile); p != "" {
		profile = publish.NetworkProfile(p)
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
	if pk == "" {
		pk = strings.TrimSpace(os.Getenv("SAVVIE_TESTNET_PRIVATE_KEY"))
	}
	if pk == "" {
		pk = strings.TrimSpace(os.Getenv("TESTNET_PRIVATE_KEY"))
	}

	req := publish.PublishRequest{
		Profile:             profile,
		ArtifactDir:         spec.ArtifactDir,
		DeploymentID:        spec.DeploymentID,
		ContainerPolicy:     publish.ContainerNewPerDeployment,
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