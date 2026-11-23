import { OrderIntakeError } from "./order-intake.js";

export function nextRateLimitState(current, now, limit = 5, windowMs = 60_000) {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(limit) || limit < 1 ||
      !Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new Error("Invalid rate-limit configuration.");
  }
  const window = Math.floor(now / windowMs);
  const count = current?.window === window && Number.isSafeInteger(current.count) && current.count >= 0 ? current.count : 0;
  if (count >= limit) throw new OrderIntakeError("طلبات كثيرة في وقت قصير. استنى دقيقة وحاول تاني.", 429);
  return { window, count: count + 1, expiresAtMs: (window + 2) * windowMs };
}
