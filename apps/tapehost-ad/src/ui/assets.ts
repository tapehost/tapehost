import { staticFile } from "remotion";

export const assets = {
	logo: staticFile("logo.svg"),
	logoLight: staticFile("logo-light.png"),
	logoWhite: staticFile("tapehost_logo_white.png"),
	mark: staticFile("marketing/tapehost.svg"),
	og: staticFile("og.png"),
	github: staticFile("marketing/github.svg"),
	chrome: staticFile("marketing/chrome.svg"),
	xlayer: staticFile("marketing/xlayer.svg"),
	okx: staticFile("marketing/okx.svg"),
	cliBash: staticFile("marketing/cli/bash.svg"),
	cliPnpm: staticFile("marketing/cli/pnpm.svg"),
} as const;