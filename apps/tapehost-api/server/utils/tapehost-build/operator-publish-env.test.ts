import { describe, expect, it } from "vitest";
import {
	LOCAL_DEV_DEPLOYMENT_WORKER_TOKEN,
	dewebPublisherChildEnv,
	harmonizeOperatorPublishEnv,
	resolveTapehostApiUrl,
} from "./operator-publish-env";

describe("operator publish env", () => {
	it("defaults TAPEHOST_API_URL from port", () => {
		expect(
			resolveTapehostApiUrl({
				TAPEHOST_API_PORT: "4000",
			} as NodeJS.ProcessEnv),
		).toBe("http://127.0.0.1:4000");
	});

	it("harmonizes local worker token in development", () => {
		const env = {
			NODE_ENV: "development",
		} as NodeJS.ProcessEnv;
		harmonizeOperatorPublishEnv(env);
		expect(env.TAPEHOST_API_URL).toBe("http://127.0.0.1:4000");
		expect(env.DEPLOYMENT_WORKER_TOKEN).toBe(
			LOCAL_DEV_DEPLOYMENT_WORKER_TOKEN,
		);
	});

	it("passes signing env to deweb child", () => {
		const child = dewebPublisherChildEnv({
			NODE_ENV: "development",
		} as NodeJS.ProcessEnv);
		expect(child.TAPEHOST_API_URL).toBe("http://127.0.0.1:4000");
		expect(child.DEPLOYMENT_WORKER_TOKEN).toBe(
			LOCAL_DEV_DEPLOYMENT_WORKER_TOKEN,
		);
	});
});