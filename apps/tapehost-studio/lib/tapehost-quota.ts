const apiUrl = () =>
	process.env.TAPEHOST_API_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:4000";

export async function consumeTapehostGenerationQuota(): Promise<void> {
	const token = process.env.TAPEHOST_STUDIO_INTERNAL_TOKEN?.trim();
	if (!token) {
		return;
	}

	const organizationId = process.env.TAPEHOST_STUDIO_ORGANIZATION_ID?.trim();
	if (!organizationId) {
		return;
	}
	const res = await fetch(`${apiUrl()}/internal/studio/consume-generation`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(organizationId ? { organizationId } : {}),
	});

	if (!res.ok) {
		const body = (await res.json().catch(() => ({}))) as { error?: string };
		throw new Error(body.error ?? `Quota check failed (${res.status})`);
	}
}