import * as p from "@clack/prompts";

export type WithSpinnerOptions = {
	enabled?: boolean;
};

export function shouldShowSpinner(options?: WithSpinnerOptions): boolean {
	if (options?.enabled === false) {
		return false;
	}
	return Boolean(process.stderr.isTTY);
}

export async function withSpinner<T>(
	label: string,
	fn: () => Promise<T>,
	options?: WithSpinnerOptions,
): Promise<T> {
	if (!shouldShowSpinner(options)) {
		return fn();
	}
	const spinner = p.spinner();
	spinner.start(label);
	try {
		return await fn();
	} finally {
		spinner.stop(label);
	}
}