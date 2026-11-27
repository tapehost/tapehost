import { describe, expect, it } from "vitest";
import {
  tapeViewerLegacyUrlForName,
  tapeViewerUrlForContainer,
  tapeViewerUrlForName,
} from "./tape-viewer-url";

describe("tape-viewer-url", () => {
  it("builds TapeOut-style tape name paths", () => {
    expect(tapeViewerUrlForName("1.2.344.tape")).toBe("/1.2.344.tape");
    expect(tapeViewerUrlForName("1.2.0.tape", undefined, "")).toBe(
      "/1.2.0.tape",
    );
    expect(
      tapeViewerUrlForName("1.2.0.tape", undefined, "https://tapeout.link"),
    ).toBe("https://tapeout.link/1.2.0.tape");
  });

  it("builds container paths", () => {
    const c = "0x154f0defe0cd733cada0f2e859bda1a26cb05eeb";
    expect(tapeViewerUrlForContainer(c)).toBe(`/${c}`);
  });

  it("keeps legacy harness+hash URLs available", () => {
    const url = tapeViewerLegacyUrlForName("1.2.0.tape", {
      siteRegistry: "0xabc",
    } as never);
    expect(url).toContain("siteRegistry=0xabc");
    expect(url).toContain("#/1.2.0.tape");
  });
});
