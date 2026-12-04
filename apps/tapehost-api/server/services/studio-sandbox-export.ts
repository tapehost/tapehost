import {
	runWithStudioActor,
	type StudioActor,
} from "@/server/studio/studio-actor";
import { getStudioRuntime } from "@/server/studio/studio-runtime";
import { ensureProjectVercelSandbox } from "./studio-vercel-sandbox";

const commandText = async (
	result: {
		stdout: () => Promise<string>;
		stderr: () => Promise<string>;
	},
	stream: "stdout" | "stderr",
) => (await result[stream].call(result)).trim();

/** Zips the project's sandbox files in the same shape the CLI uploads. */
export const exportStudioSandboxZip = (actor: StudioActor) =>
	runWithStudioActor(actor, async () => {
		await ensureProjectVercelSandbox(actor);
		const sandbox = getStudioRuntime().activeSandboxProvider?.sandbox;
		if (!sandbox) throw new Error("Studio sandbox is not active");

		const zip = await sandbox.runCommand({
			cmd: "bash",
			args: [
				"-c",
				`cd /vercel/sandbox && zip -r /tmp/project.zip . -x "node_modules/*" ".git/*" ".next/*" "dist/*" "build/*" "*.log"`,
			],
		});
		if (zip.exitCode !== 0) {
			throw new Error(
				(await commandText(zip, "stderr")) || "Failed to zip sandbox",
			);
		}

		const encoded = await sandbox.runCommand({
			cmd: "base64",
			args: ["/tmp/project.zip"],
		});
		if (encoded.exitCode !== 0) {
			throw new Error(
				(await commandText(encoded, "stderr")) || "Failed to read sandbox zip",
			);
		}

		return Buffer.from(await commandText(encoded, "stdout"), "base64");
	});
