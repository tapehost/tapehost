// tapeout CLI — public network verify, viewers, and DeWEB deploy tooling.
package main

import (
	"fmt"
	"os"

	"tapeout/apps/deweb-deployer/deployer"
	"tapeout/apps/shared/verify"
	"tapeout/apps/deweb-viewer/viewer"
)

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "start-testnet-viewer":
		err = viewer.StartTestnet()
	case "verify-env":
		err = verify.Env(os.Args[2:])
	case "verify-testnet-stack":
		err = verify.TestnetStack(os.Args[2:])
	case "cast-check":
		err = verify.CastCheck(os.Args[2:])
	case "deploy-testnet":
		err = deployer.DeployTestnet()
	case "proof-deweb-testnet":
		err = deployer.ProofDewebTestnet()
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
	fmt.Fprintf(os.Stderr, `tapeout — X Layer testnet / mainnet RPC tooling

Commands:
  start-testnet-viewer  HTTP server for apps/deweb-viewer (public 1952)
  verify-env            Read-only RPC + TapeKit pin bytecode checks (public 196 or 1952)
  verify-testnet-stack  Validate addresses.testnet.json on public 1952
  cast-check            chain-id | block-number | gas-price | code
  deploy-testnet        Deploy TapeKit-compatible stack to public 1952 (TESTNET_PRIVATE_KEY)
  proof-deweb-testnet   Mint circuit, open, putFile on public 1952

Monorepo apps: apps/deweb-viewer, apps/testnet-contracts, apps/deweb-deployer, apps/shared

Environment: see .env.example (X_LAYER_MAINNET_RPC, X_LAYER_TESTNET_RPC, VERIFY_TARGET, …)

Examples:
  VERIFY_TARGET=mainnet go run ./apps/shared/cmd/tapeout verify-env
  VERIFY_TARGET=public ALLOW_EMPTY_PROTOCOL=1 go run ./apps/shared/cmd/tapeout verify-env

Build binary: go build -o bin/tapeout ./apps/shared/cmd/tapeout
`)
}