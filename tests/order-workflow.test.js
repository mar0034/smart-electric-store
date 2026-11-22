import test from "node:test";
import assert from "node:assert/strict";
import { assertOrderItems, canTransitionOrder, cairoDayRange, quantitiesByProduct, restoredStock } from "../lib/order-workflow.js";

test("permits only the intended order status transitions", () => {
  assert.equal(canTransitionOrder("new", "confirmed"), true);
  assert.equal(canTransitionOrder("confirmed", "out_for_delivery"), true);
  assert.equal(canTransitionOrder("out_for_delivery", "delivered"), true);
  assert.equal(canTransitionOrder("new", "delivered"), false);
  assert.equal(canTransitionOrder("delivered", "cancelled"), false);
  assert.equal(canTransitionOrder("cancelled", "confirmed"), false);
});

test("same-status update is idempotent", () => {
  assert.equal(canTransitionOrder("confirmed", "confirmed"), true);
});

test("validates cancellation line items before stock restoration", () => {
  assert.doesNotThrow(() => assertOrderItems([{ productId: "p-1", quantity: 2 }]));
  assert.throws(() => assertOrderItems([{ productId: "p-1", quantity: 0 }]));
  assert.throws(() => assertOrderItems([{ productId: "p-1", quantity: 1.5 }]));
  assert.throws(() => assertOrderItems(Array(101).fill({ productId: "x", quantity: 1 })));
  assert.throws(() => assertOrderItems([{ productId: "products/x", quantity: 1 }]));
});

test("aggregates duplicate products once and bounds restored stock", () => {
  assert.deepEqual([...quantitiesByProduct([{ productId: "p-1", quantity: 2 }, { productId: "p-1", quantity: 3 }])], [["p-1", 5]]);
  assert.equal(restoredStock(4, 5), 9);
  assert.throws(() => restoredStock(-1, 2));
  assert.throws(() => restoredStock(2147483647, 1));
});

test("uses midnight-to-midnight Cairo local range", () => {
  const { start, end } = cairoDayRange(new Date("2026-11-22T20:30:00.000Z"));
  assert.equal(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(start), "2026-11-22");
  assert.equal(end > start, true);
});
