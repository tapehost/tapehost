import {
	BookOpen,
	Braces,
	ChevronDown,
	Cpu,
	Eye,
	GitBranch,
	Globe,
	Link2,
	Menu,
	Rocket,
	Terminal,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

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

export function LandingNav() {
	const [active, setActive] = useState<string | null>(null);
	const [mobileOpen, setMobileOpen] = useState(false);
	const [mobileSection, setMobileSection] = useState<string | null>("products");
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

	return (
		<header className="th-nav" ref={headerRef}>
			<div className="th-wrap th-nav-bar">
				<a href="#top" className="th-brand" aria-label="Tapehost home">
					<img src="/logo.svg" alt="" />
					tapehost
				</a>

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
					aria-label={mobileOpen ? "Close menu" : "Open menu"}
					onClick={() => setMobileOpen((open) => !open)}
				>
					{mobileOpen ? <X /> : <Menu />}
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

			<div className={mobileOpen ? "th-mobile is-open" : "th-mobile"} hidden={!mobileOpen}>
				<div className="th-wrap">
					{landingNav.map((group) => {
						const sectionOpen = mobileSection === group.id;
						return (
							<div key={group.id}>
								<button
									type="button"
									className="th-acc-btn"
									aria-expanded={sectionOpen}
									onClick={() =>
										setMobileSection((current) => (current === group.id ? null : group.id))
									}
								>
									{group.label}
									<ChevronDown aria-hidden />
								</button>
								<div className={sectionOpen ? "th-acc-panel is-open" : "th-acc-panel"}>
									<div>
										<MenuLinks items={group.items} onPick={closeAll} />
									</div>
								</div>
							</div>
						);
					})}
					<div className="th-mobile-actions">
						<Link className="th-btn th-btn-primary" href="/register">
							Get started
						</Link>
						<Link className="th-btn th-btn-ghost" href="/login">
							Log in
						</Link>
					</div>
				</div>
			</div>
		</header>
	);
}
