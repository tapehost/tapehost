package deployer

import (
	"context"
	"fmt"
	"os"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/shared/env"
	"tapeout/apps/shared/paths"
)

// ProofDewebDeploy runs open + putFile proof on a local Anvil fork (chain 1952).
func ProofDewebDeploy() error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	req := LocalProofPublishRequest(cfg, "")
	res, err := publish.PublishSite(context.Background(), req)
	printLocalProof(res, cfg, err)
	return err
}

func printLocalProof(res publish.PublishResult, cfg *env.Config, err error) {
	if res.Processor != "" {
		fmt.Printf("circuit #%s\n", res.TokenID)
		fmt.Printf("container:          %s\n", res.Container)
	}
	for _, f := range res.Files {
		if f.PublishErr != "" {
			fmt.Fprintf(os.Stderr, "  FAIL putFile %s: %s\n", f.Path, f.PublishErr)
			continue
		}
		if f.Verified {
			fmt.Printf("putFile %s ...\n", f.Path)
			fmt.Printf("  verified fileInfo size=%d sha256 ok\n", f.Size)
		} else {
			fmt.Fprintf(os.Stderr, "  FAIL fileInfo mismatch for %s\n", f.Path)
		}
	}
	fmt.Println()
	if err != nil {
		fmt.Println("PROOF FAILED")
		return
	}
	fmt.Println("PROOF OK: DeWEB publish on local fork (chain 1952)")
	fmt.Println("  open + putFile via SiteRegistry")
	fmt.Printf("  processor %s token #%s\n", res.Processor, res.TokenID)
	fmt.Printf("  view in browser: %s#%s\n", paths.LocalViewerURL(cfg.ViewerPort), res.Container)
}