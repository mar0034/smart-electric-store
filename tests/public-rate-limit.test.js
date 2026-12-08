import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createMemoryRateLimiter } from "../lib/public-rate-limit.js";

test("rate limits a caller and resets after the window", () => {
  const limit = createMemoryRateLimiter({ limit: 2, windowMs: 1000, secret: randomBytes(32) });
  assert.equal(limit("203.0.113.7", 0).allowed, true);
  assert.equal(limit("203.0.113.7", 1).allowed, true);
  assert.deepEqual(limit("203.0.113.7", 2), { allowed: false, retryAfter: 1 });
  assert.equal(limit("203.0.113.7", 1000).allowed, true);
  assert.equal(limit("203.0.113.8", 1000).allowed, true);
});

test("stores only keyed identifiers and bounds the in-memory bucket count", () => {
  const limit = createMemoryRateLimiter({ limit: 1, windowMs: 1000, secret: randomBytes(32), maxBuckets: 2 });
  assert.equal(limit("private-ip-1", 0).allowed, true);
  assert.equal(limit("private-ip-2", 0).allowed, true);
  assert.equal(limit("private-ip-3", 0).allowed, true);
  assert.equal(limit("private-ip-1", 0).allowed, true);
});
