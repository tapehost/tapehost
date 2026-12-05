/** Canonical Tape browser home on the dedicated browser origin. */
export function tapeBrowserHomeUrl(): string | null {
	const base = import.meta.env.VITE_TAPE_LINK_BASE?.trim();
	if (!base) {
		return null;
	}
	return `${base.replace(/\/+$/, "")}/testnet`;
}