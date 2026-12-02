import copy from "copy-to-clipboard";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LandingNav, landingNav } from "@/components/marketing/landing-nav";
import { MarketingSectionBackdrop } from "@/components/marketing/marketing-section-backdrop";
import MagicBento from "@/components/marketing/magic-bento";
import "@/styles/marketing.css";

const HeroMark3D = lazy(() =>
	import("@/components/marketing/hero-mark-3d").then((module) => ({
		default: module.HeroMark3D,
	})),
);

const installCommand = "curl -fsSL https://tapehost.cloud/install.sh | sh";

const TAPEHOST_MARK_PATHS = [
	"M31.6822 29H98.8822L82.2822 94H13.8822L31.6822 29Z",
	"M160.882 29H226.118L210.082 94H145.082L160.882 29Z",
	"M82.3822 95H143.882L115.582 211H52.8822L82.3822 95Z",
] as const;

function HeroMarkClassic() {
	return (
		<svg className="th-mark th-mark-classic" viewBox="0 0 240 240" aria-hidden>
			{TAPEHOST_MARK_PATHS.map((d) => (
				<path key={d} d={d} />
			))}
		</svg>
	);
}

const footerMarqueeRepeats = 6;

function FooterMarqueeMark() {
	return (
		<span className="th-footer-marquee-mark">
			<svg className="th-footer-marquee-logo" viewBox="0 0 240 240" aria-hidden>
				{TAPEHOST_MARK_PATHS.map((d) => (
					<path key={d} d={d} />
				))}
			</svg>
		</span>
	);
}

function FooterMarqueeUnit() {
	return (
		<span className="th-footer-marquee-unit">
			<span className="th-footer-marquee-word">tapehost</span>
			<FooterMarqueeMark />
		</span>
	);
}

function FooterMarqueeRow({ duplicate }: { duplicate?: boolean }) {
	return (
		<div
			className="th-footer-marquee-row"
			{...(duplicate ? { "aria-hidden": true } : {})}
		>
			{Array.from({ length: footerMarqueeRepeats }, (_, index) => (
				<FooterMarqueeUnit key={index} />
			))}
		</div>
	);
}

function FooterMarquee() {
	return (
		<div className="th-footer-marquee" aria-hidden>
			<div className="th-footer-marquee-track">
				<FooterMarqueeRow />
				<FooterMarqueeRow duplicate />
			</div>
		</div>
	);
}

function HeroMarkHero() {
	const [cloth, setCloth] = useState(true);
	const toggle = () => setCloth((value) => !value);

	return (
		<div
			className="th-mark-3d th-mark-toggle"
			role="button"
			tabIndex={0}
			onClick={toggle}
			onKeyDown={(event) => {
				if (event.key === "Enter" || event.key === " ") {
					event.preventDefault();
					toggle();
				}
			}}
			aria-label={
				cloth ? "Show classic Tapehost mark" : "Show cloth Tapehost mark"
			}
		>
			{cloth ? (
				<Suspense fallback={<HeroMarkClassic />}>
					<HeroMark3D className="th-mark-3d-host" />
				</Suspense>
			) : (
				<HeroMarkClassic />
			)}
		</div>
	);
}

const bentoItems = [
	{
		title: "Deploy to TapeOut",
		description:
			"Connect a repo and publish. Your static site lands on DeWEB with a link you can open.",
		label: "Deploy",
		visual: "analytics" as const,
		href: "/register",
	},
	{
		title: "One dashboard",
		description: "Projects, builds, domains, and deployment history in one place.",
		label: "Dashboard",
		visual: "dashboard" as const,
	},
	{
		title: "Branch previews",
		description: "Share a preview URL before you promote a branch to production.",
		label: "Previews",
		visual: "collaboration" as const,
		colSpan: 2,
		rowSpan: 2,
	},
	{
		title: "Off-box builds",
		description:
			"Tapehost builds on a worker. You get the release without running compile jobs yourself.",
		label: "Build",
		visual: "automation" as const,
		colSpan: 2,
		rowSpan: 2,
	},
	{
		title: "Connected on TapeOut",
		description:
			"Tapehost links your repo to GitHub, X Layer, and TapeOut so publish and read use the same stack.",
		label: "Stack",
		visual: "integration" as const,
	},
	{
		title: "Tape viewer",
		description: "Open the live site the way the chain reads it on TapeOut.",
		label: "Viewer",
		visual: "security" as const,
	},
];

const steps = [
	{
		n: "01",
		title: "Build",
		body: "A worker clones the project and produces the static output.",
	},
	{
		n: "02",
		title: "Publish",
		body: "That output is published to DeWEB and receives an address.",
	},
	{
		n: "03",
		title: "Open",
		body: "Domains, previews, and the tape viewer all point at the same release.",
	},
];

export function TapehostLanding() {
	const rootRef = useRef<HTMLDivElement>(null);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		const root = rootRef.current;
		if (!root) {
			return;
		}
		const nodes = root.querySelectorAll(".th-reveal");
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						entry.target.classList.add("is-in");
						observer.unobserve(entry.target);
					}
				}
			},
			{ threshold: 0.2 },
		);
		for (const node of nodes) {
			observer.observe(node);
		}
		return () => observer.disconnect();
	}, []);

	return (
		<div className="th-site" id="top" ref={rootRef}>
			<div className="th-ambient" aria-hidden />
			<LandingNav />
			<main className="th-main">
				<section className="th-hero">
					<div className="th-wrap th-hero-grid">
						<div className="th-hero-copy">
							<p className="th-kicker">Static hosting on TapeOut</p>
							<h1>
								Deploy sites
								<br />
								to DeWEB
							</h1>
							<p className="th-lede">
								Tapehost builds your site off-box, publishes it to DeWEB, and
								keeps deployments, domains, and previews in one dashboard.
							</p>
							<div className="th-actions">
								<Link className="th-btn th-btn-primary" href="/register">
									Get started
								</Link>
								<Link className="th-btn th-btn-ghost" href="/login">
									Log in
								</Link>
							</div>
						</div>
						<HeroMarkHero />
					</div>
				</section>

				<section className="th-section" id="product">
					<div className="th-wrap">
						<div className="th-split th-reveal">
							<div>
								<p className="th-kicker">Product</p>
								<h2>Everything required to publish a static site</h2>
							</div>
							<p>
								Build off-box. Publish to DeWEB. Manage the release from one
								dashboard.
							</p>
						</div>
						<div className="mt-10">
							<MagicBento
								items={bentoItems}
								radius={8}
								glowColor="255, 255, 255"
							/>
						</div>
					</div>
				</section>

				<section className="th-section th-has-backdrop" id="how">
					<MarketingSectionBackdrop
						kind="image"
						src="/marketing/motion-track.jpg"
					/>
					<div className="th-wrap">
						<div className="th-reveal">
							<p className="th-kicker">How it works</p>
							<h2>From repo to live site</h2>
						</div>
						<ol className="th-steps">
							{steps.map((step) => (
								<li className="th-step" key={step.n}>
									<b>{step.n}</b>
									<div>
										<h3>{step.title}</h3>
										<p>{step.body}</p>
									</div>
								</li>
							))}
						</ol>
					</div>
				</section>

				<section className="th-section th-band" id="cli">
					<div className="th-wrap th-cli-grid">
						<div className="th-reveal">
							<p className="th-kicker">CLI</p>
							<h2>Install the Tapehost CLI</h2>
							<p className="th-lede">
								The CLI is not available yet. This is the command it will use.
							</p>
						</div>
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
										copy(installCommand);
										setCopied(true);
									}}
								>
									{copied ? "Copied" : "Copy"}
								</button>
							</div>
							<pre>
								<span className="th-prompt">$</span>
								{installCommand}
							</pre>
							<p className="th-soon">Not available yet</p>
						</div>
					</div>
				</section>

				<section className="th-section th-cta">
					<div className="th-wrap">
						<p className="th-kicker">Get started</p>
						<h2>Publish your next site on DeWEB</h2>
						<div className="th-actions">
							<Link className="th-btn th-btn-primary" href="/register">
								Create an account
							</Link>
							<Link className="th-btn th-btn-ghost" href="/login">
								Log in
							</Link>
						</div>
					</div>
				</section>
			</main>

			<footer className="th-footer">
				<div className="th-wrap">
					<div className="th-footer-grid">
						<div className="th-footer-brand">
							<a href="#top" className="th-brand" aria-label="Tapehost home">
								<img src="/logo.svg" alt="" />
								tapehost
							</a>
							<h2>Sites on DeWEB.</h2>
							<p>Build off-box. Publish to DeWEB. Manage the release in Tapehost.</p>
						</div>
						{landingNav
							.filter((group) =>
								["products", "developers", "support"].includes(group.id),
							)
							.map((group) => (
								<div className="th-footer-col" key={group.id}>
									<h3>{group.label}</h3>
									{group.items.map((item) => (
										<button key={item.title} type="button">
											{item.title}
										</button>
									))}
								</div>
							))}
					</div>
					<div className="th-footer-legal">
						<span>Tapehost</span>
						<Link href="/login">Log in</Link>
						<Link href="/register">Create an account</Link>
						<a href="https://tapehost.cloud">Terms</a>
						<a href="https://tapehost.cloud">Privacy</a>
					</div>
				</div>
				<FooterMarquee />
			</footer>
		</div>
	);
}
