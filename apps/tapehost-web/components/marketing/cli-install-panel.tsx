import { cliInstallCurl } from "@/lib/tapehost-public-links";
import copy from "copy-to-clipboard";
import { useEffect, useState } from "react";

const installCommand = cliInstallCurl;

const cliInstallTabs = [
	{
		id: "script",
		label: "curl",
		icon: "/marketing/cli/bash.svg",
		command: installCommand,
	},
	{
		id: "npm",
		label: "npm",
		icon: "/marketing/cli/npm.svg",
		command: "npm i -g @tapehost/cli",
	},
	{
		id: "pnpm",
		label: "pnpm",
		icon: "/marketing/cli/pnpm.svg",
		command: "pnpm add -g @tapehost/cli",
	},
	{
		id: "yarn",
		label: "yarn",
		icon: "/marketing/cli/yarn.svg",
		command: "yarn global add @tapehost/cli",
	},
	{
		id: "bun",
		label: "bun",
		icon: "/marketing/cli/bun.svg",
		command: "bun install -g @tapehost/cli",
	},
	{
		id: "npx",
		label: "npx",
		icon: "/marketing/cli/npm.svg",
		command: "npx @tapehost/cli login\nnpx @tapehost/cli deploy",
	},
] as const;

type CliInstallTabId = (typeof cliInstallTabs)[number]["id"];

export function CliInstallPanel() {
	const [activeTab, setActiveTab] = useState<CliInstallTabId>("script");
	const [copied, setCopied] = useState(false);

	const active = cliInstallTabs.find((tab) => tab.id === activeTab) ?? cliInstallTabs[0];

	useEffect(() => {
		setCopied(false);
	}, [activeTab]);

	return (
		<div className="th-term">
			<div className="th-term-bar">
				<i />
				<i />
				<i />
				<em>tapehost</em>
				<button
					type="button"
					className="th-copy"
					onClick={() => {
						copy(active.command);
						setCopied(true);
					}}
				>
					{copied ? "Copied" : "Copy"}
				</button>
			</div>

			<div className="th-cli-tabs" role="tablist" aria-label="CLI install method">
				{cliInstallTabs.map((tab) => (
					<button
						key={tab.id}
						type="button"
						className="th-cli-tab"
						role="tab"
						id={`th-cli-tab-${tab.id}`}
						aria-selected={activeTab === tab.id}
						aria-controls="th-cli-panel"
						onClick={() => setActiveTab(tab.id)}
					>
						<img src={tab.icon} alt="" width={18} height={18} draggable={false} />
						<span>{tab.label}</span>
					</button>
				))}
			</div>

			<div
				className="th-cli-panel"
				role="tabpanel"
				id="th-cli-panel"
				aria-labelledby={`th-cli-tab-${activeTab}`}
			>
				<pre className="th-term-pre">
					<span className="th-prompt">$</span>
					<span className="th-cmd-wrap">
						<span className="th-cmd-ghost" aria-hidden>
							{active.command}
						</span>
						<span className="th-cmd-lit">{active.command}</span>
					</span>
				</pre>
				{activeTab === "npx" ? (
					<p className="th-cli-hint">Run without a global install.</p>
				) : null}
			</div>
		</div>
	);
}