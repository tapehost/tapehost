package deployer

import (
	"context"
	"fmt"
	"os"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/shared/env"
)

// ProofDewebTestnet mints a circuit, opens a container, and putFile's the proof site on public 1952.
func ProofDewebTestnet() error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	pk, err := env.TestnetPrivateKey(cfg.RepoRoot)
	if err != nil {
		return err
	}
	from, err := publish.WalletAddressFromKey(cfg.FoundryBin, pk)
	if err != nil {
		return err
	}

	req := TestnetProofPublishRequest(cfg, "")
	fmt.Println("minting processor circuit...")
	res, err := publish.PublishSite(context.Background(), req)
	printTestnetProof(res, from, err)
	return err
}

func printTestnetProof(res publish.PublishResult, from string, err error) {
	if res.TokenID != "" {
		fmt.Printf("minted processor circuit #%s for %s\n", res.TokenID, from)
		fmt.Printf("container: %s\n", res.Container)
	}
	for _, f := range res.Files {
		fmt.Printf("putFile %s ...\n", f.Path)
		if f.PublishErr != "" {
			fmt.Printf("  FAIL %s\n", f.PublishErr)
			continue
		}
		if f.Verified {
			fmt.Printf("  verified sha256 ok\n")
		} else {
			fmt.Printf("  FAIL sha local=%s\n", f.SHA256)
		}
	}
	if err != nil {
		fail := 0
		for _, f := range res.Files {
			if !f.Verified || f.PublishErr != "" {
				fail++
			}
		}
		if fail == 0 {
			fmt.Fprintln(os.Stderr, err)
		}
		return
	}
	fmt.Println("PROOF OK on public testnet 1952")
	fmt.Printf("container=%s tokenId=%s\n", res.Container, res.TokenID)
}