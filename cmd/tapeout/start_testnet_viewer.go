package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

func defaultTestnetContainer(repoRoot string) string {
	p := filepath.Join(repoRoot, "config", "testnet-viewer.json")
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

// runStartTestnetViewer serves testnet-viewer/ and proxies JSON-RPC to public 1952 (avoids browser CORS).
func runStartTestnetViewer() error {
	cfg, err := loadEnv()
	if err != nil {
		return err
	}
	addr := fmt.Sprintf("127.0.0.1:%d", cfg.ViewerPort)
	base := fmt.Sprintf("http://%s/testnet-viewer/", addr)
	rpcUpstream := cfg.XLayerTestnetRPC

	fmt.Println("X Layer testnet DeWEB viewer")
	fmt.Printf("  repo root: %s\n", cfg.RepoRoot)
	fmt.Printf("  URL:       %s\n", base)
	fmt.Printf("  direct:    %s#%s\n", base, defaultTestnetContainer(cfg.RepoRoot))
	fmt.Printf("  RPC proxy: http://%s/testnet-rpc → %s\n", addr, rpcUpstream)
	fmt.Println()
	fmt.Println("Uses config/testnet-viewer.json + addresses.testnet.json (default container).")
	fmt.Println("Press Ctrl+C to stop.")
	fmt.Println()

	mux := http.NewServeMux()
	mux.HandleFunc("/testnet-rpc", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST only", http.StatusMethodNotAllowed)
			return
		}
		body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		up, err := http.NewRequest(http.MethodPost, rpcUpstream, strings.NewReader(string(body)))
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
	})
	mux.Handle("/", http.FileServer(http.Dir(cfg.RepoRoot)))
	srv := &http.Server{Addr: addr, Handler: mux}
	fmt.Printf("serving %s\n", cfg.RepoRoot)
	return srv.ListenAndServe()
}