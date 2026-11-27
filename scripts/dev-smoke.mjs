#!/usr/bin/env node
/**
 * Quick local health check after `pnpm stack:dev`.
 * Usage: node scripts/dev-smoke.mjs
 */
const checks = [
	{ name: "Postgres (55422)", url: null, tcp: 55422 },
	{ name: "tapehost-api", url: "http://127.0.0.1:4000/api/auth/get-session" },
	{ name: "tapehost-web", url: "http://127.0.0.1:5173/login" },
	{
		name: "tRPC",
		url: "http://127.0.0.1:4000/api/trpc/settings.isWalletAuthEnabled?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D",
	},
];

const tcpOpen = (port) =>
	new Promise((resolve) => {
		import("node:net").then(({ createConnection }) => {
			const socket = createConnection({ host: "127.0.0.1", port }, () => {
				socket.destroy();
				resolve(true);
			});
			socket.on("error", () => resolve(false));
			socket.setTimeout(2000, () => {
				socket.destroy();
				resolve(false);
			});
		});
	});

let failed = false;
for (const check of checks) {
	if (check.tcp) {
		const ok = await tcpOpen(check.tcp);
		console.log(ok ? `ok  ${check.name}` : `FAIL ${check.name} — run pnpm db:start`);
		if (!ok) failed = true;
		continue;
	}
	try {
		const res = await fetch(check.url);
		console.log(
			res.ok ? `ok  ${check.name} (${res.status})` : `FAIL ${check.name} (${res.status})`,
		);
		if (!res.ok) failed = true;
	} catch (error) {
		console.log(`FAIL ${check.name} — ${error instanceof Error ? error.message : error}`);
		failed = true;
	}
}

process.exit(failed ? 1 : 0);