import type { AuditAction, AuditResourceType } from "@tapehost/server/db/schema";
import { createAuditLog } from "@tapehost/server/services/proprietary/audit-log";
import { auditUserEmailLabel } from "@/server/lib/wallet-auth/user-contact";

interface AuditCtx {
	user: {
		id: string;
		email: string;
		role: string;
		primaryWalletAddress?: string | null;
	};
	session: { activeOrganizationId: string };
}

interface AuditEvent {
	action: AuditAction;
	resourceType: AuditResourceType;
	resourceId?: string;
	resourceName?: string;
	metadata?: Record<string, unknown>;
}

/**
 * Creates an audit log entry from a tRPC context.
 * Extracts userId, userEmail, userRole and organizationId automatically.
 *
 * Usage:
 *   await audit(ctx, { action: "create", resourceType: "project", resourceName: "my-app" });
 */
export const audit = (ctx: AuditCtx, event: AuditEvent) =>
	createAuditLog({
		organizationId: ctx.session.activeOrganizationId,
		userId: ctx.user.id,
		userEmail: auditUserEmailLabel({
			email: ctx.user.email,
			primaryWalletAddress: ctx.user.primaryWalletAddress,
		}),
		userRole: ctx.user.role,
		...event,
	});
