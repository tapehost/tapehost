import { formatDistanceToNow, parseISO } from "date-fns";

const NETWORK_PROFILE_LABELS: Record<string, string> = {
	"operator-testnet-1952": "X Layer testnet",
	"operator-mainnet-fork": "X Layer mainnet",
};

const DEPLOYMENT_STATUS_LABELS: Record<string, string> = {
	done: "Complete",
	error: "Failed",
	cancelled: "Cancelled",
	pending: "Pending",
	queued: "Queued",
	building: "Building",
	publishing: "Publishing",
};

/** Slug equals id, or long opaque id used as slug fallback. */
export function isOpaqueOrgSlug(slug: string, orgId: string): boolean {
	const s = slug.trim();
	if (!s) {
		return true;
	}
	if (s === orgId.trim()) {
		return true;
	}
	if (s.length >= 18 && /^[A-Za-z0-9_-]+$/.test(s) && !s.includes("-")) {
		return true;
	}
	return false;
}

export function orgSlugForDisplay(slug: string, orgId: string): string {
	if (isOpaqueOrgSlug(slug, orgId)) {
		return "—";
	}
	return slug;
}

export function networkProfileLabel(profile: string | null | undefined): string {
	if (!profile?.trim()) {
		return "—";
	}
	return NETWORK_PROFILE_LABELS[profile] ?? profile;
}

export function deploymentStatusLabel(status: string | null | undefined): string {
	if (!status?.trim()) {
		return "—";
	}
	const key = status.trim().toLowerCase();
	return DEPLOYMENT_STATUS_LABELS[key] ?? status;
}

export function shortDeploymentId(id: string): string {
	const t = id.trim();
	if (t.length <= 12) {
		return t;
	}
	return `${t.slice(0, 8)}…`;
}

export function userFullName(input: {
	firstName?: string | null;
	lastName?: string | null;
}): string | null {
	const name = [input.firstName, input.lastName]
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(" ");
	return name || null;
}

export function shortAddress(address: string | null | undefined): string | null {
	if (!address?.trim()) {
		return null;
	}
	const a = address.trim();
	if (a.length <= 14) {
		return a;
	}
	return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

export function formatDeploymentWhen(
	createdAt: string | null | undefined,
	now = new Date(),
): string {
	if (!createdAt?.trim()) {
		return "—";
	}
	try {
		return formatDistanceToNow(parseISO(createdAt.trim()), {
			addSuffix: true,
		});
	} catch {
		return createdAt.slice(0, 19);
	}
}