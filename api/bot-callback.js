import { timingSafeEqual } from "node:crypto";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import { getAdminApp } from "../lib/admin-auth.js";
import { decodeEncryptionKey, encryptJson, keyedDigest } from "../lib/order-crypto.js";
import { nextRateLimitState } from "../lib/order-rate-limit.js";

const MAX_BODY_BYTES = 8 * 1024;

function sameSecret(received, expected) {
  if (typeof received !== "string" || typeof expected !== "string") return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function validate(body) {
  const value = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const clean = (input, max) => typeof input === "string" ? input.trim().slice(0, max) : "";
  const phone = clean(value.phone, 18);
  const altPhone = clean(value.altPhone, 18);
  const name = clean(value.name, 100);
  const problem = clean(value.problem, 1000);
  const orderNumber = clean(value.orderNumber, 40);
  const callbackId = clean(value.callbackId, 180);
  if (!/^\+?\d{8,15}$/.test(phone) || (altPhone && !/^\+?\d{8,15}$/.test(altPhone)) ||
      !problem || !callbackId || !/^[A-Za-z0-9_.:=/-]{1,180}$/.test(callbackId)) {
    throw new Error("invalid");
  }
  return { phone, altPhone, name, problem, orderNumber, callbackId };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "الطريقة غير مسموحة." });
  }
  const secret = process.env.BOT_CALLBACK_SECRET;
  const authorization = req.headers.authorization || "";
  if (!secret || !sameSecret(authorization, `Bearer ${secret}`)) return res.status(401).json({ error: "غير مصرح." });
  const bytes = Number(req.headers["content-length"] || 0);
  if (bytes > MAX_BODY_BYTES) return res.status(413).json({ error: "حجم الطلب أكبر من المسموح." });
  let input;
  let key;
  try {
    input = validate(req.body);
    key = decodeEncryptionKey(process.env.ORDER_PII_ENCRYPTION_KEY);
  } catch {
    return res.status(400).json({ error: "بيانات طلب الاتصال غير صالحة أو الإعداد غير مكتمل." });
  }
  try {
    const db = getFirestore(getAdminApp());
    const rateRef = db.collection("_botCallbackRateLimits").doc(keyedDigest(secret, input.phone, "bot-callback-phone"));
    const requestId = keyedDigest(secret, input.callbackId, "bot-callback-id");
    const requestRef = db.collection("callback_requests").doc(requestId);
    const outcome = await db.runTransaction(async (tx) => {
      const existing = await tx.get(requestRef);
      if (existing.exists) return "duplicate";
      const rate = await tx.get(rateRef);
      const state = nextRateLimitState(rate.exists ? rate.data() : null, Date.now(), 3, 24 * 60 * 60 * 1000);
      tx.set(rateRef, { window: state.window, count: state.count, expiresAt: Timestamp.fromMillis(state.expiresAtMs) });
      tx.create(requestRef, {
        contactEncrypted: encryptJson({ phone: input.phone, altPhone: input.altPhone, name: input.name, problem: input.problem, orderNumber: input.orderNumber }, key),
        source: "whatsapp",
        status: "new",
        createdAt: Timestamp.now(),
      });
      return "created";
    });
    return res.status(outcome === "created" ? 201 : 200).json({ ok: true });
  } catch (error) {
    if (error?.statusCode === 429) return res.status(429).json({ error: "طلبات كثيرة في وقت قصير." });
    return res.status(503).json({ error: "تعذر تسجيل طلب الاتصال." });
  }
}
