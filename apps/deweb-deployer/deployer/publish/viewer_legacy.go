package publish

import (
	"encoding/json"
	"os"

	"tapeout/apps/shared/paths"
)

// PatchTestnetViewerDefaults updates global viewer JSON (legacy proof tooling only).
// Hosting must not call this except via PublishRequest.PatchViewerDefaults.
func PatchTestnetViewerDefaults(root, container, tokenID string) error {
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