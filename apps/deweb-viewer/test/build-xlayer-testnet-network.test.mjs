import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildXLayerTestnet1952Network,
  domainBindingConfigured,
  isZeroAddress,
  XLAYER_TESTNET_NETWORK_KEY,
} from '../config/build-xlayer-testnet-network.mjs';
import { parseInput, InputError } from '../../../vendor/TapeKit/kernel/src/index.js';

const FIXTURE = {
  factory: '0x1dacc4b7ffb29b31545b9851102c6c7a9787bdad',
  opener: '0xfe51f35b01884b6a2437cedb1f562c69b6f6e992',
  siteRegistry: '0xe3fedf13e2c88a99b91b780c33ce64b936df99ea',
  domainBinding: '0x1234567890123456789012345678901234567890',
  rpcProxyUrl: 'http://127.0.0.1:4173/testnet-rpc',
};

describe('buildXLayerTestnet1952Network', () => {
  it('uses explicit network key, not chain id alone', () => {
    const net = buildXLayerTestnet1952Network(FIXTURE);
    assert.equal(net.key, XLAYER_TESTNET_NETWORK_KEY);
    assert.equal(net.chainId, 1952);
    assert.equal(net.area, 2);
    assert.equal(net.factory, FIXTURE.factory.toLowerCase());
    assert.equal(net.binding, FIXTURE.domainBinding.toLowerCase());
    assert.notEqual(net.factory.toLowerCase(), '0x68224f668083c29e9800be2a646d42d18cedf7e2');
  });

  it('detects missing DomainBinding', () => {
    const net = buildXLayerTestnet1952Network({ ...FIXTURE, domainBinding: '0x0' });
    assert.equal(domainBindingConfigured(net), false);
    assert.equal(isZeroAddress('0x0'), true);
  });
});

describe('Tape name parsing', () => {
  it('accepts canonical X Layer testnet names', () => {
    const p = parseInput('42.2.0.tape');
    assert.equal(p.kind, 'name');
    assert.equal(p.area, 2);
    assert.equal(String(p.tokenId), '42');
    assert.equal(String(p.cpu), '0');
  });

  it('rejects garbage', () => {
    assert.throws(() => parseInput('not-a-tape-name'), InputError);
    assert.throws(() => parseInput(''), InputError);
  });
});