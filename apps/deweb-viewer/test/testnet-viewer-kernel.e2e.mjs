#!/usr/bin/env node
/**
 * End-to-end TapeKit resolution against public or local X Layer testnet RPC.
 *
 *   node apps/deweb-viewer/test/testnet-viewer-kernel.e2e.mjs <rpc-url> <addresses.testnet.json> [tapeName]
 */
import fs from 'node:fs';
import {
  createKernel,
  createMemoryCache,
  createRpc,
  parseInput,
} from '../../../vendor/TapeKit/kernel/src/index.js';
import {
  buildXLayerTestnet1952Network,
  domainBindingConfigured,
} from '../config/build-xlayer-testnet-network.mjs';

const [rpcUrl, addrPath, tapeNameArg] = process.argv.slice(2);
if (!rpcUrl || !addrPath) {
  console.error('usage: testnet-viewer-kernel.e2e.mjs <rpc> <addresses.testnet.json> [tapeName]');
  process.exit(2);
}

const addrs = JSON.parse(fs.readFileSync(addrPath, 'utf8'));
const net = buildXLayerTestnet1952Network({
  factory: addrs.factory,
  opener: addrs.opener,
  siteRegistry: addrs.siteRegistry,
  domainBinding: addrs.domainBinding,
  rpcProxyUrl: rpcUrl,
});

const rpc = createRpc({
  urls: [rpcUrl],
  quorum: 1,
  strictQuorum: 1,
  operators: { [rpcUrl]: 'e2e' },
  pin: 'latest',
});

const kernel = createKernel({
  network: net,
  rpc,
  cache: createMemoryCache(),
  skipImplCheck: true,
});

const container = addrs.defaultContainer;
if (container) {
  const res = await kernel.resolve(container);
  if (!res.opened) {
    console.error('container not opened:', res.status);
    process.exit(1);
  }
  const site = await kernel.openSite(res);
  const entry = site.manifest.fallback || 'index.html';
  const file = await site.get(entry);
  if (!file || file.status === 'too-large') {
    console.error('no index/fallback file');
    process.exit(1);
  }
  console.log('container path ok:', container, entry, file.size, 'bytes');
}

const tapeName = tapeNameArg || process.env.TAPEKIT_TEST_TAPE_NAME;
if (tapeName) {
  parseInput(tapeName);
  const res = await kernel.resolve(tapeName);
  if (res.status === 'no-such-token' || res.status === 'no-such-cpu') {
    console.error('unknown tape name:', res.status);
    process.exit(1);
  }
  if (domainBindingConfigured(net) && res.status !== 'ok') {
    console.log('tape name resolve (unbound expected before bind):', res.status, res.container);
  } else if (res.status === 'ok') {
    const file = await site_get_index(kernel, res);
    console.log('tape name live:', tapeName, '→', res.container, file?.path);
  }
}

async function site_get_index(kernel, res) {
  const site = await kernel.openSite(res);
  const entry = site.manifest.fallback || 'index.html';
  return site.get(entry);
}

console.log('testnet-viewer-kernel e2e OK');