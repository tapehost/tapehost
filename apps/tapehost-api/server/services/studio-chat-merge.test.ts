import { describe, expect, it } from "vitest";
import { mergeChatMessages } from "./studio-chat-merge";

describe("mergeChatMessages", () => {
	it("appends new messages in order", () => {
		const merged = mergeChatMessages(
			[{ id: "u-1", role: "user", content: "hi" }],
			[{ id: "a-1", role: "ai", content: "hello" }],
		);
		expect(merged.map((m) => m.id)).toEqual(["u-1", "a-1"]);
	});

	it("replaces a message with the same id in place instead of duplicating", () => {
		const merged = mergeChatMessages(
			[
				{ id: "u-1", role: "user", content: "hi" },
				{ id: "a-1", role: "ai", content: "generated" },
			],
			[
				{ id: "u-1", role: "user", content: "hi" },
				{ id: "a-1", role: "error", content: "build failed", files: ["src/App.jsx"] },
			],
		);
		expect(merged).toEqual([
			{ id: "u-1", role: "user", content: "hi" },
			{ id: "a-1", role: "error", content: "build failed", files: ["src/App.jsx"] },
		]);
	});
});
