import { requireAdmin, setPrivateHeaders } from "../lib/admin-auth.js";

export default async function handler(req, res) {
  setPrivateHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const { action, orderId, pointsAwarded, pointsValueEgp, reason } = req.body || {};
  if (action !== "setPoints" || typeof orderId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(orderId) ||
      !Number.isSafeInteger(pointsAwarded) || pointsAwarded < 0 || pointsAwarded > 1_000_000 ||
      typeof pointsValueEgp !== "number" || !Number.isFinite(pointsValueEgp) || pointsValueEgp < 0 || pointsValueEgp > 10_000_000 ||
      typeof reason !== "string" || reason.trim().length < 3 || reason.trim().length > 240) {
    return res.status(400).json({ error: "اكتب نقاطًا وقيمتها بالجنيه وسبب التعديل." });
  }
  const orderRef = admin.db.collection("orders").doc(orderId);
  try {
    const result = await admin.db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) throw Object.assign(new Error("الطلب غير موجود."), { statusCode: 404 });
      const order = orderSnap.data();
      const invoiceNo = order.invoiceNo || `LEG-${order.orderCode || orderId}`;
      const invoiceRef = admin.db.collection("invoices").doc(invoiceNo);
      const invoiceSnap = await tx.get(invoiceRef);
      const previousPoints = Number(invoiceSnap.exists ? invoiceSnap.get("pointsAwarded") : order.pointsAwarded) || 0;
      const previousValue = Number(invoiceSnap.exists ? invoiceSnap.get("pointsValueEgp") : order.pointsValueEgp) || 0;
      const pointDelta = pointsAwarded - previousPoints;
      const valueDelta = Math.round((pointsValueEgp - previousValue) * 100) / 100;
      if (pointDelta === 0 && valueDelta === 0 && invoiceSnap.exists) return { unchanged: true, invoiceNo };

      const now = admin.FieldValue.serverTimestamp();
      const invoiceData = {
        orderId,
        invoiceNo,
        customerUid: order.customerUid || null,
        customerEncrypted: order.customerEncrypted || null,
        items: Array.isArray(order.items) ? order.items : [],
        subtotal: Number(order.total) || 0,
        shipping: 0,
        total: Number(order.total) || 0,
        paymentMethod: "cod",
        status: order.status || "new",
        pointsAwarded,
        pointsValueEgp,
        pointsUpdatedAt: now,
        pointsUpdatedBy: admin.uid,
        pointsReason: reason.trim(),
      };
      if (invoiceSnap.exists) tx.update(invoiceRef, invoiceData);
      else tx.create(invoiceRef, { ...invoiceData, createdAt: order.createdAt || now, statusChangedAt: order.updatedAt || now });
      tx.update(orderRef, { invoiceNo, pointsAwarded, pointsValueEgp, pointsUpdatedAt: now, pointsUpdatedBy: admin.uid, pointsReason: reason.trim() });
      const ledgerRef = admin.db.collection("point_transactions").doc();
      tx.create(ledgerRef, {
        orderId,
        invoiceNo,
        customerUid: order.customerUid || null,
        type: "admin_manual",
        pointsDelta,
        valueDeltaEgp: valueDelta,
        pointsAfter: pointsAwarded,
        valueAfterEgp: pointsValueEgp,
        reason: reason.trim(),
        adminUid: admin.uid,
        createdAt: now,
      });
      return { unchanged: false, invoiceNo, pointsAwarded, pointsValueEgp };
    });
    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.statusCode || 503).json({ error: error.message || "تعذر تحديث بيانات الفاتورة." });
  }
}
