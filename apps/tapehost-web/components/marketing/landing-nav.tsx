import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AuthHeaderBrand } from "@/components/shared/logo";
import {
	tapehostBrowserHomeUrl,
	tapehostDocsUrl,
	tapehostSocialLinks,
} from "@/lib/tapehost-public-links";
import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";

export const landingNavLinks = [
	{ label: "Docs", href: tapehostDocsUrl },
	{ label: "Tape viewer", href: tapehostBrowserHomeUrl },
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
		href: tapehostSocialLinks.github,
		Icon: IconGithub,
	},
	{
		label: "Telegram",
		href: tapehostSocialLinks.telegram,
		Icon: IconTelegram,
	},
	{
		label: "X",
		href: tapehostSocialLinks.twitter,
		Icon: IconX,
	},
] as const;

export function LandingSocialLinks({ className }: { className?: string }) {
	return (
		<ul
			className={className ? `th-socials ${className}` : "th-socials"}
			aria-label="Social"
		>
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
	);
}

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

function MobileMenu({
	open,
	onClose,
	logoUrl,
	logoLightUrl,
	appName,
}: {
	open: boolean;
	onClose: () => void;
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
					{landingNavLinks.map((item) => (
						<a
							key={item.label}
							className="th-mobile-nav-link"
							href={item.href}
							onClick={onClose}
						>
							{item.label}
						</a>
					))}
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
					<LandingSocialLinks />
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

	const [mobileOpen, setMobileOpen] = useState(false);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setMobileOpen(false);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	useEffect(() => {
		if (!mobileOpen) {
			return;
		}
		const previous = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = previous;
		};
	}, [mobileOpen]);

	const closeMobile = () => {
		setMobileOpen(false);
	};

	return (
		<header className="th-nav">
			<div className="th-wrap th-nav-bar">
				<MarketingNavBrand
					logoUrl={logoUrl}
					logoLightUrl={logoLightUrl}
					appName={appName}
				/>

				<nav className="th-desktop-nav" aria-label="Primary">
					{landingNavLinks.map((item) => (
						<a key={item.label} className="th-nav-link" href={item.href}>
							{item.label}
						</a>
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

			<MobileMenu
				open={mobileOpen}
				onClose={closeMobile}
				logoUrl={logoUrl}
				logoLightUrl={logoLightUrl}
				appName={appName}
			/>
		</header>
	);
}