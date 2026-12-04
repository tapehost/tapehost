import { describe, expect, it } from "vitest";
import {
	isNonRetryableDispatchError,
	resolveDeploymentQueueMaxAttempts,
	shouldTerminalQueueFailure,
} from "./deployment-queue-retry";

describe("deployment-queue-retry", () => {
	it("defaults max attempts to 8", () => {
		expect(resolveDeploymentQueueMaxAttempts({})).toBe(8);
		expect(resolveDeploymentQueueMaxAttempts({ TAPEHOST_DEPLOYMENT_QUEUE_MAX_ATTEMPTS: "3" })).toBe(
			3,
		);
	});

	it("treats unsupported source type as non-retryable", () => {
		expect(
			isNonRetryableDispatchError(
				"Remote worker supports GitHub, CLI, or Studio source (got docker)",
			),
		).toBe(true);
		expect(
			isNonRetryableDispatchError("CLI source upload missing for this deployment"),
		).toBe(true);
		expect(isNonRetryableDispatchError("build-service 503: timeout")).toBe(false);
	});

	it("fails when attempts exhausted", () => {
		expect(
			shouldTerminalQueueFailure({
				message: "build-service 503: timeout",
				attempt: 8,
				maxAttempts: 8,
			}),
		).toBe(true);
		expect(
			shouldTerminalQueueFailure({
				message: "build-service 503: timeout",
				attempt: 3,
				maxAttempts: 8,
			}),
		).toBe(false);
	});
});