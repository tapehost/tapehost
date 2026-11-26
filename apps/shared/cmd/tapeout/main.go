// tapeout CLI — local fork, verify, viewers, and DeWEB deploy tooling.
package main

import (
	"fmt"
	"os"

	"tapeout/apps/deweb-deployer/deployer"
	"tapeout/apps/shared/localfork"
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
	case "start-local":
		err = localfork.Start()
	case "start-local-viewer":
		err = viewer.StartLocal()
	case "start-testnet-viewer":
		err = viewer.StartTestnet()
	case "verify-env":
		err = verify.Env(os.Args[2:])
	case "verify-testnet-stack":
		err = verify.TestnetStack(os.Args[2:])
	case "cast-check":
		err = verify.CastCheck(os.Args[2:])
	case "proof-deweb-deploy":
		err = deployer.ProofDewebDeploy()
	case "deweb-publish-local":
		err = deployer.DewebPublishLocal(os.Args[2:])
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
	fmt.Fprintf(os.Stderr, `tapeout — X Layer local fork tooling (chain 1952)

Commands:
  start-local           Anvil on 1952, fork X Layer mainnet (196)
  start-local-viewer    HTTP server for apps/deweb-viewer (Anvil fork)
  start-testnet-viewer  HTTP server for apps/deweb-viewer (public 1952)
  verify-env            Read-only RPC + mainnet-fork pin bytecode checks
  verify-testnet-stack  Validate addresses.testnet.json on public 1952
  cast-check            chain-id | block-number | gas-price | code
  proof-deweb-deploy    Stage-1 DeWEB open + putFile proof on local fork
  deweb-publish-local   Run vendor deweb-publish.sh with CHAIN_ID=1952
  deploy-testnet        Deploy TapeKit-compatible stack to public 1952 (TESTNET_PRIVATE_KEY)
  proof-deweb-testnet   Mint circuit, open, putFile on public 1952

Monorepo apps: apps/deweb-viewer, apps/testnet-contracts, apps/deweb-deployer, apps/shared

Environment: see .env.example (CHAIN_ID, FORGE_RPC_URL, VERIFY_TARGET, FOUNDRY_BIN, TESTNET_PRIVATE_KEY, …)

Examples:
  go run ./apps/shared/cmd/tapeout start-local
  VERIFY_TARGET=local-fork go run ./apps/shared/cmd/tapeout verify-env --rpc http://127.0.0.1:8545
  VERIFY_TARGET=public ALLOW_EMPTY_PROTOCOL=1 go run ./apps/shared/cmd/tapeout verify-env

Build binary: go build -o bin/tapeout ./apps/shared/cmd/tapeout
`)
}