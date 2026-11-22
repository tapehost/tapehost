package main

import (
	"fmt"
	"net/http"
)

// runStartViewer serves the repo over HTTP so the browser can load local-viewer/ (chain reads go to Anvil).
func runStartViewer() error {
	cfg, err := loadEnv()
	if err != nil {
		return err
	}
	addr := fmt.Sprintf("127.0.0.1:%d", cfg.ViewerPort)
	url := fmt.Sprintf("http://%s/local-viewer/", addr)

	fmt.Println("Local TapeKit viewer")
	fmt.Printf("  repo root: %s\n", cfg.RepoRoot)
	fmt.Printf("  URL:       %s\n", url)
	fmt.Printf("  default:   http://%s/local-viewer/#0x1B491EB28732EF354c2F81DC115575aDAC700D7C\n", addr)
	fmt.Printf("  or name:   http://%s/local-viewer/#6.2.272.tape (needs DomainBinding on fork)\n", addr)
	fmt.Println()
	fmt.Println("Ensure Anvil is running (go run ./cmd/tapeout start-local or :8545).")
	fmt.Println("Press Ctrl+C to stop.")
	fmt.Println()

	mux := http.NewServeMux()
	mux.Handle("/", http.FileServer(http.Dir(cfg.RepoRoot)))
	srv := &http.Server{Addr: addr, Handler: mux}
	fmt.Printf("serving %s\n", cfg.RepoRoot)
	return srv.ListenAndServe()
}