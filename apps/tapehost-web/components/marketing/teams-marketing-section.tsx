import { type CSSProperties, type RefObject } from "react";

const orgs = [
	{ name: "tapehost-labs", active: true },
	{ name: "acme-deweb", active: false },
	{ name: "side-projects", active: false },
] as const;

const members = [
	{ initials: "AO", name: "alex", role: "owner", tone: "owner" as const },
	{ initials: "PK", name: "priya", role: "member", tone: "member" as const },
	{ initials: "JM", name: "jamie", role: "member", tone: "member" as const },
] as const;

const teamPoints = [
	"One workspace for every project and deployment.",
	"Invite teammates to collaborate.",
	"Owner and member roles gate who can ship and manage access.",
] as const;

function TeamsConsole() {
	return (
		<div className="th-teams-console" aria-hidden>
			<div className="th-teams-console-bar">
				<span className="th-teams-console-dots" aria-hidden>
					<i />
					<i />
					<i />
				</span>
				<span className="th-teams-console-title">Organization</span>
			</div>

			<div className="th-teams-org-strip">
				{orgs.map((org) => (
					<span
						key={org.name}
						className={org.active ? "th-teams-org-chip is-active" : "th-teams-org-chip"}
					>
						{org.name}
					</span>
				))}
			</div>

			<div className="th-teams-console-body">
				<div className="th-teams-console-head">
					<strong>tapehost-labs</strong>
					<span>3 members · 1 invite</span>
				</div>

				<ul className="th-teams-roster">
					{members.map((member, index) => (
						<li
							key={member.initials}
							className="th-teams-member"
							style={{ "--th-teams-i": index } as CSSProperties}
						>
							<span className="th-teams-avatar">{member.initicals}</span>
							<div className="th-teams-member-meta">
								<span className="th-teams-member-name">{member.name}</span>
								<span className="th-teams-member-email">
									{member.name}@company.io
								</span>
							</div>
							<span className={`th-teams-role th-teams-role-${member.tone}`}>
								{member.role}
							</span>
						</li>
					))}
				</ul>

				<div className="th-teams-invite">
					<div className="th-teams-invite-icon">✉</div>
					<div className="th-teams-invite-copy">
						<strong>sam@studio.dev</strong>
						<span>Pending invite · member</span>
					</div>
					<span className="th-teams-invite-pulse" />
				</div>
			</div>
		</div>
	);
}

type Props = {
	sectionRef: RefObject<HTMLElement | null>;
};

export function TeamsMarketingSection({ sectionRef }: Props) {
	return (
		<section className="th-section th-teams" id="teams" ref={sectionRef}>
			<div className="th-teams-ambient" aria-hidden />
			<div className="th-wrap th-teams-grid">
				<div className="th-teams-copy">
					<p className="th-kicker">Teams</p>
					<h2>Ship together, stay in control</h2>
					<p className="th-lede">
						Organizations keep your repos, deploys, and access in one place—built
						for agencies and product teams.
					</p>
					<ul className="th-teams-points">
						{teamPoints.map((point) => (
							<li key={point}>{point}</li>
						))}
					</ul>
				</div>
				<TeamsConsole />
			</div>
		</section>
	);
}