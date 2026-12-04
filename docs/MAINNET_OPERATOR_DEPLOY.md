# Live X Layer mainnet operator deploy

Dashboard profile: **`operator-mainnet-196`** (chain **196**, live OKB).

## Environment (API + worker)

Set in [`apps/tapehost-api/.env`](../apps/tapehost-api/.env.example):

- `X_LAYER_MAINNET_RPC=https://rpc.xlayer.tech`
- `X_LAYER_TESTNET_RPC=https://xlayertestrpc.okx.com/terigon`
- `TAPEHOST_OPERATOR_WALLET_CHAIN_IDS=1952,196`
- `TAPEHOST_OPERATOR_PUBLISH_ENABLED=1`
- `DEPLOYMENT_WORKER_TOKEN` / signing token for `POST /internal/operator-signing/sign`
- Operator publishes on **1952** use **legacy** gas fields by default (override with `TAPEHOST_OPERATOR_USE_LEGACY_TX=0` only for experiments).

**Production:** set `TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO` to a lowercase comma list of contract `to` addresses on **both** chains (factory, opener, siteRegistry, domainBinding, processor, **transistors** on 196) from `apps/testnet-contracts/config/addresses.testnet.json` and `config/addresses.mainnet-fork.json`.

Anvil / local fork env vars (`LOCAL_RPC`, `TAPEHOST_ENABLE_MAINNET_FORK`, `TAPEHOST_MAINNET_FORK_*`) are no longer used.

## Read-only preflight (Foundry `cast`)

```bash
cast call 0x1f09daefa827f02cbb40967cc91b259763760761 \
  "cpuAt(uint256)(address)" 0 --rpc-url https://rpc.xlayer.tech
# expect 0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355 (OrderGuard)

cast call 0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355 \
  "TAPEOUT_FEE()(uint256)" --rpc-url https://rpc.xlayer.tech

cast call 0x68809fd2fb343aa57d0aeb7f33defe477c9666f9 \
  "monthlyFee()(uint256)" --rpc-url https://rpc.xlayer.tech
```

## Manual smoke

1. Fund the custodied operator EOA on **1952** and **196** (gas preflight in the dashboard uses on-chain fees on 196).
2. Deploy a tiny static app with **X Layer Mainnet** in the network picker.
3. Confirm txs on [X Layer explorer](https://www.okx.com/web3/explorer/xlayer) and open the bound `.tape` URL.
4. Regression: one **`operator-testnet-1952`** deploy still succeeds.

The dashboard **always** shows an estimated total (gas + provision + bind) and operator balance after you pick a network. First deploy on **testnet or mainnet** needs provision OKB (open ~0.08 + tapeout/transistor); redeploys to the same container are mostly upload gas.