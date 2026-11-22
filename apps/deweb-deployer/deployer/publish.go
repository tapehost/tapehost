package deployer

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"tapeout/apps/shared/env"
	"tapeout/apps/shared/foundry"
)

const chunkMaxBytes = 24000

var errPublishHelp = fmt.Errorf("help")

type filePlan struct {
	path     string
	ctype    string
	shaHex   string
	data     []byte
	nChunks  int
	filePath string
}

type publishOpts struct {
	buildDir   string
	processor  string
	tokenID    string
	container  string
	rpc        string
	from       string
	fallback   string
	broadcast  bool
	manifest   string
}

// DewebPublishLocal publishes a static site folder to a DeWEB container (default dry-run).
func DewebPublishLocal(args []string) error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	opts, err := parsePublishArgs(args)
	if err != nil {
		if err == errPublishHelp {
			return nil
		}
		return err
	}
	if opts.rpc == "" {
		opts.rpc = env.LocalAnvilRPC()
		if os.Getenv("FORGE_RPC_URL") != "" {
			opts.rpc = os.Getenv("FORGE_RPC_URL")
		}
	}
	return runPublish(cfg, opts)
}

func parsePublishArgs(args []string) (*publishOpts, error) {
	if len(args) > 0 && (args[0] == "-h" || args[0] == "--help" || args[0] == "help") {
		printPublishUsage()
		return nil, errPublishHelp
	}
	fs := flag.NewFlagSet("deweb-publish", flag.ExitOnError)
	fs.Usage = printPublishUsage
	var opts publishOpts
	fs.StringVar(&opts.processor, "processor", "", "TapeOut processor contract address")
	fs.StringVar(&opts.tokenID, "token-id", "", "processor circuit token id")
	fs.StringVar(&opts.container, "container", "", "opened container address")
	fs.StringVar(&opts.rpc, "rpc", "", "JSON-RPC URL")
	fs.StringVar(&opts.from, "from", "", "signer address (dry-run estimates; required with --container)")
	fs.StringVar(&opts.fallback, "fallback", "", "SPA fallback path (e.g. index.html)")
	fs.StringVar(&opts.manifest, "manifest", "./deweb-manifest.json", "manifest output path")
	fs.BoolVar(&opts.broadcast, "broadcast", false, "send transactions (default: dry-run only)")
	var buildDir string
	var flagArgs []string
	for i, a := range args {
		if !strings.HasPrefix(a, "-") && buildDir == "" {
			buildDir = a
			flagArgs = args[i+1:]
			break
		}
	}
	if buildDir == "" {
		return nil, fmt.Errorf("usage: deweb-publish <build-dir> [--processor <addr> --token-id <id> | --container <addr>]")
	}
	if err := fs.Parse(flagArgs); err != nil {
		return nil, err
	}
	opts.buildDir = buildDir
	st, err := os.Stat(opts.buildDir)
	if err != nil || !st.IsDir() {
		return nil, fmt.Errorf("ABORT: build dir %q is not a directory", opts.buildDir)
	}
	if opts.container != "" && (opts.processor != "" || opts.tokenID != "") {
		return nil, fmt.Errorf("ABORT: pass either --container or --processor + --token-id, not both")
	}
	if opts.container == "" && (opts.processor == "" || opts.tokenID == "") {
		return nil, fmt.Errorf("ABORT: pass --container <addr> or both --processor and --token-id")
	}
	return &opts, nil
}

func printPublishUsage() {
	fmt.Fprintf(os.Stderr, `Savvie site publisher (Go). Publishes a static folder via SiteRegistry putFile.

Usage:
  deweb-publish <build-dir> --processor <addr> --token-id <id> [options]
  deweb-publish <build-dir> --container <addr> --from <addr> [options]

Options:
  --rpc <url>       JSON-RPC (default: FORGE_RPC_URL or local Anvil)
  --fallback <path> set SPA fallback when changed
  --manifest <path> write plan/result JSON (default: ./deweb-manifest.json)
  --broadcast       send transactions (default: dry-run)

Local fork (chain 1952): use --broadcast with Anvil running; signer is the circuit holder (impersonated).
`)
}

func runPublish(cfg *env.Config, opts *publishOpts) error {
	rpc := opts.rpc
	opener := cfg.Addresses.Opener
	siteReg := cfg.Addresses.SiteRegistry
	factory := cfg.Addresses.Factory
	wantChain := strconv.FormatUint(cfg.ChainID, 10)

	fmt.Println("== safety checks ==")
	chainID, err := foundry.CastOutput(cfg.FoundryBin, rpc, "chain-id")
	if err != nil {
		return err
	}
	if chainID != wantChain {
		return fmt.Errorf("ABORT: RPC chain id %s, expected %s", chainID, wantChain)
	}
	for label, addr := range map[string]string{"opener": opener, "siteRegistry": siteReg} {
		code, err := foundry.CastOutput(cfg.FoundryBin, rpc, "code", addr)
		if err != nil || code == "0x" || code == "" {
			return fmt.Errorf("ABORT: no code at %s (%s)", label, addr)
		}
	}
	fmt.Printf("ok: chain id == %s, opener and SiteRegistry have code\n", wantChain)

	container := opts.container
	openPlanned := false
	owner := opts.from
	openFee := env.EnvOr("DEWEB_OPEN_FEE_WEI", defaultOpenFeeWei)

	if opts.processor != "" {
		if factory != "" {
			isCPU, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", factory,
				"isCPU(address)(bool)", opts.processor)
			if err == nil && isCPU != "true" {
				fmt.Printf("WARN: %s is not marked isCPU on factory (continuing)\n", opts.processor)
			}
		}
		holder, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", opts.processor,
			"ownerOf(uint256)(address)", opts.tokenID)
		if err != nil {
			return fmt.Errorf("ABORT: ownerOf(%s): %w", opts.tokenID, err)
		}
		fmt.Printf("circuit #%s on %s is owned by %s\n", opts.tokenID, opts.processor, holder)
		if owner == "" {
			owner = holder
		}
		container, err = foundry.CastOutput(cfg.FoundryBin, rpc, "call", opener,
			"accountOf(address,uint256)(address)", opts.processor, opts.tokenID)
		if err != nil {
			return err
		}
		opened, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", opener,
			"isOpened(address,uint256)(bool)", opts.processor, opts.tokenID)
		if err != nil {
			return err
		}
		fmt.Printf("container: %s (opened: %s)\n", container, opened)
		openPlanned = opened == "false"
	} else {
		opened, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", siteReg,
			"isOpenedContainer(address)(bool)", container)
		if err != nil {
			return err
		}
		if opened != "true" {
			return fmt.Errorf("ABORT: %s is not an opened container", container)
		}
		if owner == "" {
			return fmt.Errorf("ABORT: --from <address> is required with --container")
		}
		fmt.Printf("container: %s (already opened)\n", container)
	}

	var toPublish []filePlan
	var skipped []string

	fmt.Printf("\n== scanning %s ==\n", opts.buildDir)
	err = filepath.WalkDir(opts.buildDir, func(p string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil || d.IsDir() {
			return walkErr
		}
		relpath, err := filepath.Rel(opts.buildDir, p)
		if err != nil {
			return err
		}
		relpath = filepath.ToSlash(relpath)
		if err := validateDeWebPath(relpath); err != nil {
			return fmt.Errorf("ABORT: %q: %w", relpath, err)
		}
		raw, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		if len(raw) > 8400000 {
			return fmt.Errorf("ABORT: %q exceeds 8,400,000-byte DeWEB limit", relpath)
		}
		sum := sha256.Sum256(raw)
		sha := hex.EncodeToString(sum[:])
		info, err := foundry.CastOutput(cfg.FoundryBin, rpc, "call", siteReg,
			"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, relpath)
		if err == nil {
			onSHA, onSize, onChunks, ok := parseFileInfoMulti(strings.Split(info, "\n"))
			if ok && onChunks > 0 && int64(onSize) == int64(len(raw)) &&
				strings.EqualFold(strings.TrimPrefix(onSHA, "0x"), sha) {
				skipped = append(skipped, relpath)
				return nil
			}
		}
		nChunks := (len(raw) + chunkMaxBytes - 1) / chunkMaxBytes
		if nChunks == 0 {
			nChunks = 1
		}
		toPublish = append(toPublish, filePlan{
			path: relpath, ctype: mimeForPath(relpath), shaHex: sha, data: raw,
			nChunks: nChunks, filePath: p,
		})
		return nil
	})
	if err != nil {
		return err
	}
	fmt.Printf("files unchanged (skip): %d\n", len(skipped))
	fmt.Printf("files to publish:       %d\n", len(toPublish))

	fallbackPlanned := false
	if opts.fallback != "" {
		cur, _ := foundry.CastOutput(cfg.FoundryBin, rpc, "call", siteReg,
			"fallbackPath(address)(string)", container)
		cur = strings.Trim(strings.TrimSpace(cur), `"`)
		fallbackPlanned = cur != opts.fallback
		fmt.Printf("fallback: current=%q desired=%q\n", cur, opts.fallback)
	}

	fmt.Println()
	fmt.Println("== plan ==")
	if openPlanned {
		fmt.Printf("open container (fee %s wei)\n", openFee)
	}
	for _, f := range toPublish {
		fmt.Printf("putFile %s (%d chunk(s), %d bytes)\n", f.path, f.nChunks, len(f.data))
	}
	if fallbackPlanned {
		fmt.Printf("setFallback %s\n", opts.fallback)
	}

	manifest := map[string]any{
		"generatedAt": time.Now().UTC().Format(time.RFC3339),
		"chainId":     cfg.ChainID,
		"rpc":         rpc,
		"container":   container,
		"broadcast":   opts.broadcast,
		"skipped":     skipped,
	}
	var planned []string
	for _, f := range toPublish {
		planned = append(planned, f.path)
	}
	manifest["published"] = planned

	if !opts.broadcast {
		fmt.Println()
		fmt.Println("Dry run only — nothing was sent. Re-run with --broadcast to publish.")
		return writeManifest(opts.manifest, manifest)
	}

	if err := publishBroadcast(cfg, rpc, opener, siteReg, container, owner, openPlanned,
		opts.processor, opts.tokenID, openFee, toPublish, fallbackPlanned, opts.fallback); err != nil {
		return err
	}
	manifest["published"] = planned
	return writeManifest(opts.manifest, manifest)
}

func publishBroadcast(cfg *env.Config, rpc, opener, siteReg, container, owner string, openPlanned bool,
	processor, tokenID, openFee string, files []filePlan, fallbackPlanned bool, fallback string) error {

	useImpersonate := chainIsLocalFork(cfg, rpc)
	if useImpersonate {
		if err := foundry.CastRPC(cfg.FoundryBin, rpc, "anvil_impersonateAccount", owner); err != nil {
			return fmt.Errorf("impersonate %s: %w", owner, err)
		}
		defer func() { _ = foundry.CastRPC(cfg.FoundryBin, rpc, "anvil_stopImpersonatingAccount", owner) }()
		_ = foundry.CastRPC(cfg.FoundryBin, rpc, "anvil_setBalance", owner, "0x3635C9ADC5DEA00000")
	}

	send := func(contract, sig, valueWei string, callArgs ...string) error {
		if pk := strings.TrimSpace(os.Getenv("TESTNET_PRIVATE_KEY")); pk != "" {
			return castSendWithKey(cfg.FoundryBin, rpc, pk, contract, sig, valueWei, callArgs...)
		}
		if useImpersonate {
			return foundry.CastSend(cfg.FoundryBin, rpc, owner, contract, sig, valueWei, callArgs...)
		}
		return fmt.Errorf("ABORT: --broadcast needs local Anvil fork or TESTNET_PRIVATE_KEY in .env")
	}

	if openPlanned {
		fmt.Println("Opening container...")
		if err := send(opener, "open(address,uint256)", openFee, processor, tokenID); err != nil {
			return fmt.Errorf("open: %w", err)
		}
	}

	for _, f := range files {
		firstLen := len(f.data)
		if firstLen > chunkMaxBytes {
			firstLen = chunkMaxBytes
		}
		first := "0x" + hex.EncodeToString(f.data[:firstLen])
		fmt.Printf("putFile %s ...\n", f.path)
		if err := send(siteReg, "putFile(address,string,string,bytes32,bytes)",
			"", container, f.path, f.ctype, "0x"+f.shaHex, first); err != nil {
			return fmt.Errorf("putFile %s: %w", f.path, err)
		}
		for c := 1; c < f.nChunks; c++ {
			off := c * chunkMaxBytes
			end := off + chunkMaxBytes
			if end > len(f.data) {
				end = len(f.data)
			}
			chunk := "0x" + hex.EncodeToString(f.data[off:end])
			fmt.Printf("appendChunk %s chunk %d/%d ...\n", f.path, c, f.nChunks)
			if err := send(siteReg, "appendChunk(address,string,uint256,bytes)",
				"", container, f.path, strconv.Itoa(c), chunk); err != nil {
				return fmt.Errorf("appendChunk %s#%d: %w", f.path, c, err)
			}
		}
	}

	if fallbackPlanned {
		fmt.Printf("setFallback %s ...\n", fallback)
		if err := send(siteReg, "setFallback(address,string)", "", container, fallback); err != nil {
			return err
		}
	}
	fmt.Println("Done.")
	return nil
}

func chainIsLocalFork(cfg *env.Config, rpc string) bool {
	if rpc == cfg.LocalRPC || strings.Contains(rpc, "127.0.0.1") || strings.Contains(rpc, "localhost") {
		id, err := foundry.CastOutput(cfg.FoundryBin, rpc, "chain-id")
		return err == nil && id == strconv.FormatUint(cfg.ChainID, 10)
	}
	return false
}

func validateDeWebPath(p string) error {
	for _, seg := range strings.Split(p, "/") {
		if seg == "." || seg == ".." {
			return fmt.Errorf("invalid path segment")
		}
	}
	for _, r := range p {
		if r < 0x20 {
			return fmt.Errorf("control character in path")
		}
	}
	return nil
}

func parseFileInfoMulti(lines []string) (sha string, size uint64, chunks uint64, ok bool) {
	if len(lines) < 5 {
		return "", 0, 0, false
	}
	size, err := env.ParseUintField(lines[0])
	if err != nil {
		return "", 0, 0, false
	}
	sha = strings.Trim(strings.TrimSpace(lines[2]), `"`)
	chunks, err = env.ParseUintField(lines[4])
	if err != nil {
		return "", 0, 0, false
	}
	return sha, size, chunks, true
}

func writeManifest(path string, doc map[string]any) error {
	data, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return err
	}
	fmt.Printf("wrote %s\n", path)
	return nil
}