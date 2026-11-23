import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidDeliveryAddress,
  isValidEgyptianFullName,
  normalizeEgyptianPhone,
} from "../public/customer-validation.js";

test("accepts Egyptian mobile formats and normalizes to +20", () => {
  assert.equal(normalizeEgyptianPhone("01065595346"), "+201065595346");
  assert.equal(normalizeEgyptianPhone("+20 10 6559 5346"), "+201065595346");
  assert.equal(normalizeEgyptianPhone("٠١٠٦٥٥٩٥٣٤٦"), "+201065595346");
  assert.equal(normalizeEgyptianPhone("00201065595346"), "+201065595346");
});

test("rejects malformed or non-Egyptian mobile numbers", () => {
  assert.equal(normalizeEgyptianPhone("010abc55346"), "");
  assert.equal(normalizeEgyptianPhone("+966501234567"), "");
  assert.equal(normalizeEgyptianPhone("0101234567"), "");
});

test("requires a plausible full name rather than arbitrary text", () => {
  assert.equal(isValidEgyptianFullName("أحمد محمد"), true);
  assert.equal(isValidEgyptianFullName("Mary Jane"), true);
  assert.equal(isValidEgyptianFullName("yhrrrrdg"), false);
  assert.equal(isValidEgyptianFullName("12345"), false);
  assert.equal(isValidEgyptianFullName("ا ب"), false);
});

test("requires a detailed delivery address", () => {
  assert.equal(isValidDeliveryAddress("طنطا شارع طه الحكيم عمارة ١٢"), true);
  assert.equal(isValidDeliveryAddress("Tanta, Saeed Street, building 12"), true);
  assert.equal(isValidDeliveryAddress("fgvcsx"), false);
  assert.equal(isValidDeliveryAddress("طنطا"), false);
});
