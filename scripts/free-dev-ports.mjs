#!/usr/bin/env node
import { execSync } from "node:child_process";

const ports = [4000, Number(process.env.VITE_PORT ?? 5173)];

for (const port of ports) {
	try {
		const out = execSync(`lsof -ti :${port}`, { encoding: "utf8" }).trim();
		if (!out) continue;
		for (const pid of out.split("\n").filter(Boolean)) {
			console.log(`free-dev-ports: stopping pid ${pid} on :${port}`);
			process.kill(Number(pid), "SIGTERM");
		}
	} catch {
		// nothing listening
	}
}