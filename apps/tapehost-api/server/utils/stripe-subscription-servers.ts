import type { Server } from "@tapehost/server";
import { db } from "@tapehost/server/db";
import { asc, eq } from "drizzle-orm";
import { organization, server } from "@tapehost/server/db/schema";

const activateServer = async (serverId: string) => {
	await db
		.update(server)
		.set({ serverStatus: "active" })
		.where(eq(server.serverId, serverId));
};

const deactivateServer = async (serverId: string) => {
	await db
		.update(server)
		.set({ serverStatus: "inactive" })
		.where(eq(server.serverId, serverId));
};

export const findServersByUserIdSorted = async (userId: string) => {
	const organizations = await db.query.organization.findMany({
		where: eq(organization.ownerId, userId),
	});

	const servers: Server[] = [];
	for (const org of organizations) {
		const serversByOrg = await db.query.server.findMany({
			where: eq(server.organizationId, org.id),
			orderBy: asc(server.createdAt),
		});
		servers.push(...serversByOrg);
	}

	return servers;
};

export const updateServersBasedOnQuantity = async (
	userId: string,
	newServersQuantity: number,
) => {
	const servers = await findServersByUserIdSorted(userId);

	if (servers.length > newServersQuantity) {
		for (const [index, row] of servers.entries()) {
			if (index < newServersQuantity) {
				await activateServer(row.serverId);
			} else {
				await deactivateServer(row.serverId);
			}
		}
	} else {
		for (const row of servers) {
			await activateServer(row.serverId);
		}
	}
};