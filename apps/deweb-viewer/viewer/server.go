package viewer

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"tapeout/apps/shared/env"
	"tapeout/apps/shared/paths"
)

func defaultTestnetContainer(repoRoot string) string {
	p := paths.TestnetViewerJSON(repoRoot)
	data, err := os.ReadFile(p)
	if err != nil {
		return "0x11489B9712457F14355Bc534aDF4dD545d0eb9d9"
	}
	var doc struct {
		DefaultContainer string `json:"defaultContainer"`
	}
	if json.Unmarshal(data, &doc) == nil && doc.DefaultContainer != "" {
		return doc.DefaultContainer
	}
	return "0x11489B9712457F14355Bc534aDF4dD545d0eb9d9"
}

// StartLocal serves the repo so the browser can load the local DeWEB viewer (chain reads go to Anvil).
func StartLocal() error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	addr := fmt.Sprintf("127.0.0.1:%d", cfg.ViewerPort)
	url := paths.LocalViewerURL(cfg.ViewerPort)

	fmt.Println("Local TapeKit viewer")
	fmt.Printf("  repo root: %s\n", cfg.RepoRoot)
	fmt.Printf("  URL:       %s\n", url)
	fmt.Printf("  default:   %s#0x1B491EB28732EF354c2F81DC115575aDAC700D7C\n", url)
	fmt.Printf("  or name:   %s#6.2.272.tape (needs DomainBinding on fork)\n", url)
	fmt.Println()
	fmt.Println("Ensure Anvil is running (go run ./apps/shared/cmd/tapeout start-local or :8545).")
	fmt.Println("Press Ctrl+C to stop.")
	fmt.Println()

	return listenStatic(cfg.RepoRoot, addr)
}

// StartTestnet serves the testnet viewer and proxies JSON-RPC to public 1952 (avoids browser CORS).
func StartTestnet() error {
	cfg, err := env.Load()
	if err != nil {
		return err
	}
	addr := fmt.Sprintf("127.0.0.1:%d", cfg.ViewerPort)
	base := paths.TestnetViewerURL(cfg.ViewerPort)
	rpcUpstream := cfg.XLayerTestnetRPC
	manifestUpstream := strings.TrimRight(env.EnvOr("TAPEHOST_MANIFEST_UPSTREAM", "http://127.0.0.1:8080/api/v1/public/sites"), "/")

	fmt.Println("X Layer testnet DeWEB viewer")
	fmt.Printf("  repo root: %s\n", cfg.RepoRoot)
	fmt.Printf("  URL:       %s\n", base)
	fmt.Printf("  container: %s#%s\n", base, defaultTestnetContainer(cfg.RepoRoot))
	fmt.Printf("  tape name: %s#1.2.0.tape (requires live DomainBinding)\n", base)
	fmt.Printf("  RPC proxy: http://%s/testnet-rpc → %s\n", addr, rpcUpstream)
	fmt.Printf("  Tapehost manifest proxy: http://%s/tapehost-manifest/{container}/manifest → %s\n", addr, manifestUpstream)
	fmt.Println()
	fmt.Println("Uses apps/deweb-viewer/config/testnet-viewer.json + apps/testnet-contracts/config/addresses.testnet.json.")
	fmt.Println("Press Ctrl+C to stop.")
	fmt.Println()

	mux := http.NewServeMux()
	mainnetUpstream := strings.TrimSpace(os.Getenv("TAPEHOST_MAINNET_FORK_RPC"))
	if mainnetUpstream == "" {
		mainnetUpstream = strings.TrimSpace(os.Getenv("XLAYER_MAINNET_RPC"))
	}
	if mainnetUpstream == "" {
		mainnetUpstream = strings.TrimSpace(os.Getenv("LOCAL_RPC"))
	}
	if mainnetUpstream == "" {
		mainnetUpstream = "https://rpc.xlayer.tech"
	}
	mux.HandleFunc("/mainnet-rpc", rpcPostProxy(mainnetUpstream))
	mux.HandleFunc("/testnet-rpc", rpcPostProxy(rpcUpstream))
	mux.HandleFunc("/tapehost-manifest/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "GET only", http.StatusMethodNotAllowed)
			return
		}
		rest := strings.TrimPrefix(r.URL.Path, "/tapehost-manifest/")
		if rest == "" || strings.Contains(rest, "..") {
			http.Error(w, "bad path", http.StatusBadRequest)
			return
		}
		upURL := manifestUpstream + "/" + rest
		if !strings.HasSuffix(rest, "/manifest") {
			upURL = manifestUpstream + "/" + strings.TrimSuffix(rest, "/") + "/manifest"
		}
		up, err := http.NewRequestWithContext(r.Context(), http.MethodGet, upURL, nil)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		res, err := http.DefaultClient.Do(up)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
		defer res.Body.Close()
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(res.StatusCode)
		_, _ = io.Copy(w, res.Body)
	})
	mux.Handle("/", http.FileServer(http.Dir(cfg.RepoRoot)))
	srv := &http.Server{Addr: addr, Handler: mux}
	fmt.Printf("serving %s\n", cfg.RepoRoot)
	return srv.ListenAndServe()
}

func rpcPostProxy(upstream string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", http.StatusMethodNotAllowed)
			return
		}
		body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		up, err := http.NewRequest(http.MethodPost, upstream, strings.NewReader(string(body)))
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		up.Header.Set("Content-Type", "application/json")
		res, err := http.DefaultClient.Do(up)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
		defer res.Body.Close()
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(res.StatusCode)
		_, _ = io.Copy(w, res.Body)
	}
}

func listenStatic(repoRoot, addr string) error {
	mux := http.NewServeMux()
	mux.Handle("/", http.FileServer(http.Dir(repoRoot)))
	srv := &http.Server{Addr: addr, Handler: mux}
	fmt.Printf("serving %s\n", repoRoot)
	return srv.ListenAndServe()
}

// DefaultTestnetContainerPath is the viewer config path (for docs / tests).
func DefaultTestnetContainerPath(repoRoot string) string {
	return filepath.Join(repoRoot, paths.DewebViewer, "config", "testnet-viewer.json")
}