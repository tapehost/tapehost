import { describe, expect, it, vi, beforeEach } from "vitest";
import { resolveNewContainerNativeFeesWei } from "./resolve-publish-native-fees";

vi.mock("./tapekit-addresses", () => ({
	resolveTapekitAddressesForProfile: vi.fn(() => ({
		factory: "0x1f09daefa827f02cbb40967cc91b259763760761",
		opener: "0x536add8f30f03b69f6fbF29d425A816A0dC50106",
		siteRegistry: "0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6",
		domainBinding: "0x68809fd2fb343aa57d0aeb7f33defe477c9666f9",
		processor: "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355",
		transistors: "0x8e71FC45ff47E5a7bA1ad2960793ebAdD2739D9e",
	})),
}));

const mockReadContract = vi.fn();

vi.mock("viem", async (importOriginal) => {
	const actual = await importOriginal<typeof import("viem")>();
	return {
		...actual,
		createPublicClient: vi.fn(() => ({
			readContract: mockReadContract,
		})),
	};
});

describe("resolveNewContainerNativeFeesWei", () => {
	beforeEach(() => {
		mockReadContract.mockReset();
	});

	it("sums transistor, tapeout, and open fees", async () => {
		mockReadContract
			.mockResolvedValueOnce(100_000_000_000_000n)
			.mockResolvedValueOnce(660_000_000_000_000n)
			.mockResolvedValueOnce(1_300_000_000_000_000n)
			.mockResolvedValueOnce(80_000_000_000_000_000n);

		const out = await resolveNewContainerNativeFeesWei({
			profile: "operator-mainnet-196",
			chainId: 196,
		});

		expect(out?.transistorMintWei).toBe(
			3n * 100_000_000_000_000n + 660_000_000_000_000n,
		);
		expect(out?.tapeoutFeeWei).toBe(1_300_000_000_000_000n);
		expect(out?.openFeeWei).toBe(80_000_000_000_000_000n);
		expect(out?.totalProvisionWei).toBe(
			out!.transistorMintWei + out!.tapeoutFeeWei + out!.openFeeWei,
		);
	});
});