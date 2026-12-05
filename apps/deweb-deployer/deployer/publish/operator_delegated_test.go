package publish

import (
	"context"
	"reflect"
	"testing"
)

func TestParseCastStringArray(t *testing.T) {
	if got := parseCastStringArray("[]"); len(got) != 0 {
		t.Fatalf("expected empty slice, got %v", got)
	}
	got := parseCastStringArray(`["index.html", "assets/index-abc.js"]`)
	want := []string{"index.html", "assets/index-abc.js"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	got2 := parseCastStringArray(`[index.html, assets/app.js]`)
	want2 := []string{"index.html", "assets/app.js"}
	if !reflect.DeepEqual(got2, want2) {
		t.Fatalf("got %v, want %v", got2, want2)
	}
}

// deferredIndexChain models RPC state lag: putFile succeeds but fileInfo is empty briefly.
type deferredIndexChain struct {
	mockChain
	indexAfter int
	seenInfo   int
}

func (d *deferredIndexChain) Call(ctx context.Context, contract, sig string, args ...string) (string, error) {
	if sig == "fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)" {
		d.seenInfo++
		if d.seenInfo <= d.indexAfter {
			return "0\n\"\"\n0x0000000000000000000000000000000000000000000000000000000000000000\n0\n0", nil
		}
	}
	return d.mockChain.Call(ctx, contract, sig, args...)
}

func TestWaitOperatorFileOnRegistryAfterRPCLag(t *testing.T) {
	t.Parallel()
	mc := &deferredIndexChain{
		mockChain: mockChain{
			chainID: 1952,
			opened:  true,
			files: map[string]struct {
				sha  string
				size int
			}{},
		},
		indexAfter: 2,
	}
	art := Artifact{
		RelPath:   "404.html",
		Bytes:     []byte("<html>404</html>"),
		SHA256Hex: SHA256Of([]byte("<html>404</html>")),
	}
	mc.files["404.html"] = struct {
		sha  string
		size int
	}{sha: "0x" + art.SHA256Hex, size: len(art.Bytes)}

	ok, err := waitOperatorFileOnRegistry(context.Background(), mc, "0xreg", "0xcontainer", art)
	if err != nil {
		t.Fatalf("wait: %v", err)
	}
	if !ok {
		t.Fatal("expected verified after lag")
	}
	if mc.seenInfo <= 2 {
		t.Fatalf("expected multiple fileInfo polls, got %d", mc.seenInfo)
	}
}

func TestFindStalePaths(t *testing.T) {
	existing := []string{"index.html", "assets/old-123.js", "deleted.css", "assets/old-123.js"}
	arts := []Artifact{
		{RelPath: "index.html"},
		{RelPath: "assets/new-456.js"},
	}
	got := findStalePaths(existing, arts)
	want := []string{"assets/old-123.js", "deleted.css"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}
