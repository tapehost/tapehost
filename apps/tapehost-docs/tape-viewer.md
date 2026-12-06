---
description: Open a published DeWEB site by container address or .tape name from the browser.
---

# Tape viewer

The Tape browser loads published sites from DeWEB on-chain. It runs on a **dedicated origin**, separate from the dashboard.

## Open a site

Base URL: **https://browser.tapehost.com**

<TestnetOnly>

- **Chain:** X Layer testnet (1952)
- **By .tape name:** `https://browser.tapehost.com/testnet/{name}.tape`
- **By container:** `https://browser.tapehost.com/testnet/0x…`
- **Home:** `https://browser.tapehost.com/testnet`

Chain reads use `/testnet-rpc` on the **browser origin** (proxied to the API), so the viewer stays same-origin for CSP.

</TestnetOnly>

<MainnetOnly>

- **Chain:** X Layer mainnet (196)
- **By .tape name:** `https://browser.tapehost.com/{name}.tape`
- **By container:** `https://browser.tapehost.com/0x…`
- **Home:** `https://browser.tapehost.com`

Chain reads use `/mainnet-rpc` on the **browser origin** (proxied to the API), so the viewer stays same-origin for CSP.

</MainnetOnly>

## Next steps

- [Domains](/domains) — bind a `.tape` name
- [Going LIVE](/going-live) — ship your first deployment