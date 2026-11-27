package operatorverify_test

import (
	"encoding/hex"
	"strings"
	"testing"

	"tapeout/apps/shared/foundry"
)

// Stage 6: customer grant / revoke / expiry / NFT transfer semantics on production SiteRegistry fork.

func TestStage6_CustomerGrantOperatorLifecycle(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	tapehostOperator := "0x0000000000000000000000000000000000000a06"
	newHolder := "0x0000000000000000000000000000000000000a07"
	stranger := "0x0000000000000000000000000000000000000a08"

	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, tapehostOperator)
	impersonate(t, bin, rpc, newHolder)
	impersonate(t, bin, rpc, stranger)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, tapehostOperator, "3600")

	payload := []byte("stage6-delegation")
	sha := sha256Hex(payload)
	send(t, bin, rpc, tapehostOperator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/stage6/ok.txt", "text/plain", sha, "0x"+hex.EncodeToString(payload))

	wrongOp := "0x0000000000000000000000000000000000000a09"
	impersonate(t, bin, rpc, wrongOp)
	sendExpectRevert(t, bin, rpc, wrongOp, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", errNotOwner,
		container, "/stage6/bad.txt", "text/plain", sha, "0x31")
}

func TestStage6_RevokeBlocksPublishing(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	tapehostOperator := "0x0000000000000000000000000000000000000b06"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, tapehostOperator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, tapehostOperator, "604800")
	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, "0x0000000000000000000000000000000000000000", "0")

	sha := sha256Hex([]byte("after-revoke"))
	sendExpectRevert(t, bin, rpc, tapehostOperator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", errNotOwner,
		container, "/stage6/revoked.txt", "text/plain", sha, "0x72")
}

func TestStage6_NftTransferOperatorStillActive_VERIFIED(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	tapehostOperator := "0x0000000000000000000000000000000000000c06"
	newHolder := "0x0000000000000000000000000000000000000c07"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, tapehostOperator)
	impersonate(t, bin, rpc, newHolder)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, tapehostOperator, "604800")

	before := []byte("before-xfer")
	send(t, bin, rpc, tapehostOperator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/stage6/before-xfer.txt", "text/plain",
		sha256Hex(before), "0x"+hex.EncodeToString(before))

	send(t, bin, rpc, holder, processor, "transferFrom(address,address,uint256)", "", holder, newHolder, tokenID)
	if got := call(t, bin, rpc, processor, "ownerOf(uint256)(address)", tokenID); !strings.EqualFold(got, newHolder) {
		t.Fatalf("ownerOf after transfer: got %s want %s", got, newHolder)
	}

	after := []byte("after-xfer")
	send(t, bin, rpc, tapehostOperator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", container, "/stage6/after-xfer.txt", "text/plain",
		sha256Hex(after), "0x"+hex.EncodeToString(after))
}

func TestStage6_ExpiredOperatorRejected(t *testing.T) {
	rpc := verifyRPC(t)
	bin := forgeBin(t)
	holder, container := holderAndContainer(t, bin, rpc)
	tapehostOperator := "0x0000000000000000000000000000000000000d06"
	impersonate(t, bin, rpc, holder)
	impersonate(t, bin, rpc, tapehostOperator)

	send(t, bin, rpc, holder, siteRegistry, "setOperator(address,address,uint256)", "", container, tapehostOperator, "2")
	_ = foundry.CastRPC(bin, rpc, "evm_increaseTime", "5")
	_ = foundry.CastRPC(bin, rpc, "evm_mine")

	sha := sha256Hex([]byte("expired"))
	sendExpectRevert(t, bin, rpc, tapehostOperator, siteRegistry, "putFile(address,string,string,bytes32,bytes)", "", errNotOwner,
		container, "/stage6/expired.txt", "text/plain", sha, "0x11")
}
