import { type CSSProperties, type RefObject } from "react";
import Link from "next/link";
import { tapehostDocsUrl } from "@/lib/tapehost-public-links";

const studioPoints = [
	"Describe what you want.",
	"Preview it LIVE.",
	"Publish to DeWEB.",
] as const;

const chatLines = [
	{
		role: "user" as const,
		text: "Landing page for a coffee roastery—hero, menu, and contact form.",
	},
	{
		role: "ai" as const,
		text: "Applied layout and styles. Preview is ready.",
		files: ["src/App.tsx", "src/index.css"],
	},
] as const;

function StudioConsole() {
	return (
		<div className="th-studio-console" aria-hidden>
			<div className="th-studio-console-bar">
				<span className="th-studio-console-dots" aria-hidden>
					<i />
					<i />
					<i />
				</span>
				<span className="th-studio-console-title">AI Studio</span>
				<span className="th-studio-publish-chip">Publish</span>
			</div>

			<div className="th-studio-console-split">
				<div className="th-studio-chat">
					<div className="th-studio-chat-head">
						<strong>roastery-site</strong>
						<span>chat · preview</span>
					</div>
					<ul className="th-studio-chat-thread">
						{chatLines.map((line, index) => (
							<li
								key={index}
								className={
									line.role === "user"
										? "th-studio-chat-bubble is-user"
										: "th-studio-chat-bubble is-ai"
								}
								style={{ "--th-studio-i": index } as CSSProperties}
							>
								<p>{line.text}</p>
								{"files" in line && line.files ? (
									<ul className="th-studio-file-chips">
										{line.files.map((file) => (
											<li key={file}>{file}</li>
										))}
									</ul>
								) : null}
							</li>
						))}
					</ul>
					<div className="th-studio-prompt-mock">
						<span>Iterate on the hero copy…</span>
					</div>
				</div>

				<div className="th-studio-preview">
					<div className="th-studio-preview-chrome">
						<span />
						<span className="th-studio-preview-url">preview.tapehost.dev</span>
					</div>
					<div className="th-studio-preview-canvas">
						<div className="th-studio-preview-hero" />
						<div className="th-studio-preview-row">
							<span />
							<span />
							<span />
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}

type Props = {
	sectionRef: RefObject<HTMLElement | null>;
};

export function AiStudioMarketingSection({ sectionRef }: Props) {
	const docsHref = `${tapehostDocsUrl.replace(/\/+$/, "")}/ai-studio`;

	return (
		<section className="th-section th-studio" id="ai-studio" ref={sectionRef}>
			<div className="th-studio-ambient" aria-hidden />
			<div className="th-wrap th-studio-grid">
				<StudioConsole />
				<div className="th-studio-copy">
					<p className="th-kicker">AI Studio</p>
					<h2>Build with prompts</h2>
					<p className="th-lede">
						Build and ship websites in your dashboard with AI.
					</p>
					<ul className="th-studio-points">
						{studioPoints.map((point) => (
							<li key={point}>{point}</li>
						))}
					</ul>
					<div className="th-studio-actions">
						<Link className="th-btn th-btn-primary" href="/register">
							Start building
						</Link>
						<a className="th-btn th-btn-ghost" href={docsHref}>
							Read the docs
						</a>
					</div>
				</div>
			</div>
		</section>
	);
}