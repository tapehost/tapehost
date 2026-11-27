import type { Server as HttpServer } from "node:http";
import { IS_CLOUD } from "@tapehost/server";
import { setupDockerContainerLogsWebSocketServer } from "../server/wss/docker-container-logs.js";
import { setupDockerContainerTerminalWebSocketServer } from "../server/wss/docker-container-terminal.js";
import { setupDockerStatsMonitoringSocketServer } from "../server/wss/docker-stats.js";
import { setupDrawerLogsWebSocketServer } from "../server/wss/drawer-logs.js";
import { setupDeploymentLogsWebSocketServer } from "../server/wss/listen-deployment.js";
import { setupSandboxExecWebSocketServer } from "../server/wss/sandbox-exec.js";
import { setupTerminalWebSocketServer } from "../server/wss/terminal.js";

export const attachWebSocketServers = (server: HttpServer) => {
	setupDrawerLogsWebSocketServer(server);
	setupDeploymentLogsWebSocketServer(server);
	setupDockerContainerLogsWebSocketServer(server);
	setupDockerContainerTerminalWebSocketServer(server);
	setupTerminalWebSocketServer(server);
	setupSandboxExecWebSocketServer(server);
	if (!IS_CLOUD) {
		setupDockerStatsMonitoringSocketServer(server);
	}
};