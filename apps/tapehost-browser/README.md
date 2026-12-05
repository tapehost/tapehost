# tapehost-browser

Static Tape browser for DeWEB sites on X Layer testnet (1952) and mainnet (196).

- **Home:** `/testnet` on this origin (prod: `https://browser.testnet.tapehost.com/testnet`)
- **Testnet sites:** `/testnet/{name}.tape`, `/testnet/0x…`
- **Mainnet sites:** `/{name}.tape`, `/0x…`

## Local dev

With API on port 4000:

```bash
pnpm --filter tapehost-browser dev
```

Open http://127.0.0.1:5180/testnet

Or use root `pnpm stack:dev` (starts API, web, and browser).

Set `VITE_TAPE_LINK_BASE=http://localhost:5180` and `TAPEHOST_TAPE_LINK_BASE` to match on web/API.

## Build

```bash
pnpm --filter tapehost-browser build
```

Output: `dist/` (viewer assets + TapeKit kernel). Deploy as a separate Vercel project with domain `browser.testnet.tapehost.com`.

Vercel does not always populate git submodules; `scripts/ensure-tapekit.mjs` fetches `vendor/TapeKit/kernel/src` from the gitlink on `HEAD` (or `TAPEKIT_VENDOR_REF`) before build.