package env

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"tapeout/apps/shared/paths"
)

const (
	defaultChainID    = 1952
	defaultTestnetRPC = "https://xlayertestrpc.okx.com/terigon"
	defaultMainnetRPC = "https://rpc.xlayer.tech"
	defaultLocalRPC   = "http://127.0.0.1:8545"
	defaultAnvilHost  = "127.0.0.1"
	defaultAnvilPort  = 8545
	defaultViewerPort = 4173
)

// Addresses are TapeKit L2 pins (valid on a mainnet fork).
type Addresses struct {
	Factory         string `json:"factory"`
	Opener          string `json:"opener"`
	SiteRegistry    string `json:"siteRegistry"`
	DomainBinding   string `json:"domainBinding"`
	Create2Deployer string `json:"create2Deployer"`
	Multicall3      string `json:"multicall3"`
}

// Config holds resolved paths and network settings for CLI commands.
type Config struct {
	RepoRoot          string
	ChainID           uint64
	XLayerTestnetRPC  string
	XLayerMainnetRPC  string
	LocalRPC          string
	AnvilForkURL      string
	AnvilHost         string
	AnvilPort         int
	ViewerPort        int
	FoundryBin        string
	Addresses         Addresses
	AddressesJSONPath string
}

const tapehostRepoRootEnv = "TAPEHOST_REPO_ROOT"

// ResolveRepoRoot returns the Tapehost monorepo root (directory containing config/network.json).
// Uses TAPEHOST_REPO_ROOT when set, otherwise walks up from cwd.
func ResolveRepoRoot() (string, error) {
	if r := strings.TrimSpace(os.Getenv(tapehostRepoRootEnv)); r != "" {
		root := filepath.Clean(r)
		if _, err := os.Stat(filepath.Join(root, "config", "network.json")); err != nil {
			return "", fmt.Errorf("%s %q missing config/network.json: %w", tapehostRepoRootEnv, root, err)
		}
		return root, nil
	}
	return FindRepoRoot()
}

// Load discovers the repo root and applies env overrides.
func Load() (*Config, error) {
	root, err := ResolveRepoRoot()
	if err != nil {
		return nil, err
	}
	return LoadFromRoot(root)
}

// LoadFromRoot loads config from a known monorepo root (publish workers pass this explicitly).
func LoadFromRoot(root string) (*Config, error) {
	root = filepath.Clean(strings.TrimSpace(root))
	if root == "" {
		return nil, fmt.Errorf("repo root required")
	}
	if _, err := os.Stat(filepath.Join(root, "config", "network.json")); err != nil {
		return nil, fmt.Errorf("repo root %q missing config/network.json: %w", root, err)
	}
	loadDotEnv(root)
	addrPath := filepath.Join(root, "config", "addresses.mainnet-fork.json")
	data, err := os.ReadFile(addrPath)
	if err != nil {
		return nil, fmt.Errorf("read addresses: %w", err)
	}
	var addrs Addresses
	if err := json.Unmarshal(data, &addrs); err != nil {
		return nil, fmt.Errorf("parse addresses: %w", err)
	}

	chainID := uint64(defaultChainID)
	if s := os.Getenv("CHAIN_ID"); s != "" {
		n, err := strconv.ParseUint(s, 10, 64)
		if err != nil {
			return nil, fmt.Errorf("invalid CHAIN_ID %q: %w", s, err)
		}
		chainID = n
	}

	mainnetRPC := EnvOr("X_LAYER_MAINNET_RPC", defaultMainnetRPC)
	port := defaultAnvilPort
	if s := os.Getenv("ANVIL_PORT"); s != "" {
		if p, err := strconv.Atoi(s); err == nil {
			port = p
		}
	}
	viewerPort := defaultViewerPort
	if s := os.Getenv("LOCAL_VIEWER_PORT"); s != "" {
		if p, err := strconv.Atoi(s); err == nil {
			viewerPort = p
		}
	}

	testnetRPC := harmonizeXLayerTestnetRPC(EnvOr("X_LAYER_TESTNET_RPC", defaultTestnetRPC))

	cfg := &Config{
		RepoRoot:          root,
		ChainID:           chainID,
		XLayerTestnetRPC:  testnetRPC,
		XLayerMainnetRPC:  mainnetRPC,
		LocalRPC:          EnvOr("LOCAL_RPC", defaultLocalRPC),
		AnvilForkURL:      EnvOr("ANVIL_FORK_URL", mainnetRPC),
		AnvilHost:         EnvOr("ANVIL_HOST", defaultAnvilHost),
		AnvilPort:         port,
		ViewerPort:        viewerPort,
		FoundryBin:        EnvOr("FOUNDRY_BIN", defaultFoundryBin()),
		Addresses:         addrs,
		AddressesJSONPath: addrPath,
	}
	return cfg, nil
}

func EnvOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// harmonizeXLayerTestnetRPC matches tapehost-api operator publish (Terigon path for indexing).
func harmonizeXLayerTestnetRPC(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return defaultTestnetRPC
	}
	if raw == "https://testrpc.xlayer.tech" {
		return "https://testrpc.xlayer.tech/terigon"
	}
	return raw
}

func loadDotEnv(root string) {
	vars := map[string]string{}
	for _, name := range []string{".env", ".env.local"} {
		mergeDotEnvFile(filepath.Join(root, name), vars)
	}
	for k, v := range vars {
		if os.Getenv(k) == "" {
			_ = os.Setenv(k, v)
		}
	}
}

func mergeDotEnvFile(path string, dest map[string]string) {
	data, err := os.ReadFile(path)
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		eq := strings.IndexByte(line, '=')
		if eq <= 0 {
			continue
		}
		key := strings.TrimSpace(line[:eq])
		val := strings.TrimSpace(line[eq+1:])
		if len(val) >= 2 {
			if val[0] == '"' && val[len(val)-1] == '"' {
				val = val[1 : len(val)-1]
			} else if val[0] == '\'' && val[len(val)-1] == '\'' {
				val = val[1 : len(val)-1]
			}
		}
		if key != "" {
			dest[key] = val
		}
	}
}

func defaultFoundryBin() string {
	home, _ := os.UserHomeDir()
	if home != "" {
		return filepath.Join(home, ".foundry", "bin")
	}
	return ""
}

// FindRepoRoot walks up from cwd until config/network.json exists.
func FindRepoRoot() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for {
		if _, err := os.Stat(filepath.Join(dir, "config", "network.json")); err == nil {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return "", fmt.Errorf("repo root not found (no config/network.json above cwd)")
}

// LocalAnvilRPC returns FORGE_RPC_URL or LOCAL_RPC.
func LocalAnvilRPC() string {
	if u := os.Getenv("FORGE_RPC_URL"); u != "" {
		return u
	}
	return EnvOr("LOCAL_RPC", defaultLocalRPC)
}

// TestnetPrivateKey reads TESTNET_PRIVATE_KEY or apps/deweb-deployer/testnet-wallet.txt.
func TestnetPrivateKey(repoRoot string) (string, error) {
	if pk := strings.TrimSpace(os.Getenv("TESTNET_PRIVATE_KEY")); pk != "" {
		return pk, nil
	}
	for _, path := range []string{
		filepath.Join(repoRoot, paths.DewebDeployer, "testnet-wallet.txt"),
		filepath.Join(repoRoot, "testnet-wallet.txt"),
	} {
		data, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		lines := strings.Split(strings.TrimSpace(string(data)), "\n")
		for _, line := range lines {
			line = strings.TrimSpace(line)
			if strings.HasPrefix(line, "0x") && len(line) >= 66 {
				return line, nil
			}
			if !strings.HasPrefix(line, "0x") && len(line) == 64 {
				return "0x" + line, nil
			}
		}
	}
	return "", fmt.Errorf("set TESTNET_PRIVATE_KEY in .env (see .env.example) or write %s/testnet-wallet.txt — see README",
		paths.DewebDeployer)
}