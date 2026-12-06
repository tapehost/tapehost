---
description: Bind a .tape name to a published DeWEB container and open it in the browser.
---

# Domains

A published site lives in an on-chain container. You can open it by container address or bind a **.tape** name.

## Tape names

Bound names use this pattern on <NetworkDetail testnet="testnet" mainnet="mainnet" />:

```
{tokenId}.2.0.tape
```

`2` is the TapeKit area code for X Layer; `0` is the processor index.

## Binding a name

A name is bound with `DomainBinding.bind(name, container, months)`. The call must come from the NFT holder. If the Tapehost operator wallet holds the minted token, Tapehost can submit the binding on your behalf.

## Open a bound name

<TestnetOnly>

Open `https://browser.tapehost.com/testnet/{name}.tape` in the [Tape viewer](/tape-viewer).

</TestnetOnly>

<MainnetOnly>

Open `https://browser.tapehost.com/{name}.tape` in the [Tape viewer](/tape-viewer).

</MainnetOnly>

## Next steps

- [Tape viewer](/tape-viewer) — open by address or name
- [Deployments](/deployments) — publish a new container first