package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
)

type testnetAddrs struct {
	Factory      string `json:"factory"`
	Opener       string `json:"opener"`
	SiteRegistry string `json:"siteRegistry"`
	Processor    string `json:"processor"`
}

func runProofDewebTestnet() error {
	cfg, err := loadEnv()
	if err != nil {
		return err
	}
	pk, err := testnetPrivateKey(cfg.RepoRoot)
	if err != nil {
		return err
	}
	rpc := cfg.XLayerTestnetRPC
	buildDir := envOr("DEWEB_BUILD_DIR", filepath.Join(cfg.RepoRoot, "fixtures", "proof-site"))

	addrs, err := loadTestnetAddresses(cfg.RepoRoot)
	if err != nil {
		return err
	}

	chainID, err := castOutput(cfg.FoundryBin, rpc, "chain-id")
	if err != nil {
		return err
	}
	if chainID != strconv.FormatUint(cfg.ChainID, 10) {
		return fmt.Errorf("rpc chain id %s, expected %d", chainID, cfg.ChainID)
	}

	from, err := castOutput(cfg.FoundryBin, "", "wallet", "address", "--private-key", normalizePK(pk))
	if err != nil {
		return err
	}

	fmt.Println("minting processor circuit...")
	if err := castSendWithKey(cfg.FoundryBin, rpc, pk, addrs.Processor, "mint()", ""); err != nil {
		return fmt.Errorf("mint circuit: %w", err)
	}
	tokenID, err := castOutput(cfg.FoundryBin, rpc, "call", addrs.Processor, "nextTokenId()(uint256)")
	if err != nil {
		return fmt.Errorf("read token id: %w", err)
	}
	tid, err := parseUintField(tokenID)
	if err != nil {
		return err
	}
	if tid == 0 {
		return fmt.Errorf("unexpected nextTokenId after mint")
	}
	tokenID = strconv.FormatUint(tid-1, 10)
	fmt.Printf("minted processor circuit #%s for %s\n", tokenID, from)

	opened, err := castOutput(cfg.FoundryBin, rpc, "call", addrs.Opener,
		"isOpened(address,uint256)(bool)", addrs.Processor, tokenID)
	if err != nil {
		return err
	}
	container, err := castOutput(cfg.FoundryBin, rpc, "call", addrs.Opener,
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
		container, _ = castOutput(cfg.FoundryBin, rpc, "call", addrs.Opener,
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

		chainSHA, _ := castOutput(cfg.FoundryBin, rpc, "call", addrs.SiteRegistry,
			"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, relpath)
		chainSize, _ := castOutput(cfg.FoundryBin, rpc, "call", addrs.SiteRegistry,
			"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, relpath)
		_ = chainSize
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
	addrPath := filepath.Join(root, "config", "addresses.testnet.json")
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
	viewPath := filepath.Join(root, "config", "testnet-viewer.json")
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
	path := filepath.Join(root, "config", "addresses.testnet.json")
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

func castSendWithKey(bin, rpc, pk, contract, sig, valueWei string, callArgs ...string) error {
	cast, err := foundryTool(bin, "cast")
	if err != nil {
		return err
	}
	args := []string{"send", "--private-key", normalizePK(pk), "--rpc-url", rpc, contract, sig}
	args = append(args, callArgs...)
	if valueWei != "" {
		args = append(args, "--value", valueWei)
	}
	cmd := exec.Command(cast, args...)
	cmd.Env = os.Environ()
	out, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("%s", strings.TrimSpace(string(out)))
	}
	return nil
}

func mimeForPath(p string) string {
	switch {
	case strings.HasSuffix(p, ".html"):
		return "text/html; charset=utf-8"
	case strings.HasSuffix(p, ".css"):
		return "text/css; charset=utf-8"
	case strings.HasSuffix(p, ".js"), strings.HasSuffix(p, ".mjs"):
		return "text/javascript; charset=utf-8"
	default:
		return "application/octet-stream"
	}
}