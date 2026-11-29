import { describe, expect, it } from "vitest";
import { buildDewebTapeAccess } from "./deweb-tape-access";
import type { DewebPublishSnapshot } from "./tapekit";

const baseSnap = (): DewebPublishSnapshot => ({
  profile: "operator-testnet-1952",
  chainId: 1952,
  container: "0x0000000000000000000000000000000000000001",
  tokenId: "1",
  processor: "0xprocessor",
  siteRegistry: "0xregistry",
  websitePublished: true,
});

describe("buildDewebTapeAccess", () => {
  it("exposes Tape URL only when binding is verified", () => {
    const access = buildDewebTapeAccess({
      ...baseSnap(),
      factory: "0xfactory",
      tapeUrlReady: true,
      tapeBinding: {
        bindingStatus: "bound",
        tapeName: "myapp.cpu0",
        domainBindingAddress: "0xbind",
      },
    });
    expect(access.tapeUrlReady).toBe(true);
    expect(access.tapeUrl).toBe("/testnet/myapp.cpu0");
    expect(access.tapeUrl).not.toContain(
      "0000000000000000000000000000000000000001",
    );
    expect(access.tapeUrl).not.toContain("siteRegistry=");
  });

  it("keeps container viewer when binding failed", () => {
    const access = buildDewebTapeAccess({
      ...baseSnap(),
      tapeUrlReady: false,
      tapeBinding: {
        bindingStatus: "binding_failed",
        tapeName: "myapp.cpu0",
        bindingError: "revert",
      },
    });
    expect(access.tapeUrl).toBeNull();
    expect(access.bindingRetryAvailable).toBe(true);
    expect(access.primaryOpenHref).toBe(
      "/testnet/0x0000000000000000000000000000000000000001",
    );
  });

  it("labels testnet network", () => {
    const access = buildDewebTapeAccess(baseSnap());
    expect(access.networkLabel).toContain("X Layer Testnet");
    expect(access.networkLabel).toContain("1952");
  });
});
