import { defineConfig } from "vitepress";

export default defineConfig({
	title: "Tapehost Docs",
	description:
		"Publish static sites from GitHub to DeWEB on X Layer testnet.",
	cleanUrls: true,
	appearance: "force-dark",
	themeConfig: {
		logo: "/logo.svg",
		nav: [
			{ text: "Docs", link: "/" },
			{ text: "API", link: "/api" },
			{ text: "CLI", link: "/cli" },
			{ text: "Dashboard", link: "https://testnet.tapehost.com" },
		],
		sidebar: [
			{
				text: "Start",
				items: [
					{ text: "Overview", link: "/" },
					{ text: "Publish a site", link: "/getting-started" },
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
				text: "Developers",
				items: [
					{ text: "API", link: "/api" },
					{ text: "CLI", link: "/cli" },
				],
			},
		],
		search: { provider: "local" },
	},
});
