import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildXLayerMainnet196Network,
  XLAYER_MAINNET_NETWORK_KEY,
} from "../config/build-xlayer-mainnet-network.mjs";

describe("buildXLayerMainnet196Network", () => {
  it("builds chain 196 network profile", () => {
    const net = buildXLayerMainnet196Network({
      factory: "0x1f09daefa827f02cbb40967cc91b259763760761",
      opener: "0x536add8f30f03b69f6fbF29d425A816A0dC50106",
      siteRegistry: "0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6",
      domainBinding: "0x68809fd2fb343aa57d0aeb7f33defe477c9666f9",
      rpcProxyUrl: "http://127.0.0.1:4000/mainnet-rpc",
    });
    assert.equal(net.chainId, 196);
    assert.equal(net.key, XLAYER_MAINNET_NETWORK_KEY);
    assert.equal(net.rpcs[0], "http://127.0.0.1:4000/mainnet-rpc");
  });
});