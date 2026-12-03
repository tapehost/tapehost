# Domains

A published site lives in an on-chain container. You can always open it by its container address, and you can bind a `.tape` name to it.

## Tape names

On X Layer testnet, names look like this:

```
{tokenId}.2.0.tape
```

`2` is the testnet area and `0` is the processor index.

## Binding a name

A name is bound with `DomainBinding.bind(name, container, months)`. The call must come from the NFT holder. If the Tapehost operator wallet holds the minted token, Tapehost can submit the binding.

## Open a bound name

Open `https://testnet.tapehost.com/{name}.tape` in the [Tape viewer](/tape-viewer).
