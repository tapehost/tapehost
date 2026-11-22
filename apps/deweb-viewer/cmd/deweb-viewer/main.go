// deweb-viewer — serve local-fork and public-testnet DeWEB previews.
package main

import (
	"fmt"
	"os"

	"tapeout/apps/deweb-viewer/viewer"
)

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "start-local", "local":
		err = viewer.StartLocal()
	case "start-testnet", "testnet":
		err = viewer.StartTestnet()
	case "help", "-h", "--help":
		usage()
		return
	default:
		fmt.Fprintf(os.Stderr, "unknown command: %s\n\n", os.Args[1])
		usage()
		os.Exit(2)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func usage() {
	fmt.Fprintf(os.Stderr, `deweb-viewer — browser previews for on-chain sites

Commands:
  start-local    TapeKit-style viewer against local Anvil (fork)
  start-testnet  Minimal viewer + RPC proxy for public X Layer 1952

Build: go build -o bin/deweb-viewer ./apps/deweb-viewer/cmd/deweb-viewer
`)
}