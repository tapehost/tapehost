package env

import (
	"os"
	"path/filepath"
	"testing"
)

func TestHarmonizeXLayerTestnetRPC(t *testing.T) {
	if got := harmonizeXLayerTestnetRPC(""); got != defaultTestnetRPC {
		t.Fatalf("empty: got %q", got)
	}
	if got := harmonizeXLayerTestnetRPC("https://testrpc.xlayer.tech"); got != "https://testrpc.xlayer.tech/terigon" {
		t.Fatalf("bare testrpc: got %q", got)
	}
	keep := "https://xlayertestrpc.okx.com/terigon"
	if got := harmonizeXLayerTestnetRPC(keep); got != keep {
		t.Fatalf("okx: got %q", got)
	}
}

func TestResolveRepoRootFromEnv(t *testing.T) {
	dir := t.TempDir()
	cfgDir := filepath.Join(dir, "config")
	if err := os.MkdirAll(cfgDir, 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(cfgDir, "network.json"), []byte(`{"chainId":1952}`), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Setenv(tapehostRepoRootEnv, dir)
	root, err := ResolveRepoRoot()
	if err != nil {
		t.Fatal(err)
	}
	if root != dir {
		t.Fatalf("got %q want %q", root, dir)
	}
}