# CLI

Install the Tapehost CLI, sign in, and deploy from your terminal or CI.

Requires Node.js 22 or newer.

## Install

Install script:

```sh
curl -fsSL https://testnet.tapehost.com/cli/install.sh | bash
```

Pin a version:

```sh
curl -fsSL https://testnet.tapehost.com/cli/install.sh | bash -s -- --version 0.1.0
```

Package managers:

```sh
npm i -g @tapehost/cli
pnpm add -g @tapehost/cli
yarn global add @tapehost/cli
bun install -g @tapehost/cli
```

## Use

Run without installing:

```sh
npx @tapehost/cli login
npx @tapehost/cli deploy
```

Or, once installed:

```sh
tapehost login
tapehost deploy
tapehost --help
```
