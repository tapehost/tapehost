package foundry

import "testing"

func TestExtractCastTxHash_prefersTransactionHash(t *testing.T) {
	out := `status               0 (failed)
transactionHash      0x42daa12ea3151da3541165573a6a74ce9be0798bcfcbcf38259046cd20340dcb
revertReason         bad opcode, data: "0x08c379a00000000000000000000000000000000000000000000000000000000000000020000000000000000000000000000000000000000000000000000000000000000a626164206f70636f646500000000000000000000000000000000000000000000"
`
	got := ExtractCastTxHash(out)
	want := "0x42daa12ea3151da3541165573a6a74ce9be0798bcfcbcf38259046cd20340dcb"
	if got != want {
		t.Fatalf("got %q want %q", got, want)
	}
}

func TestIsLikelyTxHash_rejectsErrorBlob(t *testing.T) {
	blob := "0x08c379a000000000000000000000000000000000000000000000000000000000"
	if IsLikelyTxHash(blob) {
		t.Fatal("expected Error(string) blob to be rejected")
	}
}