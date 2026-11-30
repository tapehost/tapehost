import fs from "node:fs/promises";
import path from "node:path";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import { deploymentLog, deployments } from "@tapehost/server/db/schema";
import { IS_SERVERLESS } from "../runtime/serverless";

/** Serverless always stores build output in deployment_log (dashboard + CLI poll). */
export const useDbDeploymentLogs = () => IS_SERVERLESS;

export const usesDbDeploymentLogPath = (logPath: string | null | undefined) =>
	Boolean(logPath?.startsWith("db://")) || useDbDeploymentLogs();

/** Append one build log line (DB in serverless, file otherwise). */
export const appendDeploymentLogLine = async (
	deploymentId: string,
	logPath: string | null | undefined,
	msg: string,
) => {
	if (usesDbDeploymentLogPath(logPath)) {
		await appendDeploymentLogChunks(deploymentId, [msg]);
		return;
	}
	if (!logPath?.trim()) {
		return;
	}
	await fs.mkdir(path.dirname(logPath), { recursive: true });
	await fs.appendFile(logPath, `${msg}\n`, "utf8");
};

export const appendDeploymentLogChunks = async (
	deploymentId: string,
	chunks: string[],
) => {
	const lines = chunks
		.flatMap((c) => c.split(/\r?\n/))
		.map((c) => c.trimEnd())
		.filter((c) => c.length > 0);
	if (lines.length === 0) return;

	if (!useDbDeploymentLogs()) {
		const row = await db.query.deployments.findFirst({
			where: eq(deployments.deploymentId, deploymentId),
			columns: { logPath: true },
		});
		if (!row?.logPath || row.logPath.startsWith("db://")) return;
		const fs = await import("node:fs/promises");
		await fs.appendFile(row.logPath, `${lines.join("\n")}\n`, "utf8");
		return;
	}

	await db.transaction(async (tx) => {
		await tx.execute(
			sql`SELECT pg_advisory_xact_lock(hashtext(${deploymentId}))`,
		);
		const [{ maxSeq }] = await tx
			.select({
				maxSeq: sql<number>`coalesce(max(${deploymentLog.seq}), 0)`,
			})
			.from(deploymentLog)
			.where(eq(deploymentLog.deploymentId, deploymentId));
		let seq = Number(maxSeq) || 0;
		const now = new Date().toISOString();
		await tx.insert(deploymentLog).values(
			lines.map((chunk) => {
				seq += 1;
				return {
					deploymentId,
					seq,
					chunk,
					createdAt: now,
				};
			}),
		);
	});
};

export const listDeploymentLogsAfter = async (
	deploymentId: string,
	afterSeq: number,
	limit = 500,
) => {
	const rows = await db
		.select({
			seq: deploymentLog.seq,
			chunk: deploymentLog.chunk,
			createdAt: deploymentLog.createdAt,
		})
		.from(deploymentLog)
		.where(
			and(
				eq(deploymentLog.deploymentId, deploymentId),
				gt(deploymentLog.seq, afterSeq),
			),
		)
		.orderBy(asc(deploymentLog.seq))
		.limit(limit);

	const [deployment] = await db
		.select({
			status: deployments.status,
			errorMessage: deployments.errorMessage,
		})
		.from(deployments)
		.where(eq(deployments.deploymentId, deploymentId))
		.limit(1);

	const lastSeq = rows.at(-1)?.seq ?? afterSeq;
	return {
		lines: rows,
		lastSeq,
		status: deployment?.status ?? "error",
		errorMessage: deployment?.errorMessage ?? "Deployment not found",
	};
};
