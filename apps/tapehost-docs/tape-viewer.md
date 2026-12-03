---
description: Open a published DeWEB site by container address or .tape name from the browser.
---

# Tape viewer

The Tape viewer loads a published site from DeWEB in your browser.

## Open a site

On the Tapehost origin you can use either form:

- **Container address:** `https://testnet.tapehost.com/0x...` (40-character hex)
- **Bound name:** `https://testnet.tapehost.com/{name}.tape`

Deployment rows in the dashboard link to the viewer after publish completes.

## How it loads

The viewer reads through `/testnet-rpc` on the same origin so page assets and chain reads share one host.

## Next steps

- [Domains](/domains) — bind a `.tape` name
- [Going LIVE](/going-live) — ship your first deployment