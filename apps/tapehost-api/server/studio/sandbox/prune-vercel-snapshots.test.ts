import { describe, expect, it } from "vitest";
import { pickSnapshotIdsToPrune } from "./prune-vercel-snapshots";

const mb = (n: number) => n * 1024 * 1024;

describe("pickSnapshotIdsToPrune", () => {
	it("deletes oldest snapshots until total is under the cap", () => {
		const items = [
			{ id: "old", sizeBytes: mb(500), createdAt: 1 },
			{ id: "mid", sizeBytes: mb(500), createdAt: 2 },
			{ id: "new", sizeBytes: mb(500), createdAt: 3 },
		];
		expect(pickSnapshotIdsToPrune(items, mb(1000))).toEqual(["old"]);
		expect(pickSnapshotIdsToPrune(items, mb(1500))).toEqual([]);
		expect(pickSnapshotIdsToPrune(items, mb(500))).toEqual(["old", "mid"]);
	});
});