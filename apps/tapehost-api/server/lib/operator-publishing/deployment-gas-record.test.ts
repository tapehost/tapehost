import { describe, expect, it } from "vitest";
import { buildDeploymentGasPlan } from "@tapehost/server/lib/operator-publishing/deployment-gas-plan";

describe("deployment gas record JSON", () => {
	it("plan serializes for jsonb without bigint", () => {
		const plan = buildDeploymentGasPlan({
			containerPolicy: "new-per-deployment",
			files: [{ sizeBytes: 1000 }],
		});
		expect(() =>
			JSON.stringify({
				totalGasUnits: plan.totalGasUnits.toString(),
				lines: plan.lines.map((line) => ({
					...line,
					gasUnitsPerTx: line.gasUnitsPerTx.toString(),
				})),
			}),
		).not.toThrow();
	});
});