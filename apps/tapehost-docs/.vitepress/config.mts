import { defineConfig } from "vitepress";

const dashboardUrl = "https://testnet.tapehost.com";

export default defineConfig({
	title: "Tapehost Docs",
	description: "Publish static sites from GitHub to DeWEB.",
	cleanUrls: true,
	appearance: "force-dark",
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
		logo: "/logo.svg",
		siteTitle: "Tapehost",
		nav: [
			{ text: "Documentation", link: "/" },
			{
				text: "Dashboard",
				link: dashboardUrl,
				target: "_blank",
				rel: "noreferrer",
			},
		],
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
					{ text: "Previews", link: "/previews" },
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
		socialLinks: [
			{
				icon: "github",
				link: "https://github.com/tapehost/tapehost",
			},
			{
				icon: "twitter",
				link: "https://x.com/Tapehosthq",
			},
		],
		footer: {
			message: "GitHub in. Live on DeWEB.",
			copyright: "Tapehost",
		},
		search: { provider: "local" },
	},
});