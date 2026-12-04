package publish

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"tapeout/apps/shared/env"
)

const defaultMainnet196Processor = "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355"

const mainnet196AddressesRelPath = "config/addresses.mainnet-fork.json"

func loadMainnet196Addrs(root string) (harnessAddrs, error) {
	cfg, err := env.Load()
	if err != nil {
		return harnessAddrs{}, err
	}
	if root == "" {
		root = cfg.RepoRoot
	}
	path := filepath.Join(root, mainnet196AddressesRelPath)
	data, err := os.ReadFile(path)
	if err != nil {
		return harnessAddrs{}, err
	}
	var raw struct {
		Factory       string `json:"factory"`
		Opener        string `json:"opener"`
		SiteRegistry  string `json:"siteRegistry"`
		DomainBinding string `json:"domainBinding"`
		Processor     string `json:"processor"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return harnessAddrs{}, err
	}
	processor := strings.TrimSpace(raw.Processor)
	if processor == "" {
		processor = defaultMainnet196Processor
	}
	factory := strings.TrimSpace(raw.Factory)
	out := harnessAddrs{
		Factory:       factory,
		Opener:        strings.TrimSpace(raw.Opener),
		SiteRegistry:  strings.TrimSpace(raw.SiteRegistry),
		DomainBinding: strings.TrimSpace(raw.DomainBinding),
		Processor:     processor,
	}
	if out.SiteRegistry == "" || out.Opener == "" || out.Processor == "" || out.Factory == "" {
		return harnessAddrs{}, fmt.Errorf("incomplete %s for mainnet", path)
	}
	return out, nil
}

func loadAddrsForOperatorProfile(root string, profile NetworkProfile) (harnessAddrs, error) {
	if profile == ProfileOperatorMainnet196 {
		return loadMainnet196Addrs(root)
	}
	return loadHarnessAddrs(root)
}