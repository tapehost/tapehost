---
description: Open a published DeWEB site by container address or .tape name from the browser.
---

# Tape viewer

The Tape browser loads published sites from DeWEB on-chain. It runs on a **dedicated origin**, separate from the dashboard.

## Open a site

Base URL: **https://browser.testnet.tapehost.com**

- **Testnet (1952):** `https://browser.testnet.tapehost.com/testnet/{name}.tape` or `/testnet/0x…`
- **Mainnet (196):** `https://browser.testnet.tapehost.com/{name}.tape` or `/0x…`
- **Home:** `https://browser.testnet.tapehost.com/testnet`

Deployment rows in the dashboard link to the viewer after publish completes (when `VITE_TAPE_LINK_BASE` / `TAPEHOST_TAPE_LINK_BASE` is set).

## How it loads

Chain reads use `/testnet-rpc` or `/mainnet-rpc` on the **browser origin** (proxied to the API), so the viewer stays same-origin for CSP.

## Next steps

- [Domains](/domains) — bind a `.tape` name
- [Going LIVE](/going-live) — ship your first deployment