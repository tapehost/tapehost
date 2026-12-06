import { type CSSProperties, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { CliInstallPanel } from "@/components/marketing/cli-install-panel";
import {
	LandingNav,
	LandingSocialLinks,
	landingNavLinks,
} from "@/components/marketing/landing-nav";
import { tapehostBrowserHomeUrl } from "@/lib/tapehost-public-links";
import { MarketingSectionBackdrop } from "@/components/marketing/marketing-section-backdrop";
import { CircuitBoard } from "@/components/marketing/circuit-board";
import MagicBento from "@/components/marketing/magic-bento";
import { AiStudioMarketingSection } from "@/components/marketing/ai-studio-marketing-section";
import { TeamsMarketingSection } from "@/components/marketing/teams-marketing-section";
import "@/styles/marketing.css";
import "@/styles/marketing-theme.css";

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

const footerMarqueeScrollFactor = 0.55;
const footerMarqueeLoopSeconds = 90;
// Decay rate k ≈ 2.3/s so e^(-k*2) ≈ 1% (~2s taper-off after scrolling stops).
const footerMarqueeDecayRate = 2.3;

function FooterMarquee() {
	const containerRef = useRef<HTMLDivElement>(null);
	const trackRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const container = containerRef.current;
		const track = trackRef.current;
		if (!container || !track) {
			return;
		}
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			return;
		}

		let halfWidth = track.scrollWidth / 2;
		let offset = -halfWidth;
		let scrollVelocity = 0;
		let lastTime = performance.now();
		let lastScrollY = window.scrollY;
		let rafId = 0;
		let visible = false;

		const tick = (now: number) => {
			const dt = Math.min((now - lastTime) / 1000, 0.1);
			lastTime = now;

			const scrollY = window.scrollY;
			const scrollDelta = scrollY - lastScrollY;
			lastScrollY = scrollY;

			if (scrollDelta !== 0) {
				scrollVelocity +=
					scrollDelta * footerMarqueeScrollFactor * footerMarqueeDecayRate;
			}

			if (halfWidth > 0) {
				const baseSpeed = halfWidth / footerMarqueeLoopSeconds;
				offset += (baseSpeed + scrollVelocity) * dt;
				// Wrap seamlessly into [-halfWidth, 0) across the duplicated row.
				offset = (((offset % halfWidth) + halfWidth) % halfWidth) - halfWidth;
				track.style.transform = `translate3d(${offset}px, 0, 0)`;
			}

			scrollVelocity *= Math.exp(-footerMarqueeDecayRate * dt);
			if (Math.abs(scrollVelocity) < 0.1) {
				scrollVelocity = 0;
			}

			if (visible) {
				rafId = requestAnimationFrame(tick);
			}
		};

		const resizeObserver = new ResizeObserver(() => {
			halfWidth = track.scrollWidth / 2;
		});
		resizeObserver.observe(track);

		const intersectionObserver = new IntersectionObserver((entries) => {
			const isIntersecting = entries.some((entry) => entry.isIntersecting);
			if (isIntersecting === visible) {
				return;
			}
			visible = isIntersecting;
			if (visible) {
				lastTime = performance.now();
				lastScrollY = window.scrollY;
				rafId = requestAnimationFrame(tick);
			} else {
				scrollVelocity = 0;
				cancelAnimationFrame(rafId);
			}
		});
		intersectionObserver.observe(container);

		return () => {
			cancelAnimationFrame(rafId);
			intersectionObserver.disconnect();
			resizeObserver.disconnect();
		};
	}, []);

	return (
		<div className="th-footer-marquee" ref={containerRef} aria-hidden>
			<div className="th-footer-marquee-track" ref={trackRef}>
				<FooterMarqueeRow />
				<FooterMarqueeRow duplicate />
			</div>
		</div>
	);
}

function HeroMarkHero() {
	return <HeroMarkClassic />;
}

const bentoItems = [
	{
		title: "Connect a repo",
		description: "Link GitHub and pick a branch. Pushes can deploy automatically.",
		label: "Deploy",
		visual: "analytics" as const,
		href: "/register",
	},
	{
		title: "One dashboard",
		description: "Projects, build logs, domains, and deploy history.",
		label: "Dashboard",
		visual: "dashboard" as const,
	},
	{
		title: "Hosted builds",
		description: "We run the build on push and publish when it passes.",
		label: "Build",
		visual: "automation" as const,
		colSpan: 2,
		rowSpan: 2,
	},
	{
		title: "Publish to DeWEB",
		description: "The live site is published to DeWEB when the deploy finishes.",
		label: "DeWEB",
		visual: "integration" as const,
	},
	{
		title: "Tape viewer",
		description: "Open the published release in the browser.",
		label: "Viewer",
		visual: "security" as const,
		href: tapehostBrowserHomeUrl,
	},
	{
		title: "AI Studio",
		description: "Chat, preview in a sandbox, and publish without connecting a repo.",
		label: "Studio",
		visual: "collaboration" as const,
		href: "#ai-studio",
	},
];

const steps = [
	{
		n: "01",
		title: "Connect GitHub",
		body: "App, repo, branch.",
	},
	{
		n: "02",
		title: "Push to deploy",
		body: "Each push builds and publishes.",
	},
	{
		n: "03",
		title: "Go live",
		body: "Tape URL",
	},
];

// Staggered/interlocking 6-column -15deg Tapehost parallelogram gate.
const gateColumns = Array.from({ length: 6 }, (_, index) => index);

// Exponential settle rate (~1.8–2s inertial taper-off after scrolling stops).
const scrollSettleDecay = 2.6;
const clamp01 = (value: number) => (value <= 0 ? 0 : value >= 1 ? 1 : value);
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const smoothstep = (t: number) => t * t * (3 - 2 * t);

export function TapehostLanding() {
	const { resolvedTheme } = useTheme();
	const [themeReady, setThemeReady] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const heroRef = useRef<HTMLElement>(null);
	const productRef = useRef<HTMLElement>(null);
	const howRef = useRef<HTMLElement>(null);
	const studioRef = useRef<HTMLElement>(null);
	const teamsRef = useRef<HTMLElement>(null);
	const lightRef = useRef<HTMLElement>(null);
	const cliRef = useRef<HTMLElement>(null);
	const ctaRef = useRef<HTMLElement>(null);
	const stepRefs = useRef<Array<HTMLLIElement | null>>([]);

	useEffect(() => {
		setThemeReady(true);
	}, []);

	const bentoTheme =
		themeReady && resolvedTheme === "light" ? "light" : "dark";
	const bentoGlow =
		bentoTheme === "light" ? "24, 24, 27" : "255, 255, 255";

	useEffect(() => {
		const root = rootRef.current;
		const hero = heroRef.current;
		const product = productRef.current;
		const how = howRef.current;
		const studio = studioRef.current;
		const teams = teamsRef.current;
		const light = lightRef.current;
		const cli = cliRef.current;
		const cta = ctaRef.current;
		if (
			!root ||
			!hero ||
			!product ||
			!how ||
			!studio ||
			!teams ||
			!light ||
			!cli ||
			!cta
		) {
			return;
		}
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			return;
		}

		let vh = 1;
		let docMaxScroll = 1;
		let heroHeight = 1;
		let productTop = 0;
		let howTop = 0;
		let howHeight = 1;
		let studioTop = 0;
		let teamsTop = 0;
		let lightTop = 0;
		let lightHeight = 1;
		let cliTop = 0;
		let ctaTop = 0;

		const measure = () => {
			const scrollY = window.scrollY;
			vh = Math.max(window.innerHeight, 1);
			docMaxScroll = Math.max(
				document.documentElement.scrollHeight - vh,
				1,
			);
			heroHeight = Math.max(hero.getBoundingClientRect().height, 1);
			productTop = product.getBoundingClientRect().top + scrollY;
			const howRect = how.getBoundingClientRect();
			howTop = howRect.top + scrollY;
			howHeight = Math.max(howRect.height, 1);
			studioTop = studio.getBoundingClientRect().top + scrollY;
			teamsTop = teams.getBoundingClientRect().top + scrollY;
			const lightRect = light.getBoundingClientRect();
			lightTop = lightRect.top + scrollY;
			lightHeight = Math.max(lightRect.height, 1);
			cliTop = cli.getBoundingClientRect().top + scrollY;
			ctaTop = cta.getBoundingClientRect().top + scrollY;
		};

		const sectionProgress = (
			y: number,
			top: number,
			startRatio: number,
			endRatio: number,
		) => {
			// Clamp endY to docMaxScroll so bottom sections reach 1.0 on tall viewports.
			const endY = Math.min(top - vh * endRatio, docMaxScroll);
			const startY = Math.min(
				top - vh * startRatio,
				endY - Math.max(vh * 0.25, 120),
			);
			return clamp01((y - startY) / Math.max(endY - startY, 1));
		};

		const updateGateTrigger = () => {
			const lightMid = lightTop + lightHeight * 0.5;
			light.classList.toggle("is-open", window.scrollY >= lightMid - vh * 0.75);
		};

		const apply = (y: number) => {
			const style = root.style;
			style.setProperty("--th-hero-p", clamp01(y / heroHeight).toFixed(4));

			style.setProperty(
				"--th-product-p",
				easeOutCubic(sectionProgress(y, productTop, 0.92, 0.45)).toFixed(4),
			);
			style.setProperty(
				"--th-bento-p",
				easeOutCubic(sectionProgress(y, productTop, 0.82, 0.25)).toFixed(4),
			);

			const howParallax = clamp01((vh - (howTop - y)) / (vh + howHeight));
			const howHeadP = easeOutCubic(sectionProgress(y, howTop, 0.92, 0.48));
			const howStepsRaw = sectionProgress(y, howTop, 0.82, 0.18);
			style.setProperty("--th-how-parallax", howParallax.toFixed(4));
			style.setProperty("--th-how-head-p", howHeadP.toFixed(4));
			for (let i = 0; i < stepRefs.current.length; i++) {
				const stepEl = stepRefs.current[i];
				if (!stepEl) {
					continue;
				}
				const stepP = easeOutCubic(clamp01((howStepsRaw - i * 0.22) / 0.56));
				stepEl.style.setProperty("--th-step-p", stepP.toFixed(4));
			}

			const studioRaw = sectionProgress(y, studioTop, 0.9, 0.38);
			style.setProperty("--th-studio-p", easeOutCubic(studioRaw).toFixed(4));
			style.setProperty(
				"--th-studio-console-p",
				clamp01((studioRaw - 0.08) / 0.85).toFixed(4),
			);

			const teamsRaw = sectionProgress(y, teamsTop, 0.9, 0.38);
			style.setProperty("--th-teams-p", easeOutCubic(teamsRaw).toFixed(4));
			style.setProperty(
				"--th-teams-console-p",
				clamp01((teamsRaw - 0.08) / 0.85).toFixed(4),
			);

			const cliRaw = sectionProgress(y, cliTop, 0.92, 0.36);
			style.setProperty("--th-cli-p", easeOutCubic(cliRaw).toFixed(4));
			style.setProperty(
				"--th-cli-type",
				clamp01((cliRaw - 0.1) / 0.78).toFixed(4),
			);

			style.setProperty(
				"--th-cta-p",
				easeOutCubic(sectionProgress(y, ctaTop, 0.94, 0.38)).toFixed(4),
			);
		};

		let targetY = window.scrollY;
		let currentY = targetY;
		let lastTime = performance.now();
		let rafId = 0;

		const tick = (now: number) => {
			const dt = Math.min((now - lastTime) / 1000, 0.1);
			lastTime = now;
			targetY = window.scrollY;

			const diff = targetY - currentY;
			if (Math.abs(diff) <= 0.15) {
				currentY = targetY;
				apply(currentY);
				rafId = 0;
				return;
			}

			currentY += diff * (1 - Math.exp(-scrollSettleDecay * dt));
			apply(currentY);
			rafId = requestAnimationFrame(tick);
		};

		const wake = () => {
			targetY = window.scrollY;
			updateGateTrigger();
			if (rafId === 0) {
				lastTime = performance.now();
				rafId = requestAnimationFrame(tick);
			}
		};

		measure();
		updateGateTrigger();
		apply(currentY);

		const resizeObserver = new ResizeObserver(() => {
			measure();
			wake();
		});
		resizeObserver.observe(root);
		window.addEventListener("scroll", wake, { passive: true });
		window.addEventListener("resize", wake, { passive: true });

		return () => {
			cancelAnimationFrame(rafId);
			resizeObserver.disconnect();
			window.removeEventListener("scroll", wake);
			window.removeEventListener("resize", wake);
		};
	}, []);

	return (
		<div className="th-site" id="top" ref={rootRef}>
			<div className="th-ambient" aria-hidden />
			<LandingNav />
			<main className="th-main">
				<section className="th-hero" ref={heroRef}>
					<div className="th-wrap th-hero-grid">
						<div className="th-hero-copy">
							<p className="th-kicker">Static hosting from GitHub</p>
							<h1>
								<span className="block">Ship your site</span>
								<span className="mt-4 block">to DeWEB</span>
							</h1>
							<p className="th-lede">
								GitHub in, deploy on push, live on DeWEB.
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

				<section className="th-section" id="product" ref={productRef}>
					<div className="th-wrap">
						<div className="th-product-head">
							<p className="th-kicker">Product</p>
							<h2>Repo in, live URL out</h2>
						</div>
						<div className="mt-10 th-bento-stage">
							<MagicBento
								items={bentoItems}
								radius={8}
								theme={bentoTheme}
								glowColor={bentoGlow}
							/>
						</div>
					</div>
				</section>

				<section
					className="th-section th-has-backdrop"
					id="how"
					ref={howRef}
				>
					<MarketingSectionBackdrop
						kind="image"
						src="/marketing/motion-track.jpg"
					/>
					<div className="th-wrap">
						<div className="th-how-head">
							<p className="th-kicker">How it works</p>
							<h2>From repo to live site</h2>
						</div>
						<ol className="th-steps">
							{steps.map((step, index) => (
								<li
									className="th-step"
									key={step.n}
									ref={(element) => {
										stepRefs.current[index] = element;
									}}
								>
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

				<AiStudioMarketingSection sectionRef={studioRef} />

				<TeamsMarketingSection sectionRef={teamsRef} />

				<section className="th-section th-band" id="cli" ref={cliRef}>
					<div className="th-wrap th-cli-grid">
						<div className="th-cli-copy">
							<p className="th-kicker">CLI</p>
							<h2>Deploy from your terminal</h2>
							<p className="th-lede">
								It&apos;s that simple.
							</p>
						</div>
						<CliInstallPanel />
					</div>
				</section>

				<section className="th-light-band" id="xlayer" ref={lightRef}>
					<div className="th-gate-panel th-gate-panel-top" aria-hidden>
						<div className="th-gate-curtain" />
						<div className="th-gate-teeth">
							{gateColumns.map((column) => (
								<span
									key={column}
									className={
										column % 2 === 0 ? "th-gate-tooth" : "th-gate-gap"
									}
								/>
							))}
						</div>
					</div>

					<div className="th-light-body">
						<CircuitBoard />
					</div>

					<div className="th-xlayer-header">
						<h2 className="th-xlayer-title">Powered by X Layer</h2>
					</div>

					<div className="th-gate-panel th-gate-panel-bottom" aria-hidden>
						<div className="th-gate-teeth">
							{gateColumns.map((column) => (
								<span
									key={column}
									className={
										column % 2 === 1 ? "th-gate-tooth" : "th-gate-gap"
									}
								/>
							))}
						</div>
						<div className="th-gate-curtain" />
					</div>
				</section>

				<section className="th-section th-cta" ref={ctaRef}>
					<div className="th-wrap th-cta-inner">
						<p className="th-kicker">Get started</p>
						<h2>Connect GitHub and publish to DeWEB</h2>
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
							<h2>GitHub → DeWEB.</h2>
							<p>Build, publish, manage.</p>
							<LandingSocialLinks className="th-footer-socials" />
						</div>
						<div className="th-footer-col">
							<h3>Resources</h3>
							{landingNavLinks.map((item) => (
								<a key={item.label} href={item.href}>
									{item.label}
								</a>
							))}
						</div>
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
