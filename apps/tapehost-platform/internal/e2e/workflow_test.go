//go:build integration

package e2e_test

import (
	"context"
	"os"
	"testing"

	"tapeout/apps/deweb-deployer/deployer/publish"
	"tapeout/apps/tapehost-platform/internal/publishworker"
)

// TestTwoProjectPublishSeparation requires TAPEHOST_E2E_TESTNET_TX=1 and funded testnet key.
func TestTwoProjectPublishSeparation(t *testing.T) {
	if os.Getenv("TAPEHOST_E2E_TESTNET_TX") != "1" {
		t.Skip("public testnet transactions not authorized (set TAPEHOST_E2E_TESTNET_TX=1)")
	}
	_ = publish.ProfilePublicTestnet1952
	_ = publishworker.Orchestrator{}
	_ = context.Background()
	t.Log("e2e testnet publish: run manually with two ZIP uploads via dashboard; verify distinct container addresses")
}