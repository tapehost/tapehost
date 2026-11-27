const trpcUrl = (paths: string[]) => {
	const path = paths.join(",");
	const input =
		paths.length === 1
			? `?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: { json: null } }))}`
			: `?batch=1&input=${encodeURIComponent(
					JSON.stringify(
						Object.fromEntries(paths.map((_, i) => [String(i), { json: null }])),
					),
				)}`;
	return `/api/trpc/${path}${input}`;
};

export const queryStub = async <T>(procedure: string): Promise<T> => {
	const res = await fetch(trpcUrl([procedure]), { credentials: "include" });
	if (!res.ok) {
		throw new Error(`${procedure} stub failed: ${res.status}`);
	}
	const body = await res.json();
	if (Array.isArray(body)) {
		return body[0]?.result?.data as T;
	}
	return body.result?.data as T;
};

export const queryStubBatch = async (
	procedures: string[],
): Promise<unknown[]> => {
	const res = await fetch(trpcUrl(procedures), { credentials: "include" });
	if (!res.ok) {
		throw new Error(`batch stub failed: ${res.status}`);
	}
	const body = (await res.json()) as { result: { data: unknown } }[];
	return body.map((row) => row.result?.data);
};