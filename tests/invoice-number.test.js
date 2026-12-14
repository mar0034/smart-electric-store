import test from "node:test";
import assert from "node:assert/strict";
import { cairoInvoiceDateKey, formatInvoiceNumber } from "../lib/invoice-number.js";

test("invoice date follows the Cairo calendar day", () => {
  assert.equal(cairoInvoiceDateKey(new Date("2026-12-14T22:30:00.000Z")), "261215");
  assert.equal(cairoInvoiceDateKey(new Date("2026-12-14T20:30:00.000Z")), "261214");
});

test("invoice numbers are sequentially formatted and bounded", () => {
  assert.equal(formatInvoiceNumber("261214", 1), "INV-261214-0001");
  assert.equal(formatInvoiceNumber("261214", 97), "INV-261214-0097");
  assert.equal(formatInvoiceNumber("261214", 9999), "INV-261214-9999");
  assert.throws(() => formatInvoiceNumber("261214", 0), RangeError);
  assert.throws(() => formatInvoiceNumber("261214", 10000), RangeError);
  assert.throws(() => formatInvoiceNumber("2026-12-14", 1), RangeError);
});
