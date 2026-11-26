package operatorverify_test

import (
	"encoding/hex"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"tapeout/apps/shared/foundry"
)

const anvilDeployerKey = "0xac0974bec39a17e36ba4a836bc6b8982461195290f26a66e6662527e14c88d9"

func deployExec7702(t *testing.T, rpc string) string {
	t.Helper()
	repo := filepath.Join(repoRoot(t), "apps", "tapekit-operator-verify")
	cmd := exec.Command("forge", "create", "src/Exec7702.sol:Exec7702",
		"--rpc-url", rpc,
		"--private-key", anvilDeployerKey,
	)
	cmd.Dir = repo
	cmd.Env = append(os.Environ(), "ETH_RPC_URL="+rpc)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Skipf("forge create Exec7702: %v\n%s", err, out)
	}
	for _, line := range strings.Split(string(out), "\n") {
		if strings.Contains(line, "Deployed to:") {
			fields := strings.Fields(line)
			return fields[len(fields)-1]
		}
	}
	t.Skipf("could not parse Exec7702 deploy: %s", out)
	return ""
}

// Stage 5 spike: EIP-7702 delegation on local mainnet fork (chain 196 → anvil reports 196).
// If SiteRegistry still reverts NotActivated(), EOA-with-delegation is not treated as an eligible holder editor.
func TestEIP7702DelegatedEOASetOperatorOnFork(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	delegate := deployExec7702(t, rpc)

	customerEOA := "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
	operator := "0x0000000000000000000000000000000000000c3"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, customerEOA)

	send(t, bin, rpc, holder, processor, "transferFrom(address,address,uint256)", "", holder, customerEOA, tokenID)
	if got := call(t, bin, rpc, processor, "ownerOf(uint256)(address)", tokenID); !strings.EqualFold(got, customerEOA) {
		t.Fatalf("ownerOf after transfer to customer EOA: %s want %s", got, customerEOA)
	}

	calldata, err := foundry.CastOutput(bin, "", "calldata", "setOperator(address,address,uint256)", container,
		operator, "604800")
	if err != nil {
		t.Fatal(err)
	}
	calldata = strings.TrimSpace(calldata)

	// EIP-7702 authorization: delegate Exec7702 bytecode to customer EOA for this tx.
	authAddr := delegate
	_, err = foundry.CastOutput(bin, rpc,
		"send", "--private-key", anvilDeployerKey, customerEOA,
		siteRegistry, "setOperator(address,address,uint256)",
		"--auth", authAddr,
		container, operator, "604800",
	)
	if err != nil {
		msg := strings.ToLower(err.Error())
		if strings.Contains(msg, errNotActivated) {
			t.Fatalf("7702-delegated EOA setOperator reverted NotActivated (holder=%s delegate=%s): %v", customerEOA, delegate, err)
		}
		if strings.Contains(msg, "unsupported") || strings.Contains(msg, "authorization") || strings.Contains(msg, "invalid transaction") {
			t.Skipf("fork/RPC does not accept EIP-7702 tx for customer EOA: %v", err)
		}
		t.Fatalf("7702 setOperator failed: %v", err)
	}

	payload := []byte("stage5-7702")
	sha := sha256Hex(payload)
	send(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/stage5/7702.txt", "text/plain", sha, "0x"+hex.EncodeToString(payload))
}