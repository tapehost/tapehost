/**
 * X Layer mainnet (chain 196) — pinned TapeKit L2 stack on Tapehost fork or production RPC.
 */
export const XLAYER_MAINNET_NETWORK_KEY = "xlayer-mainnet-196";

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
export function buildXLayerMainnet196Network(addrs) {
  if (!addrs?.factory || !addrs?.opener || !addrs?.siteRegistry) {
    throw new Error("mainnet network requires factory, opener, and siteRegistry");
  }
  const binding = addrs.domainBinding || "0x0000000000000000000000000000000000000000";
  const rpc = addrs.rpcProxyUrl;
  return Object.freeze({
    chainId: 196,
    key: XLAYER_MAINNET_NETWORK_KEY,
    name: "X Layer Mainnet",
    currency: "OKB",
    area: 2,
    nameSuffix: "tape",
    pin: "latest",
    finality: "safe",
    maxBlockAgeSeconds: 300,
    maxPinLagBlocks: 500,
    factory: addrs.factory.toLowerCase(),
    opener: addrs.opener.toLowerCase(),
    registries: Object.freeze([addrs.siteRegistry.toLowerCase()]),
    binding: binding.toLowerCase(),
    expectedImpl: Object.freeze({}),
    rpcs: Object.freeze([rpc]),
    rpcLimits: Object.freeze({
      [rpc]: Object.freeze({ maxBatch: 1, operator: "tapehost-mainnet-proxy" }),
    }),
  });
}

export {
  isZeroAddress,
  domainBindingConfigured,
} from "./build-xlayer-testnet-network.mjs";