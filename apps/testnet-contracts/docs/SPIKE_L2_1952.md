# Phase 0: Official L2 bytecode on 1952

## Vendor pins

Initialize submodules (see [vendor/README.md](../../../vendor/README.md)):

- `vendor/TapeKit` — `kernel/src/config.js` **L2_CONTRACTS** (chain **196** / **8453** only)
- `vendor/tapeout-forge` — tooling for **196**; no `deploy-testnet-1952` script

## Gate result

**TapeOut does not publish a reproducible full L2 deploy script for chain 1952** in these repositories.

Tapehost implements **fee- and ABI-parity** contracts under `contracts/TapekitL2Parity*.sol` and documents them as simulation until TapeOut or OKX ship an official 1952 mirror.

## Post-deploy checks

```bash
cast call <opener> "FEE()(uint256)" --rpc-url $X_LAYER_TESTNET_RPC
cast call <processor> "TAPEOUT_FEE()(uint256)" --rpc-url $X_LAYER_TESTNET_RPC
cast call <transistors> "mintPrice()(uint256)" --rpc-url $X_LAYER_TESTNET_RPC
```

Compare with mainnet 196 at pins in `config/addresses.mainnet-fork.json`.