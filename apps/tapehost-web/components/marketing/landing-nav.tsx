import { ChevronDown, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

export const landingNav = [
	{
		id: "products",
		label: "Products",
		kicker: "Product",
		blurb: "Publish a static site to DeWEB and run the release from Tapehost.",
		items: [
			{ title: "DeWEB sites", detail: "Publish a static site on TapeOut." },
			{ title: "Build workers", detail: "Build the project outside the API." },
			{ title: "Deployments", detail: "Follow a release from queue to live." },
			{ title: "Domains", detail: "Attach a name to a published site." },
			{ title: "Previews", detail: "Open a URL for a branch before it ships." },
			{ title: "Tape viewer", detail: "Open the site from the chain." },
		],
	},
	{
		id: "solutions",
		label: "Solutions",
		kicker: "Solutions",
		blurb: "For teams that need a public site on DeWEB.",
		items: [
			{ title: "Frontend teams", detail: "Ship a static frontend from a repository." },
			{ title: "Protocol apps", detail: "Host the public site for an on-chain product." },
			{ title: "Studios", detail: "Publish client sites without running a chain node." },
			{ title: "Publishers", detail: "Put docs and marketing on DeWEB." },
			{ title: "Operators", detail: "Share projects, domains, and deployments." },
		],
	},
	{
		id: "pricing",
		label: "Pricing",
		kicker: "Pricing",
		blurb: "Plans for a first site, a team, or many projects.",
		items: [
			{ title: "Overview", detail: "How Tapehost is priced." },
			{ title: "Starter", detail: "One project and DeWEB publish." },
			{ title: "Pro", detail: "Previews, domains, and more builds." },
			{ title: "Scale", detail: "More projects and workers." },
			{ title: "Compare", detail: "What is included in each plan." },
		],
	},
	{
		id: "developers",
		label: "Developers",
		kicker: "Developers",
		blurb: "Documentation for the dashboard, the API, and the worker.",
		items: [
			{ title: "Documentation", detail: "Connect a repo and publish a site." },
			{ title: "API", detail: "Projects, deployments, and domains." },
			{
				title: "CLI",
				detail: "Start a deploy from the terminal.",
				href: "/cli",
			},
			{ title: "SDKs", detail: "Call Tapehost from your own tools." },
			{ title: "Changelog", detail: "What changed in the product." },
			{ title: "Status", detail: "API, workers, and publish availability." },
		],
	},
	{
		id: "resources",
		label: "Resources",
		kicker: "Resources",
		blurb: "Guides and examples for publishing on DeWEB.",
		items: [
			{ title: "Guides", detail: "Step-by-step publish walkthroughs." },
			{ title: "Blog", detail: "Product notes." },
			{ title: "Examples", detail: "Reference static sites." },
			{ title: "Brand", detail: "Logo and name usage." },
			{ title: "Community", detail: "Where to ask questions." },
		],
	},
	{
		id: "support",
		label: "Support",
		kicker: "Support",
		blurb: "Help with builds, deploys, and account access.",
		items: [
			{ title: "Help center", detail: "Answers for common deploy issues." },
			{ title: "Contact", detail: "Reach the Tapehost team." },
			{ title: "Trust", detail: "How builds and credentials are handled." },
			{ title: "System status", detail: "Current availability." },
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
			{items.map((item) =>
				"href" in item && item.href ? (
					<Link
						key={item.title}
						className="th-menu-link"
						href={item.href}
						onClick={onPick}
					>
						<strong>{item.title}</strong>
						<span>{item.detail}</span>
					</Link>
				) : (
					<button
						key={item.title}
						type="button"
						className="th-menu-link"
						onClick={onPick}
					>
						<strong>{item.title}</strong>
						<span>{item.detail}</span>
					</button>
				),
			)}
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
