package publish

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

type mockChain struct {
	chainID    uint64
	calls      int
	failOnPutN int
	puts       int
	container  string
	opened     bool
	tokenNext  uint64
	files      map[string]struct {
		sha  string
		size int
	}
}

func (m *mockChain) ChainID(ctx context.Context) (uint64, error) {
	_ = ctx
	return m.chainID, nil
}

func (m *mockChain) Call(ctx context.Context, contract, sig string, args ...string) (string, error) {
	_ = ctx
	m.calls++
	switch {
	case len(args) >= 2 && sig == "isOpened(address,uint256)(bool)":
		if m.opened {
			return "true", nil
		}
		return "false", nil
	case sig == "accountOf(address,uint256)(address)":
		if m.container == "" {
			m.container = "0x000000000000000000000000000000000000c0ffee"
		}
		return m.container, nil
	case sig == "ownerOf(uint256)(address)":
		return "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266", nil
	case sig == "nextTokenId()(uint256)":
		if m.tokenNext == 0 {
			m.tokenNext = 1
		}
		return fmt.Sprintf("%d", m.tokenNext), nil
	case sig == "isOpenedContainer(address)(bool)":
		if m.opened {
			return "true", nil
		}
		return "false", nil
	case sig == "fileInfo(address,string)(uint32,string,bytes32,uint40,uint256)":
		path := args[1]
		if m.files != nil {
			if f, ok := m.files[path]; ok {
				return fmt.Sprintf("%d\n\"text/html\"\n%s\n1\n%d", f.size, f.sha, f.size), nil
			}
		}
		return "0\n\"\"\n0x0\n0\n0", nil
	default:
		return "", nil
	}
}

func (m *mockChain) Send(ctx context.Context, from, contract, sig, valueWei string, args ...string) (string, error) {
	_ = ctx
	_ = from
	_ = contract
	_ = valueWei
	if sig == "open(address,uint256)" {
		m.opened = true
	}
	m.puts++
	if m.failOnPutN > 0 && m.puts == m.failOnPutN {
		return "0x1111111111111111111111111111111111111111111111111111111111111111", errors.New("mock put failure")
	}
	if sig == "putFile(address,string,string,bytes32,bytes)" && len(args) >= 5 {
		if m.files == nil {
			m.files = map[string]struct {
				sha  string
				size int
			}{}
		}
		path := args[1]
		sha := args[3]
		data := args[4]
		size := (len(data) - 2) / 2
		if len(data) < 2 || data[:2] != "0x" {
			size = len(data)
		}
		m.files[path] = struct {
			sha  string
			size int
		}{sha: sha, size: size}
	}
	return "0x2222222222222222222222222222222222222222222222222222222222222222", nil
}

func (m *mockChain) SendWithKey(ctx context.Context, privateKey, contract, sig, valueWei string, args ...string) (string, error) {
	_ = privateKey
	if sig == "mint()" {
		if m.tokenNext == 0 {
			m.tokenNext = 1
		}
		m.tokenNext++
		return "0x3333333333333333333333333333333333333333333333333333333333333333", nil
	}
	return m.Send(ctx, "", contract, sig, valueWei, args...)
}

func (m *mockChain) Impersonate(ctx context.Context, address string) error {
	_ = ctx
	_ = address
	return nil
}
func (m *mockChain) StopImpersonate(ctx context.Context, address string) error {
	_ = ctx
	_ = address
	return nil
}
func (m *mockChain) SetBalance(ctx context.Context, address, weiHex string) error {
	_ = ctx
	_ = address
	_ = weiHex
	return nil
}

func writeHarnessConfig(t *testing.T, root string) {
	t.Helper()
	dir := filepath.Join(root, "apps", "testnet-contracts", "config")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	doc := `{
  "factory": "0xf000000000000000000000000000000000000001",
  "opener": "0xf000000000000000000000000000000000000002",
  "siteRegistry": "0xf000000000000000000000000000000000000003",
  "processor": "0xf000000000000000000000000000000000000004"
}`
	if err := os.WriteFile(filepath.Join(dir, "addresses.testnet.json"), []byte(doc), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestPublishSiteInvalidProfile(t *testing.T) {
	_, err := PublishSite(context.Background(), PublishRequest{
		Profile:     "nope",
		ArtifactDir: t.TempDir(),
	})
	if !errors.Is(err, ErrInvalidProfile) {
		t.Fatalf("got %v", err)
	}
}

func TestPublishSiteChainIDMismatch(t *testing.T) {
	root := t.TempDir()
	writeHarnessConfig(t, root)
	if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("hi"), 0o644); err != nil {
		t.Fatal(err)
	}
	mc := &mockChain{chainID: 1, opened: true}
	req := PublishRequest{
		Profile:           ProfileOperatorTestnet1952,
		ArtifactDir:       root,
		RepoRoot:          root,
		ContainerPolicy:   ContainerReuseExisting,
		Container:         "0x00000000000000000000000000000000000000aa",
		Processor:         "0xf000000000000000000000000000000000000004",
		TokenID:           "1",
		OperatorAddress:   "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
		OperatorWalletID:  "w1",
		ApplicationID:     "app1",
		QueueID:           "q1",
	}.WithChain(mc)
	_, err := PublishSite(context.Background(), req)
	if !errors.Is(err, ErrChainIDMismatch) {
		t.Fatalf("got %v", err)
	}
}

func TestPublishSitePartialFailure(t *testing.T) {
	root := t.TempDir()
	writeHarnessConfig(t, root)
	if err := os.WriteFile(filepath.Join(root, "a.html"), []byte("aaa"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "b.html"), []byte("bbb"), 0o644); err != nil {
		t.Fatal(err)
	}
	mc := &mockChain{chainID: 1952, opened: true, failOnPutN: 2}
	req := PublishRequest{
		Profile:           ProfileOperatorTestnet1952,
		ArtifactDir:       root,
		RepoRoot:          root,
		ContainerPolicy:   ContainerReuseExisting,
		Container:         "0x00000000000000000000000000000000000000aa",
		Processor:         "0xf000000000000000000000000000000000000004",
		TokenID:           "1",
		OperatorAddress:   "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
		OperatorWalletID:  "w1",
		ApplicationID:     "app1",
		QueueID:           "q1",
	}.WithChain(mc)
	res, err := PublishSite(context.Background(), req)
	var partial *PartialPublishError
	if !errors.As(err, &partial) {
		t.Fatalf("expected partial error, got %v", err)
	}
	if !res.PartialFailure && !partial.Result.PartialFailure {
		t.Fatal("expected partial flag")
	}
	if len(partial.Result.Files) < 1 {
		t.Fatal("expected at least one published file recorded")
	}
}

func TestPublishResultJSON(t *testing.T) {
	res := PublishResult{
		Profile:  ProfilePublicTestnet1952,
		ChainID:  1952,
		Files:    []PublishedFile{{Path: "index.html", SHA256: "abc", Verified: true, Size: 3}},
	}
	data, err := json.Marshal(res)
	if err != nil {
		t.Fatal(err)
	}
	var back PublishResult
	if err := json.Unmarshal(data, &back); err != nil {
		t.Fatal(err)
	}
	if back.Files[0].Path != "index.html" {
		t.Fatal("round trip failed")
	}
}

func TestTestnetHarnessMintFlowMock(t *testing.T) {
	t.Setenv("TAPEHOST_LEGACY_MIGRATION_TOOL", "1")
	root := t.TempDir()
	site := filepath.Join(root, "site")
	if err := os.Mkdir(site, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(site, "index.html"), []byte("ok"), 0o644); err != nil {
		t.Fatal(err)
	}
	writeHarnessConfig(t, root)
	mc := &mockChain{chainID: 1952, tokenNext: 1}
	req := PublishRequest{
		Profile:         ProfilePublicTestnet1952,
		ArtifactDir:     site,
		RepoRoot:        root,
		PrivateKey:      "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
		ContainerPolicy: ContainerNewPerDeployment,
	}.WithChain(mc)
	res, err := PublishSite(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	if res.TokenID != "1" {
		t.Fatalf("token %q", res.TokenID)
	}
	if res.Container == "" {
		t.Fatal("missing container")
	}
}