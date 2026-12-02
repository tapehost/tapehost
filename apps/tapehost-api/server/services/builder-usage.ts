import { db } from "@tapehost/server/db";
import { organization } from "@tapehost/server/db/schema";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { getCurrentPlan } from "@/server/utils/billing";

const USAGE_KEY = "builderGenerations";

export const BUILDER_GENERATION_LIMITS = {
	hobby: 25,
	startup: 500,
	legacy: Number.POSITIVE_INFINITY,
} as const;

type BuilderUsageMeta = {
	builderGenerations?: { count: number; periodStart: string };
};

const parseMetadata = (metadata: string | null): BuilderUsageMeta => {
	try {
		const parsed = JSON.parse(metadata || "{}");
		return typeof parsed === "object" && parsed !== null ? parsed : {};
	} catch {
		return {};
	}
};

const monthStartIso = () => {
	const d = new Date();
	return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
};

export const getBuilderQuota = async (organizationId: string) => {
	const plan = await getCurrentPlan(organizationId);
	const limit =
		BUILDER_GENERATION_LIMITS[plan ?? "legacy"] ??
		BUILDER_GENERATION_LIMITS.legacy;

	const org = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
	});
	const meta = parseMetadata(org?.metadata ?? null);
	const periodStart = meta.builderGenerations?.periodStart ?? monthStartIso();
	let count = meta.builderGenerations?.count ?? 0;

	const currentPeriod = monthStartIso();
	if (periodStart < currentPeriod) {
		count = 0;
	}

	const remaining =
		limit === Number.POSITIVE_INFINITY
			? Number.POSITIVE_INFINITY
			: Math.max(0, limit - count);

	return { plan: plan ?? "legacy", limit, used: count, remaining, periodStart };
};

export const consumeBuilderGeneration = async (organizationId: string) => {
	const quota = await getBuilderQuota(organizationId);
	if (
		quota.remaining !== Number.POSITIVE_INFINITY &&
		quota.remaining <= 0
	) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: `Studio generation limit reached (${quota.limit}/month). Upgrade or wait for the next period.`,
		});
	}

	const org = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
	});
	if (!org) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Organization not found" });
	}

	const meta = parseMetadata(org.metadata);
	const periodStart = monthStartIso();
	const prevCount =
		meta.builderGenerations?.periodStart === periodStart
			? (meta.builderGenerations?.count ?? 0)
			: 0;

	meta.builderGenerations = { count: prevCount + 1, periodStart };

	await db
		.update(organization)
		.set({ metadata: JSON.stringify(meta) })
		.where(eq(organization.id, organizationId));

	return { ...quota, used: prevCount + 1, remaining: quota.remaining - 1 };
};