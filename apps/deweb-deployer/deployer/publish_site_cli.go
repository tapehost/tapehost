package deployer

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
)

// PublishSiteSpec is the JSON contract for `deweb-deployer publish-site`.
type PublishSiteSpec struct {
	ArtifactDir  string `json:"artifactDir"`
	DeploymentID string `json:"deploymentId"`
	Profile      string `json:"profile,omitempty"`
	FallbackPath string `json:"fallbackPath,omitempty"`
	RepoRoot     string `json:"repoRoot,omitempty"`
	PrivateKey   string `json:"privateKey,omitempty"`

	ApplicationID      string `json:"applicationId,omitempty"`
	QueueID            string `json:"queueId,omitempty"`
	OperatorWalletID   string `json:"operatorWalletId,omitempty"`
	OperatorAddress    string `json:"operatorAddress,omitempty"`
	Container          string `json:"container,omitempty"`
	Processor          string `json:"processor,omitempty"`
	TokenID            string `json:"tokenId,omitempty"`
	SiteRegistry       string `json:"siteRegistry,omitempty"`
	Opener             string `json:"opener,omitempty"`
	IdempotencyKey     string `json:"idempotencyKey,omitempty"`
	ContainerPolicy    string `json:"containerPolicy,omitempty"`
	TapeBindOnly       bool   `json:"tapeBindOnly,omitempty"`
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

	fmt.Fprintf(
		os.Stderr,
		"DeWEB publish deployment=%s profile=%s artifacts=%s\n",
		spec.DeploymentID,
		strings.TrimSpace(spec.Profile),
		spec.ArtifactDir,
	)

	res, err := PublishSiteFromSpec(spec)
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