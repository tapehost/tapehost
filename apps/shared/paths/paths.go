// Package paths resolves monorepo layout under apps/.
package paths

import "path/filepath"

const (
	DewebViewer      = "apps/deweb-viewer"
	TestnetContracts = "apps/testnet-contracts"
	DewebDeployer    = "apps/deweb-deployer"
)

func DewebViewerWeb(root string) string {
	return filepath.Join(root, DewebViewer, "web")
}

func DewebViewerConfig(root string) string {
	return filepath.Join(root, DewebViewer, "config")
}

func LocalViewerURL(port int) string {
	return "http://127.0.0.1:" + itoa(port) + "/apps/deweb-viewer/web/local-viewer/"
}

func TestnetViewerURL(port int) string {
	return "http://127.0.0.1:" + itoa(port) + "/apps/deweb-viewer/web/testnet-viewer/"
}

func TestnetContractsDir(root string) string {
	return filepath.Join(root, TestnetContracts)
}

func TestnetAddressesJSON(root string) string {
	return filepath.Join(root, TestnetContracts, "config", "addresses.testnet.json")
}

func TestnetViewerJSON(root string) string {
	return filepath.Join(root, DewebViewer, "config", "testnet-viewer.json")
}

func ProofSiteDir(root string) string {
	return filepath.Join(root, DewebDeployer, "fixtures", "proof-site")
}

func DeployBroadcast(root string, chainID uint64) string {
	return filepath.Join(root, TestnetContracts, "broadcast", "DeployTestnet.s.sol",
		formatUint(chainID), "run-latest.json")
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b [20]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	return string(b[i:])
}

func formatUint(n uint64) string {
	if n == 0 {
		return "0"
	}
	var b [20]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	return string(b[i:])
}