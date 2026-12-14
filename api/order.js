import { randomBytes } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAppCheck } from "firebase-admin/app-check";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { decodeEncryptionKey, encryptCustomer, keyedDigest } from "../lib/order-crypto.js";
import { OrderIntakeError, priceAndValidateItems, validateOrderRequest } from "../lib/order-intake.js";
import { nextRateLimitState } from "../lib/order-rate-limit.js";
import { cairoInvoiceDateKey, formatInvoiceNumber } from "../lib/invoice-number.js";

const MAX_BODY_BYTES = 16 * 1024;

function services() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  return raw ? initializeApp({ credential: cert(JSON.parse(raw)) }) : initializeApp();
}

function secureHeaders(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Vary", "Origin");
}

function rejectCrossOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() !== String(host).toLowerCase() || !["http:", "https:"].includes(parsed.protocol);
  } catch { return true; }
}

function clientIp(req) {
  const raw = req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] || req.headers["x-real-ip"];
  const ip = String(raw || "").split(",")[0].trim();
  if (!ip || ip.length > 64 || !/^[0-9a-fA-F:.]+$/.test(ip)) throw new OrderIntakeError("تعذر التحقق من الاتصال.", 400);
  return ip;
}

async function checkRateLimit(db, secret, ip) {
  const now = Date.now();
  const ref = db.collection("_orderRateLimits").doc(keyedDigest(secret, ip, "ip"));
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? snap.data() : null;
    const next = nextRateLimitState(current, now);
    tx.set(ref, { window: next.window, count: next.count, expiresAt: Timestamp.fromMillis(next.expiresAtMs) });
  });
}

function requestDigest(request, secret, customerUid) {
  const canonical = JSON.stringify({
    customer: request.customer,
    customerUid: customerUid || null,
    quantities: [...request.quantities.entries()].sort(([a], [b]) => a.localeCompare(b)),
  });
  return keyedDigest(secret, canonical, "submission");
}

export default async function handler(req, res) {
  secureHeaders(res);
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "الطريقة غير مسموحة." });
  }
  if (rejectCrossOrigin(req)) return res.status(403).json({ error: "المصدر غير مسموح." });
  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > MAX_BODY_BYTES) return res.status(413).json({ error: "حجم الطلب أكبر من المسموح." });
  const secret = process.env.ORDER_PII_ENCRYPTION_KEY;
  let encryptionKey;
  try { encryptionKey = decodeEncryptionKey(secret); }
  catch { return res.status(503).json({ error: "استقبال الطلبات غير مفعّل حاليًا. تواصل مع المحل." }); }
  try {
    const app = services();
    const db = getFirestore(app);

    if (process.env.FIREBASE_APP_CHECK_REQUIRED !== "false") {
      const appCheckToken = req.headers["x-firebase-appcheck"];
      if (typeof appCheckToken !== "string" || !appCheckToken) throw new OrderIntakeError("تعذر التحقق من أمان التطبيق. حدّث الصفحة وحاول مرة أخرى.", 401);
      try { await getAppCheck(app).verifyToken(appCheckToken); }
      catch { throw new OrderIntakeError("تعذر التحقق من أمان التطبيق. حدّث الصفحة وحاول مرة أخرى.", 401); }
    }

    let customerUid = null;
    const authorization = req.headers.authorization;
    if (authorization !== undefined) {
      const match = /^Bearer ([\w.-]+)$/.exec(authorization);
      if (!match) throw new OrderIntakeError("جلسة الحساب غير صالحة. سجّل الدخول مرة أخرى.", 401);
      try { customerUid = (await getAuth(app).verifyIdToken(match[1], true)).uid; }
      catch { throw new OrderIntakeError("انتهت جلسة الحساب. سجّل الدخول مرة أخرى أو أكمل كضيف.", 401); }
    }

    await checkRateLimit(db, secret, clientIp(req));

    const input = validateOrderRequest(req.body);
    const digest = requestDigest(input, secret, customerUid);
    const idempotencyId = keyedDigest(secret, input.submissionId, "idempotency");
    const idempotencyRef = db.collection("_orderIdempotency").doc(idempotencyId);
    const orderRef = db.collection("orders").doc();
    const invoiceDate = cairoInvoiceDateKey();
    const orderCode = `SE-${invoiceDate}-${randomBytes(5).toString("hex").toUpperCase()}`;
    const invoiceCounterRef = db.collection("counters").doc(`invoices-${invoiceDate}`);
    const productRefs = [...input.quantities.keys()].map((id) => db.collection("products").doc(id));
    const transactionResult = await db.runTransaction(async (tx) => {
      const previous = await tx.get(idempotencyRef);
      if (previous.exists) {
        const saved = previous.data();
        if (saved.requestDigest !== digest) throw new OrderIntakeError("رمز محاولة الطلب استُخدم لبيانات مختلفة. حدّث الصفحة وحاول مرة أخرى.", 409);
        const previousOrder = await tx.get(db.collection("orders").doc(saved.orderId));
        if (!previousOrder.exists) throw new OrderIntakeError("تعذر استرجاع الطلب السابق. تواصل مع المحل.", 409);
        return { orderId: previousOrder.id, order: previousOrder.data(), customer: input.customer, created: false };
      }
      const productSnapshots = await Promise.all(productRefs.map((ref) => tx.get(ref)));
      const invoiceCounterSnap = await tx.get(invoiceCounterRef);
      const invoiceSequence = (invoiceCounterSnap.exists ? invoiceCounterSnap.get("nextNumber") : 1);
      if (!Number.isSafeInteger(invoiceSequence) || invoiceSequence < 1 || invoiceSequence > 9999) {
        throw new OrderIntakeError("تعذر إصدار رقم الفاتورة الآن. تواصل مع المحل.", 503);
      }
      const invoiceNo = formatInvoiceNumber(invoiceDate, invoiceSequence);
      const productData = new Map(productSnapshots.map((snap) => [snap.id, snap.exists ? snap.data() : null]));
      const priced = priceAndValidateItems(input.quantities, productData);
      const priceUpdates = priced.items
        .filter((item) => input.expectedPrices.get(item.productId) !== item.unitPrice)
        .map(({ productId, code, name, unitPrice }) => ({ productId, code, name, unitPrice }));
      if (priceUpdates.length) {
        const error = new OrderIntakeError("تغير سعر منتج. راجع السعر الجديد وأكد الطلب مرة أخرى.", 409);
        error.priceUpdates = priceUpdates;
        throw error;
      }
      for (let i = 0; i < productRefs.length; i += 1) {
        const product = productData.get(productSnapshots[i].id);
        tx.update(productRefs[i], { stock: product.stock - input.quantities.get(productSnapshots[i].id), updatedAt: FieldValue.serverTimestamp() });
      }
      const order = {
        orderCode,
        invoiceNo,
        customerUid,
        customerEncrypted: encryptCustomer(input.customer, encryptionKey),
        items: priced.items,
        total: priced.total,
        status: "new",
        source: "website",
        whatsappNotification: "customer_action_required",
        pointsAwarded: 0,
        pointsValueEgp: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      tx.create(orderRef, order);
      tx.set(invoiceCounterRef, { nextNumber: invoiceSequence + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.create(db.collection("invoices").doc(invoiceNo), {
        orderId: orderRef.id,
        invoiceNo,
        customerUid,
        customerEncrypted: order.customerEncrypted,
        items: order.items,
        subtotal: order.total,
        shipping: 0,
        total: order.total,
        paymentMethod: "cod",
        status: "new",
        pointsAwarded: 0,
        pointsValueEgp: 0,
        createdAt: FieldValue.serverTimestamp(),
        statusChangedAt: FieldValue.serverTimestamp(),
      });
      tx.create(idempotencyRef, {
        orderId: orderRef.id,
        requestDigest: digest,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000),
      });
      return { orderId: orderRef.id, order, customer: input.customer, created: true };
    });

    const savedOrder = transactionResult.order;
    return res.status(transactionResult.created ? 201 : 200).json({
      order: {
        id: transactionResult.orderId,
        orderCode: savedOrder.orderCode,
        invoiceNo: savedOrder.invoiceNo || null,
        items: savedOrder.items,
        total: savedOrder.total,
        status: savedOrder.status,
      },
      whatsappNotification: savedOrder.whatsappNotification || "customer_action_required",
    });
  } catch (error) {
    if (error instanceof OrderIntakeError) return res.status(error.statusCode).json({ error: error.message, ...(error.priceUpdates ? { priceUpdates: error.priceUpdates } : {}) });
    return res.status(500).json({ error: "تعذر تأكيد الطلب الآن. لم نعرض تفاصيل العميل أو النظام." });
  }
}
