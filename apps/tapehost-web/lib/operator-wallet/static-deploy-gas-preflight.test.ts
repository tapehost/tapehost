import { describe, expect, it } from "vitest";
import {
	gasPreflightAckFromResult,
	shouldBlockDeployWithoutAck,
} from "./static-deploy-gas-preflight";

describe("static deploy gas preflight", () => {
	it("blocks when estimate unavailable", () => {
		expect(
			shouldBlockDeployWithoutAck({
				estimate: { status: "unavailable" },
				requiresAcknowledgement: false,
			} as never),
		).toBe(true);
	});

	it("blocks when acknowledgement required", () => {
		expect(
			shouldBlockDeployWithoutAck({
				estimate: { status: "ok" },
				requiresAcknowledgement: true,
			} as never),
		).toBe(true);
	});

	it("allows deploy when funded above recommendation", () => {
		expect(
			shouldBlockDeployWithoutAck({
				estimate: { status: "ok" },
				requiresAcknowledgement: false,
			} as never),
		).toBe(false);
	});

	it("builds ack from preflight result", () => {
		const ack = gasPreflightAckFromResult(
			{
				estimate: { status: "ok", estimateDigest: "digest-1" },
			} as never,
			{ proceedDespiteLowBalance: false },
		);
		expect(ack).toEqual({
			estimateDigest: "digest-1",
			proceedDespiteLowBalance: false,
		});
	});
});