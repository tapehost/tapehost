/**
 * X Layer public testnet (chain 1952) — Tapehost TapeKit stack.
 * Identified by `key` / networkProfile, not chain ID alone (fork also uses 1952).
 */
export const XLAYER_TESTNET_NETWORK_KEY = 'xlayer-testnet-1952';

/**
 * @param {{
 *   factory: string,
 *   opener: string,
 *   siteRegistry: string,
 *   domainBinding: string,
 *   processor?: string,
 *   rpcProxyUrl: string,
 * }} addrs
 */
export function buildXLayerTestnet1952Network(addrs) {
  if (!addrs?.factory || !addrs?.opener || !addrs?.siteRegistry) {
    throw new Error('testnet network requires factory, opener, and siteRegistry');
  }
  const binding = addrs.domainBinding || '0x0000000000000000000000000000000000000000';
  const rpc = addrs.rpcProxyUrl;
  return Object.freeze({
    chainId: 1952,
    key: XLAYER_TESTNET_NETWORK_KEY,
    name: 'X Layer Testnet (public)',
    currency: 'OKB',
    area: 2,
    nameSuffix: 'tape',
    pin: 'latest',
    finality: 'safe',
    maxBlockAgeSeconds: 300,
    maxPinLagBlocks: 500,
    factory: addrs.factory.toLowerCase(),
    opener: addrs.opener.toLowerCase(),
    registries: Object.freeze([addrs.siteRegistry.toLowerCase()]),
    binding: binding.toLowerCase(),
    // Stage 17+ UUPS pins optional on testnet; skipImplCheck in viewer until pinned.
    expectedImpl: Object.freeze({}),
    rpcs: Object.freeze([rpc]),
    rpcLimits: Object.freeze({
      [rpc]: Object.freeze({ maxBatch: 1, operator: 'tapehost-testnet-proxy' }),
    }),
  });
}

export function isZeroAddress(addr) {
  const a = String(addr || '').toLowerCase().replace(/^0x/, '');
  if (!a) return true;
  return /^0+$/.test(a);
}

export function domainBindingConfigured(network) {
  return network && !isZeroAddress(network.binding);
}