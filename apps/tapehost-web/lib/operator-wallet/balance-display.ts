import { formatEther } from "viem";

export function formatOkbBalanceWei(balanceWei: string): string {
	return formatEther(BigInt(balanceWei));
}

export function isWeiBelowThreshold(balanceWei: string, thresholdWei: string): boolean {
	return BigInt(balanceWei) < BigInt(thresholdWei);
}