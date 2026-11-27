type Bucket = { count: number; windowStartMs: number };

const buckets = new Map<string, Bucket>();

export const checkRateLimit = (
	key: string,
	windowSec: number,
	max: number,
	nowMs = Date.now(),
): boolean => {
	const windowMs = windowSec * 1000;
	const existing = buckets.get(key);
	if (!existing || nowMs - existing.windowStartMs >= windowMs) {
		buckets.set(key, { count: 1, windowStartMs: nowMs });
		return true;
	}
	if (existing.count >= max) {
		return false;
	}
	existing.count += 1;
	return true;
};

/** Test helper */
export const resetRateLimits = () => {
	buckets.clear();
};