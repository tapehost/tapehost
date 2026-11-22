// tapeout CLI — local fork, verify, viewer, and DeWEB proof tooling.
//
// All commands live in this package (cmd/tapeout/).
package main

import (
	"fmt"
	"os"
)

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "start-local":
		err = runStartLocal()
	case "start-local-viewer":
		err = runStartViewer()
	case "start-testnet-viewer":
		err = runStartTestnetViewer()
	case "verify-env":
		err = runVerifyEnv(os.Args[2:])
	case "cast-check":
		err = runCastCheck(os.Args[2:])
	case "proof-deweb-deploy":
		err = runProofDewebDeploy()
	case "deweb-publish-local":
		err = runDewebPublishLocal(os.Args[2:])
	case "deploy-testnet":
		err = runDeployTestnet()
	case "proof-deweb-testnet":
		err = runProofDewebTestnet()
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
	fmt.Fprintf(os.Stderr, `tapeout — X Layer local fork tooling (chain 1952)

Commands:
  start-local           Anvil on 1952, fork X Layer mainnet (196)
  start-local-viewer    HTTP server for local-viewer/ (Anvil fork)
  start-testnet-viewer  HTTP server for testnet-viewer/ (public 1952)
  verify-env            Read-only RPC + protocol bytecode checks
  cast-check            chain-id | block-number | gas-price | code
  proof-deweb-deploy    Stage-1 DeWEB open + putFile proof on local fork
  deweb-publish-local   Run vendor deweb-publish.sh with CHAIN_ID=1952
  deploy-testnet        Deploy minimal DeWEB harness to public 1952 (TESTNET_PRIVATE_KEY)
  proof-deweb-testnet   Mint circuit, open, putFile on public 1952

Environment: see .env.example (CHAIN_ID, FORGE_RPC_URL, VERIFY_TARGET, FOUNDRY_BIN, TESTNET_PRIVATE_KEY, …)

Examples:
  go run ./cmd/tapeout start-local
  VERIFY_TARGET=local-fork go run ./cmd/tapeout verify-env --rpc http://127.0.0.1:8545
  VERIFY_TARGET=public ALLOW_EMPTY_PROTOCOL=1 go run ./cmd/tapeout verify-env

Build binary: go build -o bin/tapeout ./cmd/tapeout
`)
}