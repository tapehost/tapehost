import { describe, expect, it } from "vitest";
import {
	gasPreflightAckFromResult,
	shouldBlockDeployWithoutAck,
} from "./gas-preflight";

describe("gasPreflightAckFromResult", () => {
	it("builds ack from ok estimate", () => {
		const ack = gasPreflightAckFromResult(
			{ estimate: { status: "ok", estimateDigest: "abc" } },
			true,
		);
		expect(ack.estimateDigest).toBe("abc");
		expect(ack.proceedDespiteLowBalance).toBe(true);
	});
});

describe("shouldBlockDeployWithoutAck", () => {
	it("blocks when unavailable", () => {
		expect(
			shouldBlockDeployWithoutAck({ estimate: { status: "unavailable" } }),
		).toBe(true);
	});
	it("blocks when acknowledgement required", () => {
		expect(
			shouldBlockDeployWithoutAck({
				estimate: { status: "ok" },
				requiresAcknowledgement: true,
			}),
		).toBe(true);
	});
});