---
description: Install the Tapehost CLI and deploy from your terminal or CI.
---

# Getting started

Use the Tapehost CLI to sign in, trigger deploys, and script workflows from your machine or CI.

## Prerequisites

Node.js **22** or newer.

## Install

::: code-group

```sh [curl]
curl -fsSL https://tapehost.com/cli/install.sh | bash
```

```sh [npm]
npm i -g @tapehost/cli
```

```sh [pnpm]
pnpm add -g @tapehost/cli
```

```sh [yarn]
yarn global add @tapehost/cli
```

```sh [bun]
bun install -g @tapehost/cli
```

:::

## Use

```sh
tapehost login
tapehost operator
tapehost deploy          # X Layer testnet (default)
tapehost deploy --prod   # X Layer mainnet (live OKB)
```

Run without a global install:

```sh
npx @tapehost/cli login
npx @tapehost/cli operator
npx @tapehost/cli deploy
```

Before your first publish, fund your operator in the dashboard — see [Going LIVE](/going-live#operator-funding).

## Next steps

- [Going LIVE](/going-live) — connect GitHub and publish from the dashboard
- [AI Studio](/ai-studio) — build in the browser without a repo
- [Deployments](/deployments) — what happens when you deploy