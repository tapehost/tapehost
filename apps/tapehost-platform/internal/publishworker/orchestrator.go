package publishworker

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/tapehost-platform/internal/config"
	"tapeout/apps/tapehost-platform/internal/deployment"
	"tapeout/apps/tapehost-platform/internal/ops"
	"tapeout/apps/tapehost-platform/internal/security"
	"tapeout/apps/tapehost-platform/internal/store"

	"github.com/google/uuid"
)

// Publisher publishes validated artifacts (injected in tests).
type Publisher interface {
	Publish(ctx context.Context, req publish.PublishRequest) (publish.PublishResult, error)
}

type sitePublisher struct{}

func (sitePublisher) Publish(ctx context.Context, req publish.PublishRequest) (publish.PublishResult, error) {
	return publish.PublishSite(ctx, req)
}

// Orchestrator publishes validated bundles to DeWEB.
type Orchestrator struct {
	log         *slog.Logger
	cfg         config.Config
	deployments *store.DeploymentRepo
	artifacts   *store.ArtifactRepo
	projects    *store.ProjectRepo
	pub         Publisher
}

func NewOrchestrator(log *slog.Logger, cfg config.Config, deployments *store.DeploymentRepo, artifacts *store.ArtifactRepo, projects *store.ProjectRepo) *Orchestrator {
	return &Orchestrator{
		log: log, cfg: cfg, deployments: deployments, artifacts: artifacts, projects: projects, pub: sitePublisher{},
	}
}

func (o *Orchestrator) WithPublisher(p Publisher) *Orchestrator {
	o.pub = p
	return o
}

func (o *Orchestrator) Run(ctx context.Context) {
	if !o.cfg.PublishEnabled {
		o.log.Info("publish worker: on-chain publish disabled; completing builds locally (TAPEHOST_PUBLISH_ENABLED=false)")
	}
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if o.cfg.PublishEnabled {
				o.tick(ctx)
			} else {
				o.tickLocalOnly(ctx)
			}
		}
	}
}

func (o *Orchestrator) tickLocalOnly(ctx context.Context) {
	d, err := o.deployments.ClaimAndCompleteLocal(ctx, "local")
	if err != nil {
		if err == store.ErrNotFound {
			return
		}
		o.log.Error("complete local deployment", "err", err)
		return
	}
	_, _ = o.deployments.AddLog(ctx, d.ID, "info", "publish skipped (TAPEHOST_PUBLISH_ENABLED=false); artifact stored locally")
	_, _ = o.deployments.AddLog(ctx, d.ID, "info", "set TAPEHOST_PUBLISH_ENABLED=true and TAPEHOST_TESTNET_PRIVATE_KEY for on-chain deployment")
}

func (o *Orchestrator) tick(ctx context.Context) {
	d, err := o.deployments.ClaimNextValidatingForPublish(ctx)
	if err != nil {
		if err == store.ErrNotFound {
			return
		}
		o.log.Error("claim publish", "err", err)
		return
	}
	if err := o.runOne(ctx, d); err != nil {
		o.log.Error("publish failed", "deployment", d.ID, "err", err)
	}
}

func (o *Orchestrator) runOne(ctx context.Context, d store.Deployment) error {
	chain := int64(0)
	if d.ChainID != nil {
		chain = *d.ChainID
	}
	profile := ""
	if d.NetworkProfile != nil {
		profile = *d.NetworkProfile
	}
	if err := security.ValidatePublishTarget(profile, chain); err != nil {
		phase := deployment.FailurePublish
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", err.Error())
		_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
		ops.Default.PublishFailures.Add(1)
		return err
	}
	if d.NetworkProfile == nil {
		phase := deployment.FailurePublish
		msg := "network profile required (use tapehost-api deployment worker for operator publishing)"
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", msg)
		_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
		return errors.New(msg)
	}
	if *d.NetworkProfile == string(publish.ProfilePublicTestnet1952) {
		if strings.TrimSpace(os.Getenv("TAPEHOST_LEGACY_MIGRATION_TOOL")) != "1" {
			phase := deployment.FailurePublish
			msg := "legacy shared testnet publishing disabled; use tapehost-api operator deployments"
			_, _ = o.deployments.AddLog(ctx, d.ID, "error", msg)
			_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
			return errors.New(msg)
		}
	} else if *d.NetworkProfile == string(publish.ProfileOperatorTestnet1952) {
		phase := deployment.FailurePublish
		msg := "operator publishing requires tapehost-api deployment worker (signing + custodied operator)"
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", msg)
		_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
		return errors.New(msg)
	} else {
		phase := deployment.FailurePublish
		msg := "unsupported network profile for tapehost-platform publish worker"
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", msg)
		_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
		return errors.New(msg)
	}
	if d.ArtifactRef == nil || *d.ArtifactRef == "" {
		phase := deployment.FailurePublish
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", "missing artifact bundle")
		_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
		return fmt.Errorf("missing artifact")
	}
	art, err := o.artifacts.ByDeployment(ctx, d.ID)
	if err != nil {
		phase := deployment.FailurePublish
		_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
		return err
	}
	if art.ProjectID != d.ProjectID {
		phase := deployment.FailurePublish
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", "artifact project mismatch")
		_ = o.failPublishing(ctx, d.ID, phase, nil, time.Time{})
		ops.Default.PublishFailures.Add(1)
		return fmt.Errorf("artifact project mismatch")
	}
	bundleDir := art.StorageRef
	if _, err := os.Stat(bundleDir); err != nil {
		if d.ArtifactRef != nil {
			bundleDir = *d.ArtifactRef
		}
	}
	fallback := pickFallback(art.Manifest)

	_, _ = o.deployments.AddLog(ctx, d.ID, "info", "publishing to testnet via configured profile")

	root := o.cfg.RepoRoot
	if root == "" {
		root = findRepoRoot()
	}
	req := publish.PublishRequest{
		Profile:             publish.ProfilePublicTestnet1952,
		ArtifactDir:         bundleDir,
		DeploymentID:        d.ID.String(),
		ContainerPolicy:     publish.ContainerNewPerDeployment,
		RepoRoot:            root,
		FallbackPath:        fallback,
		PrivateKey:          o.cfg.TestnetPrivateKey,
		PatchViewerDefaults: false,
	}

	res, pubErr := o.pub.Publish(ctx, req)
	meta, _ := json.Marshal(res)

	if pubErr != nil {
		var partial *publish.PartialPublishError
		if errors.As(pubErr, &partial) {
			res = partial.Result
			meta, _ = json.Marshal(res)
		}
		phase := deployment.FailurePublish
		msg := pubErr.Error()
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", msg)
		for _, tx := range res.TransactionHashes {
			_, _ = o.deployments.AddLog(ctx, d.ID, "info", "tx "+tx)
		}
		_ = o.failPublishing(ctx, d.ID, phase, meta, res.PublishedAt)
		ops.Default.PublishFailures.Add(1)
		return pubErr
	}

	if err := o.deployments.TransitionStatus(ctx, d.ID, deployment.StatusPublishing, deployment.StatusVerifying, nil); err != nil {
		return err
	}
	_, _ = o.deployments.AddLog(ctx, d.ID, "info", "verifying on-chain publication")

	verified := allVerified(res)
	for _, f := range res.Files {
		line := fmt.Sprintf("%s verified=%v size=%d", f.Path, f.Verified, f.Size)
		if f.TxHash != "" {
			line += " tx=" + f.TxHash
		}
		_, _ = o.deployments.AddLog(ctx, d.ID, "info", line)
	}
	for _, tx := range res.TransactionHashes {
		_, _ = o.deployments.AddLog(ctx, d.ID, "info", "tx "+tx)
	}

	if !verified {
		phase := deployment.FailureVerify
		_, _ = o.deployments.AddLog(ctx, d.ID, "error", "not all files verified on chain")
		return o.apply(ctx, d.ID, deployment.StatusVerifying, res, meta, verified, &phase, deployment.StatusFailed)
	}

	_, _ = o.deployments.AddLog(ctx, d.ID, "info", fmt.Sprintf("container %s ready", res.Container))
	if err := o.apply(ctx, d.ID, deployment.StatusVerifying, res, meta, true, nil, deployment.StatusReady); err != nil {
		return err
	}
	if o.projects != nil {
		promoted, err := o.projects.PromoteProductionIfNewer(ctx, d.ProjectID, d.ID)
		if err != nil {
			o.log.Error("promote production", "deployment", d.ID, "err", err)
		} else if promoted {
			_, _ = o.deployments.AddLog(ctx, d.ID, "info", "marked active production deployment")
		}
	}
	return nil
}

func (o *Orchestrator) apply(ctx context.Context, id uuid.UUID, from string, res publish.PublishResult, meta []byte, verified bool, fail *string, to string) error {
	out := store.PublishOutcome{
		Processor:   res.Processor,
		TokenID:     res.TokenID,
		Container:   res.Container,
		Registry:    res.SiteRegistry,
		Metadata:    meta,
		Verified:    verified,
		PublishedAt: res.PublishedAt,
	}
	if out.PublishedAt.IsZero() {
		out.PublishedAt = time.Now().UTC()
	}
	return o.deployments.ApplyPublishOutcome(ctx, id, from, out, to, fail)
}

func (o *Orchestrator) failPublishing(ctx context.Context, id uuid.UUID, phase string, meta []byte, at time.Time) error {
	if meta == nil {
		meta = []byte("{}")
	}
	out := store.PublishOutcome{Metadata: meta, Verified: false, PublishedAt: at}
	if out.PublishedAt.IsZero() && !at.IsZero() {
		out.PublishedAt = at
	}
	return o.deployments.ApplyPublishOutcome(ctx, id, deployment.StatusPublishing, out, deployment.StatusFailed, &phase)
}

func allVerified(res publish.PublishResult) bool {
	if len(res.Files) == 0 {
		return false
	}
	for _, f := range res.Files {
		if !f.Verified || f.PublishErr != "" {
			return false
		}
	}
	return !res.PartialFailure
}

func pickFallback(manifestJSON json.RawMessage) string {
	var m struct {
		Files []struct {
			Path string `json:"path"`
		} `json:"files"`
	}
	if json.Unmarshal(manifestJSON, &m) != nil {
		return "index.html"
	}
	for _, f := range m.Files {
		if strings.EqualFold(f.Path, "index.html") {
			return "index.html"
		}
	}
	if len(m.Files) > 0 {
		return m.Files[0].Path
	}
	return "index.html"
}

func findRepoRoot() string {
	wd, err := os.Getwd()
	if err != nil {
		return "."
	}
	dir := wd
	for i := 0; i < 6; i++ {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return wd
}

// TickOnce for tests.
func (o *Orchestrator) TickOnce(ctx context.Context) {
	if o.cfg.PublishEnabled {
		o.tick(ctx)
	} else {
		o.tickLocalOnly(ctx)
	}
}