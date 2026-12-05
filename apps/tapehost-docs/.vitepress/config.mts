import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitepress";

const dir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	vite: {
		resolve: {
			alias: {
				"@tapehost/urls": path.resolve(dir, "../../../packages/urls/src/index.ts"),
			},
		},
		ssr: {
			noExternal: ["@tapehost/urls"],
		},
	},
	title: "Tapehost Docs",
	description: "Publish static sites from GitHub to DeWEB.",
	cleanUrls: true,
	appearance: true,
	outline: {
		level: [2, 3],
		label: "On this page",
	},
	head: [
		[
			"link",
			{
				rel: "preconnect",
				href: "https://fonts.googleapis.com",
			},
		],
		[
			"link",
			{
				rel: "preconnect",
				href: "https://fonts.gstatic.com",
				crossorigin: "",
			},
		],
		[
			"link",
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
			},
		],
	],
	themeConfig: {
		logo: {
			light: "/logo-auth-light.png",
			dark: "/logo-auth.png",
		},
		siteTitle: false,
		nav: [],
		sidebar: [
			{
				text: "Start",
				items: [
					{ text: "Getting started", link: "/" },
					{ text: "Going LIVE", link: "/going-live" },
				],
			},
			{
				text: "Platform",
				items: [
					{ text: "Deployments", link: "/deployments" },
					{ text: "Domains", link: "/domains" },
					{ text: "Build workers", link: "/build-workers" },
					{ text: "Tape viewer", link: "/tape-viewer" },
				],
			},
			{
				text: "Teams",
				items: [{ text: "Organizations", link: "/teams" }],
			},
		],
		socialLinks: [],
		footer: {
			message: "GitHub in. Live on DeWEB.",
			copyright: "Tapehost",
		},
		search: { provider: "local" },
	},
});