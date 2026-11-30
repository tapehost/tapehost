const WEI_PER_OKB = 10n ** 18n;

/** Format wei string as OKB for terminal display (no viem). */
export function formatOkbWei(balanceWei: string): string {
	const wei = BigInt(balanceWei);
	const whole = wei / WEI_PER_OKB;
	const frac = wei % WEI_PER_OKB;
	if (frac === 0n) {
		return whole.toString();
	}
	const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "");
	return `${whole}.${fracStr}`;
}

export function weiLabel(
	wei: string | null | undefined,
	symbol: string,
): string {
	if (wei == null) {
		return "Unavailable";
	}
	return `${formatOkbWei(wei)} ${symbol}`;
}