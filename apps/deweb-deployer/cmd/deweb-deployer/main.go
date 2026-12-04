// deweb-deployer — publish and prove DeWEB sites (public testnet + operator profiles).
package main

import (
	"fmt"
	"os"

	"tapeout/apps/deweb-deployer/deployer"
)

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "deploy-testnet":
		err = deployer.DeployTestnet()
	case "proof-testnet":
		err = deployer.ProofDewebTestnet()
	case "publish-site":
		err = deployer.PublishSiteCLI(os.Args[2:])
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
	fmt.Fprintf(os.Stderr, `deweb-deployer — open containers and putFile site content

Commands:
  deploy-testnet   broadcast apps/testnet-contracts to public 1952
  proof-testnet    mint circuit, open, putFile on public 1952
  publish-site     publish artifact dir to DeWEB (spec JSON; see deployer/publish_site_cli.go)

Fixture site: apps/deweb-deployer/fixtures/proof-site/

Build: go build -o bin/deweb-deployer ./apps/deweb-deployer/cmd/deweb-deployer
`)
}