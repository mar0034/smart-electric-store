import test from "node:test";
import assert from "node:assert/strict";
import worker, { allowDailyReply, cairoDayKey, verifySignature } from "../worker.js";
import productsHandler from "../api/products.js";
import callbackHandler from "../api/bot-callback.js";

async function signature(secret, body) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return `sha256=${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

test("Meta webhook signature fails closed when secret or signature is missing", async () => {
  assert.equal(await verifySignature(new Request("https://bot.test/webhook"), "{}", ""), false);
  assert.equal(await verifySignature(new Request("https://bot.test/webhook"), "{}", "secret"), false);
});

test("Meta webhook signature accepts the signed raw body and rejects modified payloads", async () => {
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  const valid = await signature("test-secret", body);
  assert.equal(await verifySignature(new Request("https://bot.test/webhook", { headers: { "x-hub-signature-256": valid } }), body, "test-secret"), true);
  assert.equal(await verifySignature(new Request("https://bot.test/webhook", { headers: { "x-hub-signature-256": valid } }), `${body} `, "test-secret"), false);
});

test("webhook verification needs the configured verify token", async () => {
  const response = await worker.fetch(new Request("https://bot.test/webhook?hub.mode=subscribe&hub.verify_token=ok&hub.challenge=123"), {}, {});
  assert.equal(response.status, 403);
});

test("incoming webhook refuses unsigned payloads", async () => {
  const response = await worker.fetch(new Request("https://bot.test/webhook", { method: "POST", body: JSON.stringify({ object: "whatsapp_business_account", entry: [] }) }), {}, { waitUntil() {} });
  assert.equal(response.status, 403);
});

test("public catalog endpoint rejects methods other than GET", async () => {
  const response = { headers: {}, setHeader(name, value) { this.headers[name] = value; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await productsHandler({ method: "POST" }, response);
  assert.equal(response.code, 405);
  assert.equal(response.headers["Cache-Control"].startsWith("public"), true);
});

test("callback endpoint rejects missing shared-secret authentication", async () => {
  const oldSecret = process.env.BOT_CALLBACK_SECRET;
  delete process.env.BOT_CALLBACK_SECRET;
  const response = { headers: {}, setHeader(name, value) { this.headers[name] = value; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  try {
    await callbackHandler({ method: "POST", headers: {}, body: { phone: "201234567890", problem: "test", callbackId: "wamid.test" } }, response);
    assert.equal(response.code, 401);
  } finally {
    if (oldSecret !== undefined) process.env.BOT_CALLBACK_SECRET = oldSecret;
  }
});

test("daily reply limit is 30 per Cairo day and stores no phone in the KV key", async () => {
  const values = new Map();
  const env = {
    STATE_KEY_SECRET: "test-state-secret-with-at-least-32-bytes-long",
    CONV: {
      async get(key) { return values.get(key) ?? null; },
      async put(key, value) { values.set(key, value); },
    },
  };
  const phone = "201012345678";
  for (let i = 0; i < 30; i += 1) assert.equal(await allowDailyReply(env, phone), true);
  assert.equal(await allowDailyReply(env, phone), false);
  assert.equal([...values.keys()].some((key) => key.includes(phone)), false);
});

test("Cairo day boundary is used for daily reply limits", () => {
  assert.equal(cairoDayKey(new Date("2026-11-25T22:30:00Z")), "2026-11-26");
});
