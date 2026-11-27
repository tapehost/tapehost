import { ExecError } from "./process/ExecError";

/** Turn subprocess / thrown errors into text for deployment logs and UI. */
export const formatDeployError = (error: unknown): string => {
	if (error instanceof ExecError) {
		const parts = [error.message];
		if (error.stderr?.trim()) {
			parts.push(error.stderr.trim());
		} else if (error.stdout?.trim()) {
			parts.push(error.stdout.trim());
		}
		return parts.join("\n");
	}
	if (error instanceof Error) {
		const withIo = error as Error & { stderr?: string; stdout?: string };
		if (withIo.stderr?.trim()) {
			return `${error.message}\n${withIo.stderr.trim()}`;
		}
		return error.message;
	}
	return String(error);
};