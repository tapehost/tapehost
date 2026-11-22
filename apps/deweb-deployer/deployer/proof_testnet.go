package deployer

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"tapeout/apps/shared/env"
	"tapeout/apps/shared/foundry"
	"tapeout/apps/shared/paths"
)

type testnetAddrs struct {
	Factory      string `json:"factory"`
	Opener       string `json:"opener"`
	SiteRegistry string `json:"siteRegistry"`
	Processor    string `json:"processor"`
}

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
	rpc := cfg.XLayerTestnetRPC
	buildDir := env.EnvOr("DEWEB_BUILD_DIR", paths.ProofSiteDir(cfg.RepoRoot))

	addrs, err := loadTestnetAddresses(cfg.RepoRoot)
	if err != nil {
		return err
	}

	chainID, err := foundry.CastOutput(cfg.FoundryBin, rpc, "chain-id")
	if err != nil {
		return err
	}
	if chainID != strconv.FormatUint(cfg.ChainID, 10) {
		return fmt.Errorf("rpc chain id %s, expected %d", chainID, cfg.ChainID)
	}

	from, err := foundry.CastOutput(cfg.FoundryBin, "", "wallet", "address", "--private-key", normalizePK(pk))
	if err != nil {
		return err
	}

	fmt.Println("minting processor circuit...")
	if err := castSendWithKey(cfg.FoundryBin, rpc, pk, addrs.Processor, "mint()", ""); err != nil {
		return fmt.Errorf("mint circuit: %w", err)
	}
	tokenID, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", addrs.Processor, "nextTokenId()(uint256)")
	if err != nil {
		return fmt.Errorf("read token id: %w", err)
	}
	tid, err := env.ParseUintField(tokenID)
	if err != nil {
		return err
	}
	if tid == 0 {
		return fmt.Errorf("unexpected nextTokenId after mint")
	}
	tokenID = strconv.FormatUint(tid-1, 10)
	fmt.Printf("minted processor circuit #%s for %s\n", tokenID, from)

	opened, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", addrs.Opener,
		"isOpened(address,uint256)(bool)", addrs.Processor, tokenID)
	if err != nil {
		return err
	}
	container, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", addrs.Opener,
		"accountOf(address,uint256)(address)", addrs.Processor, tokenID)
	if err != nil {
		return err
	}
	fmt.Printf("container: %s (opened=%s)\n", container, opened)

	if opened == "false" {
		fmt.Println("opening container...")
		if err := castSendWithKey(cfg.FoundryBin, rpc, pk, addrs.Opener,
			"open(address,uint256)", "", addrs.Processor, tokenID); err != nil {
			return err
		}
		container, _ = foundry.CastOutput(cfg.FoundryBin, rpc, "call", addrs.Opener,
			"accountOf(address,uint256)(address)", addrs.Processor, tokenID)
	}

	fail := 0
	err = filepath.WalkDir(buildDir, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		relpath, _ := filepath.Rel(buildDir, p)
		relpath = filepath.ToSlash(relpath)
		raw, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(raw)
		sha := hex.EncodeToString(sum[:])
		dataHex := "0x" + hex.EncodeToString(raw)
		ctype := mimeForPath(relpath)

		fmt.Printf("putFile %s ...\n", relpath)
		if err := castSendWithKey(cfg.FoundryBin, rpc, pk, addrs.SiteRegistry,
			"putFile(address,string,string,bytes32,bytes)",
			"", container, relpath, ctype, "0x"+sha, dataHex); err != nil {
			return fmt.Errorf("putFile %s: %w", relpath, err)
		}

		chainSHA, _ := foundry.CastOutput(cfg.FoundryBin, rpc, "call", addrs.SiteRegistry,
			"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, relpath)
		lines := strings.Split(chainSHA, "\n")
		var onChain string
		if len(lines) >= 3 {
			onChain = strings.Trim(strings.Trim(lines[2], `"`), "0x")
		}
		if strings.EqualFold(onChain, sha) {
			fmt.Printf("  verified sha256 ok\n")
		} else {
			fmt.Printf("  FAIL sha local=%s chain=%s\n", sha, onChain)
			fail++
		}
		return nil
	})
	if err != nil {
		return err
	}
	if fail > 0 {
		return fmt.Errorf("proof failed (%d files)", fail)
	}
	fmt.Println("PROOF OK on public testnet 1952")
	fmt.Printf("container=%s tokenId=%s\n", container, tokenID)
	if err := patchTestnetViewerDefaults(cfg.RepoRoot, container, tokenID); err != nil {
		fmt.Fprintf(os.Stderr, "warn: could not update viewer config: %v\n", err)
	}
	return nil
}

func patchTestnetViewerDefaults(root, container, tokenID string) error {
	addrPath := paths.TestnetAddressesJSON(root)
	data, err := os.ReadFile(addrPath)
	if err != nil {
		return err
	}
	var doc map[string]any
	if err := json.Unmarshal(data, &doc); err != nil {
		return err
	}
	doc["defaultContainer"] = container
	doc["defaultTokenId"] = tokenID
	out, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(addrPath, out, 0o644); err != nil {
		return err
	}
	viewPath := paths.TestnetViewerJSON(root)
	vdata, err := os.ReadFile(viewPath)
	if err != nil {
		return nil
	}
	var vdoc map[string]any
	if json.Unmarshal(vdata, &vdoc) == nil {
		vdoc["defaultContainer"] = container
		if sr, ok := doc["siteRegistry"].(string); ok && sr != "" {
			vdoc["siteRegistry"] = sr
		}
		if bout, err := json.MarshalIndent(vdoc, "", "  "); err == nil {
			_ = os.WriteFile(viewPath, bout, 0o644)
		}
	}
	return nil
}

func loadTestnetAddresses(root string) (*testnetAddrs, error) {
	path := paths.TestnetAddressesJSON(root)
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var t testnetAddrs
	if err := json.Unmarshal(data, &t); err != nil {
		return nil, err
	}
	if t.SiteRegistry == "" || t.Opener == "" || t.Processor == "" {
		return nil, fmt.Errorf("incomplete %s — run deploy-testnet first", path)
	}
	return &t, nil
}