import * as p from "@clack/prompts";

export class NotSignedInError extends Error {
	constructor() {
		super("Not signed in.");
		this.name = "NotSignedInError";
	}
}

export function isNotSignedInError(error: unknown): boolean {
	return error instanceof NotSignedInError;
}

export function reportNotSignedIn(): void {
	p.log.message("Not signed in.");
	p.log.info("Run `tapehost login`.");
	p.outro("");
}

/** Prints the not-signed-in UX and returns true when `error` was handled. */
export function handleNotSignedIn(error: unknown): boolean {
	if (!isNotSignedInError(error)) {
		return false;
	}
	reportNotSignedIn();
	return true;
}