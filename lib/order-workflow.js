export const ORDER_STATUSES = Object.freeze([
  "new",
  "confirmed",
  "out_for_delivery",
  "delivered",
  "cancelled",
]);

const TRANSITIONS = Object.freeze({
  new: ["confirmed", "cancelled"],
  confirmed: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
});

export function canTransitionOrder(from, to) {
  return from === to || Boolean(TRANSITIONS[from]?.includes(to));
}

export function cairoDayRange(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const midnight = (dateString) => {
    const [year, month, day] = dateString.split("-").map(Number);
    const noonUtc = new Date(Date.UTC(year, month - 1, day, 12));
    const zone = new Intl.DateTimeFormat("en", { timeZone: "Africa/Cairo", timeZoneName: "shortOffset" })
      .formatToParts(noonUtc).find((part) => part.type === "timeZoneName")?.value || "GMT+2";
    const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(zone);
    const offset = match ? (match[1] === "+" ? 1 : -1) * (Number(match[2]) * 60 + Number(match[3] || 0)) : 120;
    return new Date(Date.UTC(year, month - 1, day) - offset * 60_000);
  };
  const start = midnight(`${date.year}-${date.month}-${date.day}`);
  const tomorrow = new Date(Date.UTC(+date.year, +date.month - 1, +date.day + 1));
  const nextDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(tomorrow);
  const nextMidnight = midnight(nextDate);
  return { start, end: nextMidnight };
}

export function assertOrderItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
    throw new Error("الطلب يحتوي على قائمة منتجات غير صالحة.");
  }
  for (const item of items) {
    if (!item || typeof item.productId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(item.productId) ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 10000) {
      throw new Error("بيانات منتجات الطلب غير صالحة.");
    }
  }
}

export function quantitiesByProduct(items) {
  assertOrderItems(items);
  const quantities = new Map();
  for (const item of items) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
  return quantities;
}

export function restoredStock(currentStock, quantity) {
  const next = currentStock + quantity;
  if (!Number.isSafeInteger(currentStock) || currentStock < 0 || !Number.isSafeInteger(quantity) || quantity < 1 || next > 2147483647) {
    throw new Error("قيمة المخزون غير صالحة للاسترجاع.");
  }
  return next;
}
