import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { OrderIntakeError, priceAndValidateItems, validateOrderRequest } from "../lib/order-intake.js";
import { nextRateLimitState } from "../lib/order-rate-limit.js";
import { decodeEncryptionKey, decryptCustomer, encryptCustomer, keyedDigest } from "../lib/order-crypto.js";

const request = (overrides = {}) => validateOrderRequest({
  submissionId: "95ed6a1b-7c66-4a13-8279-b5aa70f2c91a",
  customer: { name: "أحمد محمد", phone: "+20 10 6559 5346", address: "طنطا شارع طه الحكيم عمارة ١٢" },
  items: [{ productId: "se-106", quantity: 2, expectedUnitPrice: 0.01, unitPrice: 0.01 }],
  ...overrides,
});

test("validates customer and quantity fields and never trusts supplied prices", () => {
  const parsed = request();
  assert.deepEqual(parsed.customer, { name: "أحمد محمد", phone: "+201065595346", address: "طنطا شارع طه الحكيم عمارة ١٢" });
  assert.deepEqual([...parsed.quantities], [["se-106", 2]]);
  assert.throws(() => request({ customer: { name: "yhrrrrdg", phone: "01065595346", address: "طنطا شارع طه الحكيم" } }));
  assert.throws(() => request({ items: [{ productId: "se-106", quantity: 1.5 }] }));
  assert.throws(() => request({ items: [{ productId: "se-106", quantity: 101 }] }));
});

test("prices from product records and rejects insufficient stock", () => {
  const input = request();
  const priced = priceAndValidateItems(input.quantities, new Map([["se-106", {
    name: "وحدة إضاءة حائط", code: "SE-106", price: 760, stock: 3, isActive: true,
  }]]));
  assert.equal(priced.total, 1520);
  assert.equal(priced.items[0].unitPrice, 760);
  assert.equal(priced.items[0].lineTotal, 1520);
  assert.throws(() => priceAndValidateItems(input.quantities, new Map([["se-106", {
    name: "وحدة إضاءة حائط", code: "SE-106", price: 760, stock: 1, isActive: true,
  }]])), (error) => error instanceof OrderIntakeError && error.statusCode === 409);
});

test("rejects missing, hidden, and malformed product records", () => {
  const quantities = request().quantities;
  assert.throws(() => priceAndValidateItems(quantities, new Map()), (error) => error.statusCode === 409);
  assert.throws(() => priceAndValidateItems(quantities, new Map([["se-106", { hidden: true }]])), (error) => error.statusCode === 409);
  assert.throws(() => priceAndValidateItems(quantities, new Map([["se-106", { name: "Wall light", price: -2, stock: 8, isActive: true }]])), (error) => error.statusCode === 409);
});

test("encrypts customer details with authenticated AES-256-GCM and detects tampering", () => {
  const key = randomBytes(32);
  const customer = { name: "أحمد محمد", phone: "+201065595346", address: "طنطا شارع طه الحكيم عمارة ١٢" };
  const encrypted = encryptCustomer(customer, key);
  assert.deepEqual(decryptCustomer(encrypted, key), customer);
  assert.notEqual(encrypted.ciphertext, Buffer.from(JSON.stringify(customer)).toString("base64url"));
  const tampered = Buffer.from(encrypted.ciphertext, "base64url");
  tampered[0] ^= 1;
  assert.throws(() => decryptCustomer({ ...encrypted, ciphertext: tampered.toString("base64url") }, key));
  assert.throws(() => decodeEncryptionKey("not-a-key"));
});

test("derives separate opaque identifiers for rate limiting and idempotency", () => {
  const key = randomBytes(32).toString("base64");
  assert.notEqual(keyedDigest(key, "127.0.0.1", "ip"), keyedDigest(key, "127.0.0.1", "submission"));
});

test("limits to five order attempts per minute and resets the next window", () => {
  let state;
  for (let count = 1; count <= 5; count += 1) {
    state = nextRateLimitState(state, 120_000);
    assert.equal(state.count, count);
  }
  assert.throws(() => nextRateLimitState(state, 120_000), (error) => error instanceof OrderIntakeError && error.statusCode === 429);
  assert.equal(nextRateLimitState(state, 180_000).count, 1);
});
