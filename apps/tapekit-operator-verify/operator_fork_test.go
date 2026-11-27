package operatorverify_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"tapeout/apps/shared/foundry"
)

// Pinned X Layer mainnet (196) TapeKit — vendor/TapeKit/kernel/src/config.js
const (
	processor     = "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355"
	opener        = "0x536adD8F30f03b69f6fbF29d425A816A0dC50106"
	siteRegistry  = "0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6"
	domainBinding = "0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9"
	tokenID       = "6"

	errNotEditor    = "0d2b8cf7"
	errNotActivated = "037c597f"
	errNotOwner     = "30cd7471"
)

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return "0x" + hex.EncodeToString(sum[:])
}

func verifyRPC(t *testing.T) string {
	t.Helper()
	rpc := strings.TrimSpace(os.Getenv("TAPEKIT_OPERATOR_VERIFY_RPC"))
	if rpc == "" {
		rpc = "http://127.0.0.1:18545"
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, rpc, strings.NewReader(`{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}`))
	if err != nil {
		t.Skip(err)
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Skip("TAPEKIT_OPERATOR_VERIFY_RPC not reachable (start: anvil --chain-id 196 --fork-url https://rpc.xlayer.tech --port 18545): ", err)
	}
	_ = res.Body.Close()
	if res.StatusCode/100 != 2 {
		t.Skip("RPC status ", res.StatusCode)
	}
	return rpc
}

func forgeBin(t *testing.T) string {
	t.Helper()
	bin := os.Getenv("FOUNDRY_BIN")
	if _, err := foundry.Tool(bin, "cast"); err != nil {
		t.Skip(err)
	}
	return bin
}

func call(t *testing.T, bin, rpc, contract, sig string, args ...string) string {
	t.Helper()
	out, err := foundry.CastOutput(bin, rpc, append([]string{"call", contract, sig}, args...)...)
	if err != nil {
		t.Fatalf("call %s: %v", sig, err)
	}
	return strings.TrimSpace(out)
}

func callExpectRevert(t *testing.T, bin, rpc, contract, sig string, wantSel string, args ...string) {
	t.Helper()
	callExpectRevertFrom(t, bin, rpc, "", contract, sig, wantSel, args...)
}

func callExpectRevertFrom(t *testing.T, bin, rpc, from, contract, sig string, wantSel string, args ...string) {
	t.Helper()
	cmd := []string{"call"}
	if from != "" {
		cmd = append(cmd, "--from", from)
	}
	cmd = append(cmd, contract, sig)
	cmd = append(cmd, args...)
	_, err := foundry.CastOutput(bin, rpc, cmd...)
	if err == nil {
		t.Fatalf("expected revert for %s", sig)
	}
	msg := strings.ToLower(err.Error())
	if wantSel != "" && !strings.Contains(msg, wantSel) {
		t.Fatalf("revert %q; want selector %s", err.Error(), wantSel)
	}
}

func impersonate(t *testing.T, bin, rpc, addr string) {
	t.Helper()
	if err := foundry.CastRPC(bin, rpc, "anvil_setBalance", addr, "0x3635C9ADC5DEA00000"); err != nil {
		t.Fatalf("setBalance: %v", err)
	}
	if err := foundry.CastRPC(bin, rpc, "anvil_impersonateAccount", addr); err != nil {
		t.Fatalf("impersonate: %v", err)
	}
}

func send(t *testing.T, bin, rpc, from, contract, sig, valueWei string, args ...string) string {
	t.Helper()
	hash, err := foundry.CastSendTx(bin, rpc, from, contract, sig, valueWei, args...)
	if err != nil {
		t.Fatalf("send %s: %v", sig, err)
	}
	if hash == "" {
		t.Fatalf("empty tx hash for %s", sig)
	}
	return hash
}

func sendExpectRevert(t *testing.T, bin, rpc, from, contract, sig, valueWei string, wantSel string, args ...string) {
	t.Helper()
	_, err := foundry.CastSendTx(bin, rpc, from, contract, sig, valueWei, args...)
	if err == nil {
		t.Fatalf("expected send revert for %s", sig)
	}
	if wantSel != "" && !strings.Contains(strings.ToLower(err.Error()), wantSel) {
		t.Fatalf("send error %q; want %s", err.Error(), wantSel)
	}
}

func holderAndContainer(t *testing.T, bin, rpc string) (holder, container string) {
	t.Helper()
	holder = call(t, bin, rpc, processor, "ownerOf(uint256)(address)", tokenID)
	container = call(t, bin, rpc, opener, "accountOf(address,uint256)(address)", processor, tokenID)
	if holder == "" || container == "" {
		t.Fatal("fixture unavailable on fork")
	}
	return holder, container
}

func TestSiteRegistryImplementationPin(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	const implSlot = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"
	out, err := foundry.CastOutput(bin, rpc, "storage", siteRegistry, implSlot)
	if err != nil {
		t.Fatal(err)
	}
	slot := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(out)), "0x")
	if len(slot) < 40 {
		t.Fatalf("bad impl slot: %q", out)
	}
	impl := "0x" + slot[len(slot)-40:]
	want := strings.ToLower("0xa85c4143d1d4a77f54b8e4ecc9e6d1418afea45f")
	if impl != want {
		t.Fatalf("impl %s want %s", impl, want)
	}
}

func TestSetOperatorOperatorCanPutFile(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x00000000000000000000000000000000000000c0"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "604800")

	payload := []byte("tapehost-stage0-go")
	sha := sha256Hex(payload)
	send(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/tapehost/go.txt", "text/plain", sha, "0x"+hex.EncodeToString(payload))

	info, err := foundry.CastOutput(bin, rpc, "call", siteRegistry,
		"fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)", container, "/tapehost/go.txt")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(info, "text/plain") {
		t.Fatalf("fileInfo: %s", info)
	}
}

func TestUnauthorizedOperatorPutFileReverts(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x00000000000000000000000000000000000000c1"
	stranger := "0x00000000000000000000000000000000000000c2"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "3600")
	impersonate(t, bin, rpc, stranger)

	sendExpectRevert(t, bin, rpc, stranger, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", errNotOwner,
		container, "/bad.txt", "text/plain", "0x"+hex.EncodeToString(make([]byte, 32)), "0x41")
}

func TestOperatorAppendChunkSetFallbackRemoveFile(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x00000000000000000000000000000000000000d0"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "604800")

	path := "/ops/chunk-go.txt"
	first := []byte("a")
	sha := sha256Hex(first)
	send(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, path, "text/plain", sha, "0x"+hex.EncodeToString(first))
	send(t, bin, rpc, operator, siteRegistry, "appendChunk(address,string,uint256,bytes)", "", container, path, "1", "0x62")
	send(t, bin, rpc, operator, siteRegistry, "setFallback(address,string)", "", container, path)
	send(t, bin, rpc, operator, siteRegistry, "removeFile(address,string)", "", container, path)
}

func TestExpiredOperatorPutFileReverts(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x00000000000000000000000000000000000000d1"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "2")

	payload := []byte("ok")
	sha := sha256Hex(payload)
	send(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/ttl/ok.txt", "text/plain", sha, "0x"+hex.EncodeToString(payload))

	_ = foundry.CastRPC(bin, rpc, "evm_increaseTime", "5")
	_ = foundry.CastRPC(bin, rpc, "evm_mine")

	bad := []byte("no")
	sendExpectRevert(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", errNotOwner,
		container, "/ttl/expired.txt", "text/plain", sha256Hex(bad), "0x"+hex.EncodeToString(bad))
}

func TestRevokeOperatorZeroAddress(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x00000000000000000000000000000000000000e0"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "604800")
	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, "0x0000000000000000000000000000000000000000", "0")

	sha := sha256Hex([]byte("2"))
	sendExpectRevert(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", errNotOwner,
		container, "/revoke.txt", "text/plain", sha, "0x32")
}

func TestRevokeOperatorZeroTTL(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x00000000000000000000000000000000000000e1"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "604800")
	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "0")

	sha := sha256Hex([]byte("x"))
	sendExpectRevert(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", errNotOwner,
		container, "/revoke-ttl0.txt", "text/plain", sha, "0x78")
}

func TestOperatorCannotTransferNft(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	_ = container
	operator := "0x00000000000000000000000000000000000000f0"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "3600")

	sendExpectRevert(t, bin, rpc, operator, processor, "transferFrom(address,address,uint256)", "", "177e802f",
		holder, operator, tokenID)
}

func TestOperatorCannotGrantAnotherOperator(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x00000000000000000000000000000000000000f1"
	rogue := "0x00000000000000000000000000000000000000f2"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "3600")
	sendExpectRevert(t, bin, rpc, operator, siteRegistry, "setOperator(address,address,uint256)", "", errNotOwner,
		container, rogue, "3600")
}

func TestStrangerCannotSetOperator(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	_, container := holderAndContainer(t, bin, rpc)
	stranger := "0x0000000000000000000000000000000000000bad"
	impersonate(t, bin, rpc, stranger)

	sendExpectRevert(t, bin, rpc, stranger, siteRegistry, "setOperator(address,address,uint256)", "", errNotOwner,
		container, "0x00000000000000000000000000000000000000aa", "60")
}

func TestOperatorCannotBindDomain(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x0000000000000000000000000000000000000b01"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "3600")
	sendExpectRevert(t, bin, rpc, operator, domainBinding, "bind(string,address,uint256)", "1000000000000000", "",
		fmt.Sprintf("test.%s.tape", tokenID), container, "1")
}

func repoRoot(t *testing.T) string {
	t.Helper()
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			t.Fatal("go.mod not found")
		}
		dir = parent
	}
}

func deploySmartAccountStub(t *testing.T, rpc, deployer string) string {
	t.Helper()
	repo := filepath.Join(repoRoot(t), "apps", "tapekit-operator-verify")
	const anvilDeployerKey = "0xac0974bec39a17e36ba4a836bc6b8982461195290f26a66e6662527e14c88d9"
	cmd := exec.Command("forge", "create", "src/SmartAccountStub.sol:SmartAccountStub",
		"--constructor-args", deployer,
		"--rpc-url", rpc,
		"--private-key", anvilDeployerKey,
	)
	cmd.Dir = repo
	cmd.Env = append(os.Environ(), "ETH_RPC_URL="+rpc)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Skipf("forge create SmartAccountStub (need local anvil + cwd %s): %v\n%s", repo, err, out)
	}
	for _, line := range strings.Split(string(out), "\n") {
		if strings.Contains(line, "Deployed to:") {
			fields := strings.Fields(line)
			return fields[len(fields)-1]
		}
	}
	t.Skipf("could not parse forge create output: %s", out)
	return ""
}

func TestContractHolderSetOperatorRevertsNotActivated(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)

	deployer := "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
	impersonate(t, bin, rpc, deployer)
	contractHolder := deploySmartAccountStub(t, rpc, deployer)

	impersonate(t, bin, rpc, holder)
	send(t, bin, rpc, holder, processor, "transferFrom(address,address,uint256)", "", holder, contractHolder, tokenID)
	if got := call(t, bin, rpc, processor, "ownerOf(uint256)(address)", tokenID); !strings.EqualFold(got, contractHolder) {
		t.Fatalf("ownerOf after transfer: %s want %s", got, contractHolder)
	}

	calldata, err := foundry.CastOutput(bin, "", "calldata", "setOperator(address,address,uint256)", container,
		"0x00000000000000000000000000000000000000aa", "60")
	if err != nil {
		t.Fatal(err)
	}
	calldata = strings.TrimSpace(calldata)
	impersonate(t, bin, rpc, deployer)
	sendExpectRevert(t, bin, rpc, deployer, contractHolder, "execute(address,uint256,bytes)", "", errNotActivated,
		siteRegistry, "0", calldata)
}

func TestNftTransferDoesNotAutoRevokeOperator_VERIFIED(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	operator := "0x0000000000000000000000000000000000000e02"
	newHolder := "0x0000000000000000000000000000000000000e03"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, operator)
	impersonate(t, bin, rpc, newHolder)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, operator, "604800")
	body := []byte("before")
	send(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/xfer/before.txt", "text/plain",
		sha256Hex(body), "0x"+hex.EncodeToString(body))

	send(t, bin, rpc, holder, processor, "transferFrom(address,address,uint256)", "", holder, newHolder, tokenID)
	if got := call(t, bin, rpc, processor, "ownerOf(uint256)(address)", tokenID); !strings.EqualFold(got, newHolder) {
		t.Fatalf("ownerOf after transfer: %s", got)
	}

	body2 := []byte("after")
	send(t, bin, rpc, operator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/xfer/after.txt", "text/plain",
		sha256Hex(body2), "0x"+hex.EncodeToString(body2))
}