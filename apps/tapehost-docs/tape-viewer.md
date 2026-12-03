# Tape viewer

The Tape viewer opens a published site straight from X Layer testnet.

## Open a site

Use either form on the Tapehost origin:

- By container address: `https://testnet.tapehost.com/0x...` (a 40-character hex address)
- By name: `https://testnet.tapehost.com/{name}.tape`

Deployments in the dashboard link to the viewer once they are published.

## How it reads

The viewer reads through the `/testnet-rpc` endpoint on the same origin, so the page and its chain reads share one host.
