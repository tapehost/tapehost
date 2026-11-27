#!/usr/bin/env node
/**
 * TapeKit kernel integration against a local Anvil/Hardhat node with Stage 17 stack deployed.
 * Usage (from repo root, after `forge script` broadcast on local 1952):
 *   node apps/testnet-contracts/test/kernel-compat.mjs <rpc-url> <path-to-addresses.testnet.json>
 */
import fs from 'node:fs';
import {
  createKernel,
  createRpc,
  createMemoryCache,
} from '../../../vendor/TapeKit/kernel/src/index.js';

const [rpcUrl, addrPath] = process.argv.slice(2);
if (!rpcUrl || !addrPath) {
  console.error('usage: kernel-compat.mjs <rpc> <addresses.testnet.json>');
  process.exit(2);
}

const addrs = JSON.parse(fs.readFileSync(addrPath, 'utf8'));
const net = {
  chainId: 1952,
  key: 'xlayer-testnet',
  name: 'X Layer Testnet (Tapehost TapeKit)',
  currency: 'OKB',
  area: 2,
  nameSuffix: 'tape',
  pin: 'latest',
  finality: 'safe',
  maxBlockAgeSeconds: 300,
  maxPinLagBlocks: 300,
  factory: addrs.factory,
  opener: addrs.opener,
  registries: [addrs.siteRegistry],
  binding: addrs.domainBinding,
  expectedImpl: {},
  rpcs: [rpcUrl],
  rpcLimits: { [rpcUrl]: { maxBatch: 20, operator: 'local' } },
};

const rpc = createRpc({
  urls: [rpcUrl],
  quorum: 1,
  strictQuorum: 1,
  operators: { [rpcUrl]: 'local' },
  pin: 'latest',
});

const kernel = createKernel({
  network: net,
  rpc,
  cache: createMemoryCache(),
  skipImplCheck: true,
});

const tokenId = process.env.TAPEKIT_TEST_TOKEN_ID || '1';
const tapeName = `${tokenId}.2.0.tape`;

const res = await kernel.resolve(tapeName);
if (res.status !== 'ok' && res.status !== 'unpaid') {
  console.error('resolve failed:', res);
  process.exit(1);
}
if (!res.container) {
  console.error('no container in resolve result');
  process.exit(1);
}
console.log('resolve:', res.status, res.container, res.name);
if (res.status === 'unpaid') {
  console.log('unpaid (expected before bind); identity + opened OK');
}
console.log('kernel-compat OK');