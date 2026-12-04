package deployer

import (
	"fmt"
	"os"
	"regexp"
	"strings"

	"tapeout/apps/shared/foundry"
)

func normalizePK(pk string) string {
	pk = strings.TrimSpace(pk)
	if strings.HasPrefix(pk, "0x") {
		return pk
	}
	return "0x" + pk
}

func parseDeployBroadcast(path string) (map[string]string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	re := regexp.MustCompile(`"contractName":\s*"([^"]+)"[^}]*"contractAddress":\s*"(0x[0-9a-fA-F]{40})"`)
	matches := re.FindAllStringSubmatch(string(data), -1)
	out := map[string]string{}
	keyFor := map[string]string{
		"TapeoutTestnetSiteRegistry": "siteRegistry",
		"TapeoutTestnetFactory":      "factory",
		"TapeoutTestnetProcessor":   "processor",
		"TapeoutTestnetOpener":       "opener",
		"TapeoutTestnetDomainBinding": "domainBinding",
		"TapekitL2ParityProcessor":  "processor",
		"TapekitL2ParityTransistors": "transistors",
		"TapekitL2ParityOpener":     "opener",
	}
	for _, m := range matches {
		if k, ok := keyFor[m[1]]; ok {
			out[k] = m[2]
		}
	}
	if out["siteRegistry"] == "" || out["opener"] == "" || out["domainBinding"] == "" {
		return nil, fmt.Errorf("missing contracts in %s", path)
	}
	return out, nil
}

func castSendWithKey(bin, rpc, pk, contract, sig, valueWei string, callArgs ...string) error {
	_, err := foundry.CastSendWithKeyTx(bin, rpc, pk, contract, sig, valueWei, callArgs...)
	return err
}