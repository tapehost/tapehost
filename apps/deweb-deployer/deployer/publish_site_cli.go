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

// PublishSiteSpec is the JSON contract for `deweb-deployer publish-site`.
type PublishSiteSpec struct {
	ArtifactDir  string `json:"artifactDir"`
	DeploymentID string `json:"deploymentId"`
	Profile      string `json:"profile,omitempty"`
	FallbackPath string `json:"fallbackPath,omitempty"`
	RepoRoot     string `json:"repoRoot,omitempty"`
	PrivateKey   string `json:"privateKey,omitempty"`
}

// PublishSiteCLI publishes a built static bundle to DeWEB (reads spec JSON, writes result JSON).
func PublishSiteCLI(args []string) error {
	specPath := strings.TrimSpace(os.Getenv("DEWEB_PUBLISH_SPEC"))
	if specPath == "" && len(args) > 0 {
		specPath = args[0]
	}
	if specPath == "" {
		return fmt.Errorf("usage: deweb-deployer publish-site <spec.json>")
	}
	data, err := os.ReadFile(specPath)
	if err != nil {
		return err
	}
	var spec PublishSiteSpec
	if err := json.Unmarshal(data, &spec); err != nil {
		return err
	}
	if strings.TrimSpace(spec.ArtifactDir) == "" {
		return fmt.Errorf("artifactDir required")
	}
	if strings.TrimSpace(spec.DeploymentID) == "" {
		return fmt.Errorf("deploymentId required")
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
		return err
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

	fmt.Fprintf(
		os.Stderr,
		"DeWEB publish deployment=%s profile=%s artifacts=%s\n",
		spec.DeploymentID,
		profile,
		spec.ArtifactDir,
	)

	ctx := context.Background()
	res, err := publish.PublishSite(ctx, req)
	outPath := strings.TrimSpace(os.Getenv("DEWEB_PUBLISH_RESULT"))
	if outPath == "" {
		outPath = specPath + ".result.json"
	}
	b, _ := json.MarshalIndent(res, "", "  ")
	if wErr := os.WriteFile(outPath, b, 0o644); wErr != nil {
		return wErr
	}
	if err != nil {
		return err
	}
	fmt.Println("publish ok", res.Container)
	return nil
}