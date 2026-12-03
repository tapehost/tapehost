import {
	BookOpen,
	Braces,
	ChevronDown,
	Cpu,
	Eye,
	GitBranch,
	Globe,
	Link2,
	Rocket,
	Terminal,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AuthHeaderBrand } from "@/components/shared/logo";
import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";

const docsUrl = "https://docs.testnet.tapehost.com";

export const landingNav = [
	{
		id: "products",
		label: "Products",
		kicker: "Product",
		blurb: "Connect GitHub, publish to DeWEB, manage releases in Tapehost.",
		items: [
			{
				title: "DeWEB sites",
				detail: "Publish a static site from GitHub.",
				icon: Globe,
				href: `${docsUrl}/getting-started`,
			},
			{
				title: "Build workers",
				detail: "Clone, build, and publish on workers.",
				icon: Cpu,
				href: `${docsUrl}/build-workers`,
			},
			{
				title: "Deployments",
				detail: "Auto deploy on push, or trigger releases yourself.",
				icon: Rocket,
				href: `${docsUrl}/deployments`,
			},
			{
				title: "Domains",
				detail: "Bind a name to a published site.",
				icon: Link2,
				href: `${docsUrl}/domains`,
			},
			{
				title: "Previews",
				detail: "Preview deploys for pull requests.",
				icon: GitBranch,
				href: `${docsUrl}/previews`,
			},
			{
				title: "Tape viewer",
				detail: "Open a published site from its address.",
				icon: Eye,
				href: `${docsUrl}/tape-viewer`,
			},
		],
	},
	{
		id: "developers",
		label: "Developers",
		kicker: "Developers",
		blurb: "Guides, API reference, and the CLI.",
		items: [
			{
				title: "Documentation",
				detail: "Connect a repo and publish a site.",
				icon: BookOpen,
				href: docsUrl,
			},
			{
				title: "API",
				detail: "OpenAPI reference for the Tapehost API.",
				icon: Braces,
				href: `${docsUrl}/api`,
			},
			{
				title: "CLI",
				detail: "Install and deploy from the terminal.",
				icon: Terminal,
				href: `${docsUrl}/cli`,
			},
		],
	},
] as const;

function IconMenu3Line() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="th-menu-icon-24">
			<path d="M3 4H21V6H3V4ZM9 11H21V13H9V11ZM3 18H21V20H3V18Z" />
		</svg>
	);
}

function IconCloseLine() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="th-menu-icon-24">
			<path d="M11.9997 10.5865L16.9495 5.63672L18.3637 7.05093L13.4139 12.0007L18.3637 16.9504L16.9495 18.3646L11.9997 13.4149L7.04996 18.3646L5.63574 16.9504L10.5855 12.0007L5.63574 7.05093L7.04996 5.63672L11.9997 10.5865Z" />
		</svg>
	);
}

function IconGithub() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={20} height={20}>
			<path d="M12 0.296c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.387 0.6 0.111 0.82-0.261 0.82-0.577 0-0.285-0.01-1.04-0.015-2.04-3.338 0.724-4.042-1.61-4.042-1.61-0.546-1.386-1.333-1.756-1.333-1.756-1.089-0.745 0.083-0.729 0.083-0.729 1.205 0.084 1.838 1.236 1.838 1.236 1.07 1.835 2.807 1.304 3.492 0.997 0.107-0.775 0.418-1.305 0.762-1.605-2.665-0.303-5.466-1.332-5.466-5.93 0-1.31 0.469-2.381 1.236-3.221-0.124-0.303-0.535-1.527 0.117-3.176 0 0 1.008-0.322 3.301 1.23 0.957-0.266 1.983-0.399 3.003-0.404 1.02 0.005 2.047 0.138 3.006 0.404 2.291-1.552 3.297-1.23 3.297-1.23 0.653 1.649 0.242 2.873 0.118 3.176 0.77 0.84 1.235 1.911 1.235 3.221 0 4.609-2.804 5.624-5.479 5.921 0.43 0.372 0.814 1.102 0.814 2.222 0 1.606-0.015 2.898-0.015 3.293 0 0.319 0.216 0.694 0.825 0.576 4.765-1.589 8.199-6.085 8.199-11.386 0-6.627-5.373-12-12-12z" />
		</svg>
	);
}

function IconTelegram() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={20} height={20}>
			<path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
		</svg>
	);
}

function IconX() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={20} height={20}>
			<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
		</svg>
	);
}

const landingSocials = [
	{
		label: "GitHub",
		href: "https://github.com/TapeOutProtocol",
		Icon: IconGithub,
	},
	{
		label: "Telegram",
		href: "https://t.me/tapehost",
		Icon: IconTelegram,
	},
	{
		label: "X",
		href: "https://x.com/tapehost",
		Icon: IconX,
	},
] as const;

function MarketingNavBrand({
	logoUrl,
	logoLightUrl,
	appName,
	onClick,
}: {
	logoUrl?: string;
	logoLightUrl?: string;
	appName?: string | null;
	onClick?: () => void;
}) {
	const label = appName?.trim() || "Tapehost";

	return (
		<a
			href="#top"
			className="th-nav-brand"
			aria-label={`${label} home`}
			onClick={onClick}
		>
			<AuthHeaderBrand
				logoUrl={logoUrl}
				logoLightUrl={logoLightUrl}
				appName={appName}
			/>
		</a>
	);
}

function MenuLinks({
	items,
	onPick,
}: {
	items: (typeof landingNav)[number]["items"];
	onPick: () => void;
}) {
	return (
		<>
			{items.map((item) => (
				<a
					key={item.title}
					className="th-menu-link"
					href={item.href}
					onClick={onPick}
				>
					<item.icon className="th-menu-icon" aria-hidden />
					<strong>{item.title}</strong>
					<span>{item.detail}</span>
				</a>
			))}
		</>
	);
}

function MobileMenu({
	open,
	mobileSection,
	onClose,
	onToggleSection,
	logoUrl,
	logoLightUrl,
	appName,
}: {
	open: boolean;
	mobileSection: string | null;
	onClose: () => void;
	onToggleSection: (id: string) => void;
	logoUrl?: string;
	logoLightUrl?: string;
	appName?: string | null;
}) {
	if (!open || typeof document === "undefined") {
		return null;
	}

	return createPortal(
		<div className="th-mobile is-open" role="dialog" aria-modal="true" aria-label="Menu">
			<div className="th-mobile-backdrop" aria-hidden />
			<div className="th-mobile-panel">
				<div className="th-wrap th-nav-bar th-mobile-head">
					<MarketingNavBrand
						logoUrl={logoUrl}
						logoLightUrl={logoLightUrl}
						appName={appName}
						onClick={onClose}
					/>
					<button
						type="button"
						className="th-burger th-mobile-close"
						aria-label="Close menu"
						onClick={onClose}
					>
						<IconCloseLine />
					</button>
				</div>

				<nav className="th-wrap th-mobile-nav" aria-label="Primary">
					{landingNav.map((group) => {
						const sectionOpen = mobileSection === group.id;
						return (
							<div className="th-mobile-acc" key={group.id}>
								<button
									type="button"
									className={
										sectionOpen
											? "th-mobile-acc-trigger is-open"
											: "th-mobile-acc-trigger"
									}
									aria-expanded={sectionOpen}
									onClick={() => onToggleSection(group.id)}
								>
									<span>{group.label}</span>
									<ChevronDown aria-hidden />
								</button>
								<div
									className={
										sectionOpen ? "th-mobile-acc-panel is-open" : "th-mobile-acc-panel"
									}
								>
									<div className="th-mobile-acc-links">
										{group.items.map((item) => (
											<a key={item.title} href={item.href} onClick={onClose}>
												{item.title}
											</a>
										))}
									</div>
								</div>
							</div>
						);
					})}
				</nav>

				<div className="th-wrap th-mobile-ctas">
					<Link className="th-btn th-btn-ghost" href="/login" onClick={onClose}>
						Log in
					</Link>
					<Link className="th-btn th-btn-primary" href="/register" onClick={onClose}>
						Get started
					</Link>
				</div>

				<div className="th-wrap th-mobile-bar">
					<ul className="th-mobile-socials">
						{landingSocials.map(({ label, href, Icon }) => (
							<li key={label}>
								<a
									href={href}
									target="_blank"
									rel="noreferrer noopener"
									aria-label={label}
								>
									<Icon />
								</a>
							</li>
						))}
					</ul>
				</div>
			</div>
		</div>,
		document.body,
	);
}

export function LandingNav() {
	const { config: whitelabeling } = useWhitelabelingPublic();
	const logoUrl =
		whitelabeling?.loginLogoUrl || whitelabeling?.logoUrl || undefined;
	const logoLightUrl =
		whitelabeling?.loginLogoLightUrl ||
		whitelabeling?.logoLightUrl ||
		undefined;
	const appName = whitelabeling?.appName;

	const [active, setActive] = useState<string | null>(null);
	const [mobileOpen, setMobileOpen] = useState(false);
	const [mobileSection, setMobileSection] = useState<string | null>(null);
	const headerRef = useRef<HTMLElement>(null);
	const openGroup = landingNav.find((group) => group.id === active);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setActive(null);
				setMobileOpen(false);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	useEffect(() => {
		if (!active) {
			return;
		}
		const onPointer = (event: PointerEvent) => {
			if (!headerRef.current?.contains(event.target as Node)) {
				setActive(null);
			}
		};
		document.addEventListener("pointerdown", onPointer);
		return () => document.removeEventListener("pointerdown", onPointer);
	}, [active]);

	useEffect(() => {
		if (!mobileOpen) {
			return;
		}
		setMobileSection("products");
		const previous = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = previous;
		};
	}, [mobileOpen]);

	const closeAll = () => {
		setActive(null);
		setMobileOpen(false);
	};

	const toggleMobileSection = (id: string) => {
		setMobileSection((current) => (current === id ? null : id));
	};

	return (
		<header className="th-nav" ref={headerRef}>
			<div className="th-wrap th-nav-bar">
				<MarketingNavBrand
					logoUrl={logoUrl}
					logoLightUrl={logoLightUrl}
					appName={appName}
				/>

				<nav className="th-desktop-nav" aria-label="Primary">
					{landingNav.map((group) => (
						<button
							key={group.id}
							type="button"
							className="th-nav-btn"
							aria-expanded={active === group.id}
							aria-controls={`menu-${group.id}`}
							onClick={() => setActive((current) => (current === group.id ? null : group.id))}
						>
							{group.label}
							<ChevronDown aria-hidden />
						</button>
					))}
				</nav>

				<div className="th-nav-actions">
					<Link className="th-login" href="/login">
						Log in
					</Link>
					<Link className="th-btn th-btn-primary" href="/register">
						Get started
					</Link>
				</div>

				<button
					type="button"
					className="th-burger"
					aria-expanded={mobileOpen}
					aria-label="Open menu"
					onClick={() => setMobileOpen(true)}
				>
					<IconMenu3Line />
				</button>
			</div>

			{landingNav.map((group) => (
				<div
					key={group.id}
					id={`menu-${group.id}`}
					className={openGroup?.id === group.id ? "th-panel is-open" : "th-panel"}
					hidden={openGroup?.id !== group.id}
				>
					<div className="th-wrap th-panel-grid">
						<div className="th-panel-feature">
							<p className="th-panel-kicker">{group.kicker}</p>
							<h2>{group.label}</h2>
							<p>{group.blurb}</p>
						</div>
						<div className="th-panel-links">
							<MenuLinks items={group.items} onPick={closeAll} />
						</div>
					</div>
				</div>
			))}

			<MobileMenu
				open={mobileOpen}
				mobileSection={mobileSection}
				onClose={closeAll}
				onToggleSection={toggleMobileSection}
				logoUrl={logoUrl}
				logoLightUrl={logoLightUrl}
				appName={appName}
			/>
		</header>
	);
}