const AUTH_BASE = "/api/auth";

export type WalletChallengeResponse = {
	challengeId: string;
	message: string;
	chainId: number;
	expiresAt: string;
};

export type WalletVerifyResponse = {
	success: true;
	token: string;
	userId: string;
	walletAddress: string;
	chainId: number;
};

export class WalletAuthApiError extends Error {
	readonly status: number;

	constructor(message: string, status: number) {
		super(message);
		this.name = "WalletAuthApiError";
		this.status = status;
	}
}

const parseApiError = async (res: Response): Promise<string> => {
	try {
		const body: unknown = await res.json();
		if (body && typeof body === "object") {
			const record = body as Record<string, unknown>;
			if (typeof record.message === "string") return record.message;
			const nested = record.error;
			if (nested && typeof nested === "object" && "message" in nested) {
				const msg = (nested as { message?: unknown }).message;
				if (typeof msg === "string") return msg;
			}
		}
	} catch {
		// ignore
	}
	return res.statusText || "Request failed";
};

export const requestWalletChallenge = async (
	walletAddress: string,
	chainId: number,
): Promise<WalletChallengeResponse> => {
	const res = await fetch(`${AUTH_BASE}/wallet/challenge`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify({ walletAddress, chainId }),
	});
	if (!res.ok) {
		throw new WalletAuthApiError(await parseApiError(res), res.status);
	}
	return res.json() as Promise<WalletChallengeResponse>;
};

export const requestWalletLinkChallenge = async (
	walletAddress: string,
	chainId: number,
): Promise<WalletChallengeResponse> => {
	const res = await fetch(`${AUTH_BASE}/wallet/link/challenge`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify({ walletAddress, chainId }),
	});
	if (!res.ok) {
		throw new WalletAuthApiError(await parseApiError(res), res.status);
	}
	return res.json() as Promise<WalletChallengeResponse>;
};

export const verifyWalletLink = async (input: {
	challengeId: string;
	message: string;
	signature: string;
}): Promise<{
	success: true;
	userId: string;
	walletAddress: string;
	chainId: number;
}> => {
	const res = await fetch(`${AUTH_BASE}/wallet/link/verify`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify(input),
	});
	if (!res.ok) {
		throw new WalletAuthApiError(await parseApiError(res), res.status);
	}
	return res.json() as Promise<{
		success: true;
		userId: string;
		walletAddress: string;
		chainId: number;
	}>;
};

export const verifyWalletAuth = async (input: {
	challengeId: string;
	message: string;
	signature: string;
}): Promise<WalletVerifyResponse> => {
	const res = await fetch(`${AUTH_BASE}/wallet/verify`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify(input),
	});
	if (!res.ok) {
		throw new WalletAuthApiError(await parseApiError(res), res.status);
	}
	return res.json() as Promise<WalletVerifyResponse>;
};

export const requestWalletDeleteChallenge = async (
	walletAddress: string,
	chainId: number,
): Promise<WalletChallengeResponse> => {
	const res = await fetch(`${AUTH_BASE}/wallet/delete/challenge`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify({ walletAddress, chainId }),
	});
	if (!res.ok) {
		throw new WalletAuthApiError(await parseApiError(res), res.status);
	}
	return res.json() as Promise<WalletChallengeResponse>;
};

export const verifyWalletAccountDeletion = async (input: {
	challengeId: string;
	message: string;
	signature: string;
}): Promise<{ success: true }> => {
	const res = await fetch(`${AUTH_BASE}/wallet/delete/verify`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify(input),
	});
	if (!res.ok) {
		throw new WalletAuthApiError(await parseApiError(res), res.status);
	}
	return res.json() as Promise<{ success: true }>;
};