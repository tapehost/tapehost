import type { ChildProcess } from "node:child_process";

const childrenByDeployment = new Map<string, Set<ChildProcess>>();

export const trackDeploymentChild = (
	deploymentId: string,
	child: ChildProcess,
) => {
	let set = childrenByDeployment.get(deploymentId);
	if (!set) {
		set = new Set();
		childrenByDeployment.set(deploymentId, set);
	}
	set.add(child);
	const detach = () => {
		set?.delete(child);
		if (set?.size === 0) {
			childrenByDeployment.delete(deploymentId);
		}
	};
	child.once("close", detach);
	child.once("error", detach);
};

export const killDeploymentChildren = (deploymentId: string) => {
	const set = childrenByDeployment.get(deploymentId);
	if (!set) return;
	for (const child of set) {
		if (child.exitCode !== null) continue;
		child.kill("SIGTERM");
		setTimeout(() => {
			if (child.exitCode === null && !child.signalCode) {
				child.kill("SIGKILL");
			}
		}, 1500);
	}
};