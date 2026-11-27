import { describe, expect, it } from "vitest";
import { decodeFunctionData, getAddress } from "viem";
import { TAPEKIT_OPERATOR_DELEGATION_ABI } from "../../../../../packages/server/src/constants/tapekit-operator-delegation";
import {
	encodeRevokeOperatorCalldata,
	encodeSetOperatorCalldata,
	isOperatorActiveOnChain,
} from "../../../../../packages/server/src/lib/tapekit-operator-delegation/on-chain";

describe("tapekit operator delegation calldata", () => {
	const container = getAddress("0x0000000000000000000000000000000000000abc");
	const operator = getAddress("0x0000000000000000000000000000000000000def");

	it("encodes setOperator(container, operator, ttl)", () => {
		const data = encodeSetOperatorCalldata({
			container,
			operator,
			ttlSeconds: 3600n,
		});
		const decoded = decodeFunctionData({
			abi: TAPEKIT_OPERATOR_DELEGATION_ABI,
			data,
		});
		expect(decoded.functionName).toBe("setOperator");
		expect(decoded.args?.[0]).toBe(container);
		expect(decoded.args?.[1]).toBe(operator);
		expect(decoded.args?.[2]).toBe(3600n);
	});

	it("encodes revoke as zero operator", () => {
		const data = encodeRevokeOperatorCalldata({ container });
		const decoded = decodeFunctionData({
			abi: TAPEKIT_OPERATOR_DELEGATION_ABI,
			data,
		});
		expect(decoded.args?.[1]).toBe(getAddress("0x0000000000000000000000000000000000000000"));
		expect(decoded.args?.[2]).toBe(0n);
	});
});

describe("isOperatorActiveOnChain", () => {
	const operator = getAddress("0x0000000000000000000000000000000000000def");
	const container = getAddress("0x0000000000000000000000000000000000000abc");

	it("rejects expired until", () => {
		expect(
			isOperatorActiveOnChain({
				parsed: {
					container,
					operator,
					setBy: operator,
					until: 100,
				},
				expectedOperator: operator,
				nowSeconds: 200,
			}),
		).toBe(false);
	});

	it("accepts matching active operator", () => {
		expect(
			isOperatorActiveOnChain({
				parsed: {
					container,
					operator,
					setBy: operator,
					until: 9_999_999_999,
				},
				expectedOperator: operator,
				nowSeconds: 1_700_000_000,
			}),
		).toBe(true);
	});
});