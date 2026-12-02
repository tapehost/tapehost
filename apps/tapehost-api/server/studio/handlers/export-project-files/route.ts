import { NextResponse } from "next/server";

declare global {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	var activeSandbox: any;
}

const MAX_TOTAL_BYTES = 2_000_000;

export async function POST() {
	try {
		if (!global.activeSandbox) {
			return NextResponse.json(
				{ success: false, error: "No active sandbox" },
				{ status: 400 },
			);
		}

		const findResult = await global.activeSandbox.runCommand({
			cmd: "find",
			args: [
				".",
				"-name",
				"node_modules",
				"-prune",
				"-o",
				"-name",
				".git",
				"-prune",
				"-o",
				"-name",
				"dist",
				"-prune",
				"-o",
				"-type",
				"f",
				"-print",
			],
		});

		if (findResult.exitCode !== 0) {
			throw new Error("Failed to list sandbox files");
		}

		const paths = (await findResult.stdout())
			.split("\n")
			.map((p: string) => p.trim())
			.filter(Boolean);

		const files: { path: string; content: string }[] = [];
		let total = 0;

		for (const filePath of paths) {
			const cat = await global.activeSandbox.runCommand({
				cmd: "cat",
				args: [filePath],
			});
			if (cat.exitCode !== 0) continue;
			const content = await cat.stdout();
			total += content.length;
			if (total > MAX_TOTAL_BYTES) {
				return NextResponse.json(
					{
						success: false,
						error: "Project export exceeds size limit for publish",
					},
					{ status: 413 },
				);
			}
			files.push({
				path: filePath.replace(/^\.\//, ""),
				content,
			});
		}

		return NextResponse.json({ success: true, files });
	} catch (error) {
		return NextResponse.json(
			{
				success: false,
				error: error instanceof Error ? error.message : String(error),
			},
			{ status: 500 },
		);
	}
}