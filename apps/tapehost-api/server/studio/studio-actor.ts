import { AsyncLocalStorage } from "node:async_hooks";
import type { Request } from "express";

export const STUDIO_PROJECT_HEADER = "x-tapehost-studio-project";

export type StudioActor = {
	userId: string;
	organizationId: string;
	projectId: string;
};

export const studioActorStorage = new AsyncLocalStorage<StudioActor>();

declare global {
	// eslint-disable-next-line @typescript-eslint/no-namespace
	namespace Express {
		interface Request {
			studioActor?: StudioActor;
		}
	}
}

export const getStudioActor = (): StudioActor => {
	const fromAls = studioActorStorage.getStore();
	if (fromAls) {
		return fromAls;
	}
	throw new Error("Studio session context missing");
};

export const runWithStudioActor = <T>(
	actor: StudioActor,
	fn: () => T | Promise<T>,
): Promise<T> => {
	return Promise.resolve(studioActorStorage.run(actor, fn));
};