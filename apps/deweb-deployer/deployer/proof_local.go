package deployer

import (
	"crypto/sha256"
	"encoding/hex"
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

const (
	defaultProcessor  = "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355"
	defaultTokenID    = "6"
	defaultOpenFeeWei = "80000000000000000"
	openerAddr        = "0x536add8f30f03b69f6fbF29d425A816A0dC50106"
	siteRegAddr       = "0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6"
)

// ProofDewebDeploy runs open + putFile proof on a local Anvil fork (chain 1952).
func ProofDewebDeploy() error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	rpc := env.LocalAnvilRPC()
	processor := env.EnvOr("DEWEB_PROCESSOR", defaultProcessor)
	tokenID := env.EnvOr("DEWEB_TOKEN_ID", defaultTokenID)
	buildDir := env.EnvOr("DEWEB_BUILD_DIR", paths.ProofSiteDir(cfg.RepoRoot))
	openFee := env.EnvOr("DEWEB_OPEN_FEE_WEI", defaultOpenFeeWei)

	st, err := os.Stat(buildDir)
	if err != nil || !st.IsDir() {
		return fmt.Errorf("ABORT: missing build dir %s", buildDir)
	}

	chainID, err := foundry.CastOutput(cfg.FoundryBin, rpc, "chain-id")
	if err != nil {
		return err
	}
	if chainID != "1952" {
		return fmt.Errorf("ABORT: RPC chain id %s, need 1952 (run: go run ./apps/shared/cmd/tapeout start-local)", chainID)
	}

	owner, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", processor,
		"ownerOf(uint256)(address)", tokenID)
	if err != nil {
		return err
	}
	container, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", openerAddr,
		"accountOf(address,uint256)(address)", processor, tokenID)
	if err != nil {
		return err
	}

	fmt.Printf("circuit #%s holder: %s\n", tokenID, owner)
	fmt.Printf("container:          %s\n", container)

	if err := foundry.CastRPC(cfg.FoundryBin, rpc, "anvil_impersonateAccount", owner); err != nil {
		return fmt.Errorf("impersonate holder: %w", err)
	}
	defer func() { _ = foundry.CastRPC(cfg.FoundryBin, rpc, "anvil_stopImpersonatingAccount", owner) }()

	if err := foundry.CastRPC(cfg.FoundryBin, rpc, "anvil_setBalance", owner, "0x3635C9ADC5DEA00000"); err != nil {
		return fmt.Errorf("fund holder on fork: %w", err)
	}

	opened, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", openerAddr,
		"isOpened(address,uint256)(bool)", processor, tokenID)
	if err != nil {
		return err
	}
	if opened == "false" {
		fmt.Printf("Opening container (fee %s wei)...\n", openFee)
		if err := foundry.CastSend(cfg.FoundryBin, rpc, owner, openerAddr,
			"open(address,uint256)", openFee, processor, tokenID); err != nil {
			return err
		}
	}
	opened, err = foundry.CastOutput(cfg.FoundryBin, rpc, "call", openerAddr,
		"isOpened(address,uint256)(bool)", processor, tokenID)
	if err != nil || opened != "true" {
		return fmt.Errorf("ABORT: container still not opened")
	}
	fmt.Println("container opened")

	fail := false
	err = filepath.WalkDir(buildDir, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(buildDir, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)

		raw, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(raw)
		shaHex := hex.EncodeToString(sum[:])
		ctype := mimeForLocal(rel)
		dataHex := "0x" + hex.EncodeToString(raw)

		fmt.Printf("putFile %s ...\n", rel)
		if err := foundry.CastSend(cfg.FoundryBin, rpc, owner, siteRegAddr,
			"putFile(address,string,string,bytes32,bytes)",
			"", container, rel, ctype, shaHex, dataHex); err != nil {
			return err
		}

		info, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", siteRegAddr,
			"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, rel)
		if err != nil {
			return err
		}
		chainSHA, chainSize, ok := parseFileInfo(strings.Split(info, "\n"), 3, 1)
		if !ok {
			fmt.Fprintf(os.Stderr, "  FAIL could not parse fileInfo for %s\n", rel)
			fail = true
			return nil
		}
		localSize := int64(len(raw))
		if strings.EqualFold(strings.TrimPrefix(chainSHA, "0x"), shaHex) && chainSize == localSize {
			fmt.Printf("  verified fileInfo size=%d sha256 ok\n", chainSize)
		} else {
			fmt.Fprintf(os.Stderr, "  FAIL fileInfo mismatch for %s\n", rel)
			fail = true
		}
		return nil
	})
	if err != nil {
		return err
	}

	fmt.Println()
	if fail {
		fmt.Println("PROOF FAILED")
		return fmt.Errorf("file verification failed")
	}
	fmt.Println("PROOF OK: DeWEB publish on local fork (chain 1952)")
	fmt.Println("  open + putFile via SiteRegistry")
	fmt.Printf("  processor %s token #%s\n", processor, tokenID)
	fmt.Printf("  view in browser: %s#%s\n", paths.LocalViewerURL(cfg.ViewerPort), container)
	return nil
}

func mimeForLocal(path string) string {
	ext := strings.ToLower(filepath.Ext(path))
	if len(ext) > 0 {
		ext = ext[1:]
	}
	switch ext {
	case "html":
		return "text/html; charset=utf-8"
	case "css":
		return "text/css; charset=utf-8"
	case "js", "mjs":
		return "text/javascript; charset=utf-8"
	case "json":
		return "application/json"
	default:
		return "application/octet-stream"
	}
}

func parseFileInfo(lines []string, shaLine, sizeLine int) (sha string, size int64, ok bool) {
	if sizeLine-1 >= len(lines) {
		return "", 0, false
	}
	sizeStr := strings.Fields(lines[sizeLine-1])[0]
	size, err := strconv.ParseInt(sizeStr, 10, 64)
	if err != nil {
		return "", 0, false
	}
	if shaLine-1 >= len(lines) {
		return "", 0, false
	}
	sha = strings.Trim(strings.TrimSpace(lines[shaLine-1]), `"`)
	return sha, size, true
}