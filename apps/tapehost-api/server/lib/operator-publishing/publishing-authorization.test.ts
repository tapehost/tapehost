import { describe, expect, it, vi } from "vitest";
import { OPERATOR_WALLET_STATUS_ACTIVE } from "@tapehost/server/constants/operator-wallet";
import { OperatorWalletSigningUnauthorizedError } from "../../../../../packages/server/src/lib/operator-wallet/signing-errors";

vi.mock(
	"../../../../../packages/server/src/lib/tapekit-operator-delegation/load-deweb-context",
	() => ({
	loadDewebPublishingContextForApplication: vi.fn(async () => ({
		chainId: 1952,
		container: "0x00000000000000000000000000000000000000cc",
		processor: "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355",
		tokenId: "6",
		siteRegistry: "0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6",
	})),
	}),
);

vi.mock(
	"../../../../../packages/server/src/lib/tapekit-operator-delegation/chain-client",
	() => ({
		createTapekitPublicClient: vi.fn(() => ({})),
	}),
);

vi.mock("../../../../../packages/server/src/lib/tapekit-operator-delegation/on-chain", () => ({
	readNftHolder: vi.fn(async () => "0x00000000000000000000000000000000000000bb"),
}));

import { assertOperatorPublishingAuthorized } from "@tapehost/server/lib/operator-publishing/publishing-authorization";

describe("assertOperatorPublishingAuthorized", () => {
	it("allows first publish when no deweb context exists", async () => {
		const { loadDewebPublishingContextForApplication } = await import(
			"../../../../../packages/server/src/lib/tapekit-operator-delegation/load-deweb-context"
		);
		vi.mocked(loadDewebPublishingContextForApplication).mockRejectedValueOnce(
			new Error("missing"),
		);

		const database = {
			select: () => ({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								status: OPERATOR_WALLET_STATUS_ACTIVE,
								operatorAddress: "0x00000000000000000000000000000000000000aa",
							},
						],
					}),
				}),
			}),
		};

		await expect(
			assertOperatorPublishingAuthorized({
				database: database as never,
				applicationId: "app-1",
				operatorAddress: "0x00000000000000000000000000000000000000aa",
				customerUserId: "user-1",
			}),
		).resolves.toBeUndefined();
	});

	it("rejects when operator is not NFT holder on updates", async () => {
		const database = {
			select: () => ({
				from: () => ({
					where: () => ({
						limit: async () => [
							{
								status: OPERATOR_WALLET_STATUS_ACTIVE,
								operatorAddress: "0x00000000000000000000000000000000000000aa",
							},
						],
					}),
				}),
			}),
		};

		await expect(
			assertOperatorPublishingAuthorized({
				database: database as never,
				applicationId: "app-1",
				operatorAddress: "0x00000000000000000000000000000000000000aa",
				customerUserId: "user-1",
			}),
		).rejects.toMatchObject({
			name: OperatorWalletSigningUnauthorizedError.name,
		});
	});
});