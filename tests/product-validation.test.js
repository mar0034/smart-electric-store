import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedProductImageUrl, isValidProductId, normalizeProductInput } from "../lib/product-validation.js";

const product = (overrides = {}) => normalizeProductInput({
  name: "وحدة إضاءة حائط",
  code: "SE-109",
  category: "ديكور وإضاءة",
  description: "إضاءة عملية للمنزل",
  price: 345.5,
  stock: 8,
  image: "",
  isActive: true,
  ...overrides,
});

test("accepts Arabic products, pounds and whole-unit stock", () => {
  assert.deepEqual(product(), {
    name: "وحدة إضاءة حائط",
    code: "SE-109",
    category: "ديكور وإضاءة",
    description: "إضاءة عملية للمنزل",
    price: 345.5,
    stock: 8,
    image: "",
    isActive: true,
  });
  assert.equal(product({ price: 0.29 }).price, 0.29);
  assert.equal(product({ stock: 0 }).stock, 0);
});

test("rejects invalid names, categories, prices and stock", () => {
  for (const invalid of [
    { name: "x" },
    { name: "<script>alert(1)</script>\u0000Test" },
    { code: "SE 109" },
    { category: "" },
    { price: 0 },
    { price: 1.234 },
    { stock: -1 },
    { stock: 1.5 },
    { isActive: "false" },
  ]) assert.throws(() => product(invalid));
});

test("accepts only HTTPS product image hosts and the uploaded product path", () => {
  const pexels = "https://images.pexels.com/photos/123/pexels-photo-123.jpeg?auto=compress&cs=tinysrgb&w=900";
  const storage = "https://firebasestorage.googleapis.com/v0/b/smart-electric.firebasestorage.app/o/products%2F123e4567-e89b-12d3-a456-426614174000.webp?alt=media&token=abc123";
  assert.equal(isAllowedProductImageUrl(pexels), true);
  assert.equal(isAllowedProductImageUrl(storage), true);
  assert.equal(isAllowedProductImageUrl("http://images.pexels.com/photos/123/pexels-photo-123.jpeg"), false);
  assert.equal(isAllowedProductImageUrl("https://example.invalid/track.png"), false);
  assert.equal(isAllowedProductImageUrl("https://firebasestorage.googleapis.com/v0/b/bucket/o/private%2Fsecret.png?token=x"), false);
  assert.equal(isAllowedProductImageUrl("javascript:alert(1)"), false);
});

test("validates Firestore product IDs before addressing documents", () => {
  assert.equal(isValidProductId("se-109"), true);
  assert.equal(isValidProductId("../orders"), false);
  assert.equal(isValidProductId(""), false);
});
