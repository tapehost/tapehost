/** Same-origin TapeKit testnet viewer shell (served by Vite / Vercel rewrites). */
export const TAPE_VIEWER_SHELL_PATH =
	"/apps/deweb-viewer/web/testnet-viewer/index.html";

export function tapeViewerShellHref(origin = window.location.origin): string {
	return new URL(TAPE_VIEWER_SHELL_PATH, origin).href;
}

export function openTapeViewerShell(): void {
	window.open(tapeViewerShellHref(), "_blank", "noopener,noreferrer");
}
