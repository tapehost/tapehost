import { renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { useSearchParams } from "./navigation";

describe("next-compat useSearchParams", () => {
	it("returns URLSearchParams (Next App Router shape), not React Router’s tuple", () => {
		const wrapper = ({ children }: { children: ReactNode }) =>
			createElement(
				MemoryRouter,
				{ initialEntries: ["/studio?model=gpt-4"] },
				children,
			);

		const { result } = renderHook(() => useSearchParams(), { wrapper });
		expect(typeof result.current.get).toBe("function");
		expect(result.current.get("model")).toBe("gpt-4");
		expect(Array.isArray(result.current)).toBe(false);
	});
});