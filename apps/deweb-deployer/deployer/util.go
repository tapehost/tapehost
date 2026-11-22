package deployer

import (
	"fmt"
	"os"
	"os/exec"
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
	re := regexp.MustCompile(`"contractName":\s*"TapeoutTestnet(\w+)"[^}]*"contractAddress":\s*"(0x[0-9a-fA-F]{40})"`)
	matches := re.FindAllStringSubmatch(string(data), -1)
	out := map[string]string{}
	keyFor := map[string]string{
		"SiteRegistry": "siteRegistry",
		"Factory":      "factory",
		"Processor":    "processor",
		"Opener":       "opener",
	}
	for _, m := range matches {
		if k, ok := keyFor[m[1]]; ok {
			out[k] = m[2]
		}
	}
	if out["siteRegistry"] == "" || out["opener"] == "" {
		return nil, fmt.Errorf("missing contracts in %s", path)
	}
	return out, nil
}

func castSendWithKey(bin, rpc, pk, contract, sig, valueWei string, callArgs ...string) error {
	cast, err := foundry.Tool(bin, "cast")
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