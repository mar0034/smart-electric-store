import { createHmac, randomBytes } from "node:crypto";

export function createMemoryRateLimiter({ limit = 120, windowMs = 60_000, secret = randomBytes(32), maxBuckets = 10_000 } = {}) {
  const buckets = new Map();
  return (identifier, now = Date.now()) => {
    const key = createHmac("sha256", secret).update(String(identifier || "unknown")).digest("hex");
    let state = buckets.get(key);
    if (!state || now >= state.expiresAt) {
      state = { count: 0, expiresAt: now + windowMs };
      buckets.set(key, state);
    }
    if (state.count >= limit) return { allowed: false, retryAfter: Math.max(1, Math.ceil((state.expiresAt - now) / 1000)) };
    state.count += 1;
    if (buckets.size > maxBuckets) {
      for (const [bucketKey, bucket] of buckets) {
        if (now >= bucket.expiresAt) buckets.delete(bucketKey);
      }
      while (buckets.size > maxBuckets) buckets.delete(buckets.keys().next().value);
    }
    return { allowed: true, retryAfter: 0 };
  };
}

export const publicProductsRateLimit = createMemoryRateLimiter({ limit: 120, windowMs: 60_000 });
