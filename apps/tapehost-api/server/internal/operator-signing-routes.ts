import type express from "express";
import { OperatorWalletSigningService } from "@tapehost/server/lib/operator-wallet/signing-service";
import {
	OperatorWalletSigningError,
	OperatorWalletSigningUnauthorizedError,
} from "@tapehost/server/lib/operator-wallet/signing-errors";
import {
	OperatorWalletCorruptedError,
	OperatorWalletUnsupportedChainError,
} from "@tapehost/server/lib/operator-wallet/errors";
import { resolveOperatorSigningBearerToken } from "@tapehost/server/lib/operator-wallet/signing-service";
import { z } from "zod";

const legacyTransactionSchema = z.object({
	type: z.literal("legacy"),
	chainId: z.number().int().positive(),
	nonce: z.number().int().nonnegative(),
	to: z.string().min(1),
	data: z.string().min(1),
	value: z.string().min(1),
	gas: z.string().min(1),
	gasPrice: z.string().min(1),
});

const eip1559TransactionSchema = z.object({
	type: z.literal("eip1559"),
	chainId: z.number().int().positive(),
	nonce: z.number().int().nonnegative(),
	to: z.string().min(1),
	data: z.string().min(1),
	value: z.string().min(1),
	gas: z.string().min(1),
	maxFeePerGas: z.string().min(1),
	maxPriorityFeePerGas: z.string().min(1),
});

const bindIntentSchema = z.object({
	tapeName: z.string().min(1),
	container: z.string().min(1),
	tokenId: z.string().min(1),
	cpuIndex: z.number().int().nonnegative(),
	months: z.number().int().min(1).max(120),
	domainBinding: z.string().min(1),
	expectedValueWei: z.string().min(1),
	processor: z.string().min(1),
	operatorAddress: z.string().min(1),
});

const signingBodySchema = z.object({
	queueId: z.string().min(1),
	deploymentId: z.string().min(1),
	applicationId: z.string().min(1),
	operatorWalletId: z.string().min(1),
	chainId: z.number().int().positive(),
	operationType: z.string().min(1),
	transaction: z.discriminatedUnion("type", [
		eip1559TransactionSchema,
		legacyTransactionSchema,
	]),
	bindIntent: bindIntentSchema.optional(),
});

const signingService = new OperatorWalletSigningService();

const authorizeOperatorSigning = (
	req: express.Request,
	res: express.Response,
	next: express.NextFunction,
) => {
	const token = resolveOperatorSigningBearerToken();
	if (!token) {
		res.status(503).json({ error: "operator signing token is not configured" });
		return;
	}
	const header = req.headers.authorization ?? "";
	if (header !== `Bearer ${token}`) {
		res.status(401).json({ error: "unauthorized" });
		return;
	}
	next();
};

function mapSigningHttpError(err: unknown, res: express.Response): void {
	if (err instanceof OperatorWalletUnsupportedChainError) {
		res.status(400).json({ error: err.message });
		return;
	}
	if (err instanceof OperatorWalletSigningUnauthorizedError) {
		res.status(403).json({ error: err.message });
		return;
	}
	if (err instanceof OperatorWalletCorruptedError) {
		res.status(412).json({ error: err.message });
		return;
	}
	if (err instanceof OperatorWalletSigningError) {
		res.status(400).json({ error: err.message });
		return;
	}
	const message = err instanceof Error ? err.message : "signing failed";
	if (process.env.NODE_ENV !== "production") {
		console.error("[operator-signing] failed:", err);
	}
	if (/relation ["']operator_signing_receipt["'] does not exist/i.test(message)) {
		res.status(503).json({
			error:
				"operator_signing_receipt table missing; run pnpm db:apply-operator-signing-receipt",
		});
		return;
	}
	if (/private.?key|0x[0-9a-fA-F]{64}/i.test(message)) {
		res.status(500).json({ error: "signing failed" });
		return;
	}
	if (process.env.NODE_ENV !== "production") {
		res.status(500).json({ error: message.slice(0, 500) });
		return;
	}
	res.status(500).json({ error: "signing failed" });
}

export const registerOperatorSigningRoutes = (app: express.Express) => {
	app.post(
		"/internal/operator-signing/sign",
		authorizeOperatorSigning,
		async (req, res) => {
			const parsed = signingBodySchema.safeParse(req.body);
			if (!parsed.success) {
				res.status(400).json({ error: "invalid signing request" });
				return;
			}
			try {
				const result = await signingService.signAuthorizedPublishingTransaction(
					parsed.data,
				);
				res.json({
					signedTransaction: result.signedTransaction,
					signerAddress: result.signerAddress,
				});
			} catch (err) {
				mapSigningHttpError(err, res);
			}
		},
	);
};