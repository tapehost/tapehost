import type { IncomingMessage } from "node:http";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../db";
import { member, organization } from "../db/schema";

export const TAPEHOST_CLI_API_KEY_PREFIX = "thcli";
export const TAPEHOST_ORG_SLUG_HEADER = "x-tapehost-org-slug";
export const TAPEHOST_ORG_ID_HEADER = "x-tapehost-organization-id";

type ApiKeyRecord = {
	prefix?: string | null;
	start?: string | null;
	name?: string | null;
	metadata?: string | null;
};

function parseMetadata(metadata: string | null | undefined) {
	try {
		return JSON.parse(metadata || "{}") as {
			organizationId?: string;
			cliDevice?: boolean;
		};
	} catch {
		return {};
	}
}

export function isCliDeviceApiKey(record: ApiKeyRecord): boolean {
	const meta = parseMetadata(record.metadata);
	if (meta.cliDevice === true) {
		return true;
	}
	if (record.prefix === TAPEHOST_CLI_API_KEY_PREFIX) {
		return true;
	}
	if (record.start?.startsWith(TAPEHOST_CLI_API_KEY_PREFIX)) {
		return true;
	}
	return (record.name?.trim() ?? "").startsWith("CLI ");
}

function headerValue(
	request: IncomingMessage,
	name: string,
): string | undefined {
	const raw = request.headers[name];
	if (typeof raw === "string" && raw.trim()) {
		return raw.trim();
	}
	if (Array.isArray(raw) && raw[0]?.trim()) {
		return raw[0].trim();
	}
	return undefined;
}

export function parseApiKeyMetadataOrganizationId(
	metadata: string | null | undefined,
): string {
	return parseMetadata(metadata).organizationId?.trim() ?? "";
}

async function findOrganizationIdBySlugOrId(
	slugOrId: string,
): Promise<string | null> {
	const bySlug = await db.query.organization.findFirst({
		where: eq(organization.slug, slugOrId),
		columns: { id: true },
	});
	if (bySlug) {
		return bySlug.id;
	}
	const byId = await db.query.organization.findFirst({
		where: eq(organization.id, slugOrId),
		columns: { id: true },
	});
	return byId?.id ?? null;
}

/** Starred/default org (member.isDefault), else newest membership. */
export async function resolveDefaultOrganizationIdForUser(
	userId: string,
): Promise<string | null> {
	const row = await db.query.member.findFirst({
		where: eq(member.userId, userId),
		orderBy: [desc(member.isDefault), desc(member.createdAt)],
		columns: { organizationId: true },
	});
	return row?.organizationId ?? null;
}

/**
 * CLI device keys: override org via header, else starred default org.
 * Dashboard API keys: metadata.organizationId only (ignore headers).
 */
export async function resolveOrganizationIdForApiKey(
	request: IncomingMessage,
	userId: string,
	apiKeyRecord: ApiKeyRecord,
): Promise<string | null> {
	const metadataOrgId = parseApiKeyMetadataOrganizationId(apiKeyRecord.metadata);
	const slugHeader = headerValue(request, TAPEHOST_ORG_SLUG_HEADER);
	const idHeader = headerValue(request, TAPEHOST_ORG_ID_HEADER);
	const isCli = isCliDeviceApiKey(apiKeyRecord);

	if (isCli) {
		if (slugHeader || idHeader) {
			let targetOrgId: string | null = idHeader ?? null;
			if (!targetOrgId && slugHeader) {
				targetOrgId = await findOrganizationIdBySlugOrId(slugHeader);
			}
			if (!targetOrgId) {
				return null;
			}
			const membership = await db.query.member.findFirst({
				where: and(
					eq(member.userId, userId),
					eq(member.organizationId, targetOrgId),
				),
				columns: { id: true },
			});
			return membership ? targetOrgId : null;
		}
		const defaultOrg = await resolveDefaultOrganizationIdForUser(userId);
		if (defaultOrg) {
			return defaultOrg;
		}
		return metadataOrgId || null;
	}

	if (!metadataOrgId) {
		return null;
	}
	if (slugHeader || idHeader) {
		const resolved = slugHeader
			? await findOrganizationIdBySlugOrId(slugHeader)
			: idHeader;
		if (resolved && resolved !== metadataOrgId) {
			return null;
		}
	}
	return metadataOrgId;
}