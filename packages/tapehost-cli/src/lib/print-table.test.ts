import * as p from "@clack/prompts";
import { describe, expect, it, vi } from "vitest";
import { printTable } from "./print-table";

describe("printTable", () => {
	it("prints header and rows", () => {
		const lines: string[] = [];
		const spy = vi.spyOn(p.log, "message").mockImplementation((msg) => {
			lines.push(msg);
		});
		printTable(
			[
				{ key: "a", label: "ColA" },
				{ key: "b", label: "ColB" },
			],
			[{ a: "x", b: "y" }],
		);
		expect(lines.length).toBeGreaterThanOrEqual(3);
		expect(lines[0]).toContain("ColA");
		expect(lines[2]).toContain("x");
		spy.mockRestore();
	});
});