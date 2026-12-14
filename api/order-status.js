import { canTransitionOrder, quantitiesByProduct, restoredStock } from "../lib/order-workflow.js";
import { requireAdmin, setPrivateHeaders } from "../lib/admin-auth.js";

export default async function handler(req, res) {
  setPrivateHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const { orderId, status, reason } = req.body || {};
  if (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(orderId) || typeof status !== "string") {
    return res.status(400).json({ error: "بيانات الطلب غير صالحة." });
  }
  if (status === "cancelled" && (typeof reason !== "string" || reason.trim().length < 3 || reason.trim().length > 240)) {
    return res.status(400).json({ error: "اكتب سبب إلغاء واضحًا (من 3 إلى 240 حرفًا)." });
  }
  const orderRef = admin.db.collection("orders").doc(orderId);
  try {
    const result = await admin.db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) throw Object.assign(new Error("الطلب غير موجود."), { statusCode: 404 });
      const order = orderSnap.data();
      const currentInvoiceRef = order.invoiceNo ? admin.db.collection("invoices").doc(order.invoiceNo) : null;
      const invoiceSnap = currentInvoiceRef ? await tx.get(currentInvoiceRef) : null;
      if (!canTransitionOrder(order.status, status)) {
        throw Object.assign(new Error("لا يمكن نقل الطلب إلى الحالة المطلوبة."), { statusCode: 409 });
      }
      if (order.status === status) return { status, unchanged: true };
      if (status === "cancelled") {
        if (order.stockRestoredAt) throw Object.assign(new Error("تمت إعادة المخزون لهذا الطلب بالفعل."), { statusCode: 409 });
        const restore = quantitiesByProduct(order.items);
        const ids = [...restore.keys()];
        const refs = ids.map((id) => admin.db.collection("products").doc(id));
        const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
        for (let i = 0; i < ids.length; i += 1) {
          const snap = snaps[i];
          if (!snap.exists) throw Object.assign(new Error("تعذر الإلغاء: أحد المنتجات غير موجود."), { statusCode: 409 });
          try { restoredStock(snap.get("stock"), restore.get(ids[i])); }
          catch { throw Object.assign(new Error("بيانات المخزون تحتاج مراجعة قبل الإلغاء."), { statusCode: 409 }); }
        }
        ids.forEach((id, i) => tx.update(refs[i], { stock: restoredStock(snaps[i].get("stock"), restore.get(id)) }));
        tx.update(orderRef, {
          status, stockRestoredAt: admin.FieldValue.serverTimestamp(),
          cancelledAt: admin.FieldValue.serverTimestamp(),
          cancellationReason: reason.trim(), cancelledBy: admin.uid,
          updatedAt: admin.FieldValue.serverTimestamp(), updatedBy: admin.uid,
        });
      } else {
        const timestampKey = { confirmed: "confirmedAt", out_for_delivery: "shippedAt", delivered: "deliveredAt" }[status];
        tx.update(orderRef, { status, ...(timestampKey ? { [timestampKey]: admin.FieldValue.serverTimestamp() } : {}), updatedAt: admin.FieldValue.serverTimestamp(), updatedBy: admin.uid });
      }
      const invoiceTimestampKey = { confirmed: "confirmedAt", out_for_delivery: "shippedAt", delivered: "deliveredAt" }[status];
      if (currentInvoiceRef && invoiceSnap?.exists) tx.update(currentInvoiceRef, { status, statusChangedAt: admin.FieldValue.serverTimestamp(), ...(invoiceTimestampKey ? { [invoiceTimestampKey]: admin.FieldValue.serverTimestamp() } : {}), ...(status === "cancelled" ? { cancelledAt: admin.FieldValue.serverTimestamp(), cancellationReason: reason.trim() } : {}), updatedBy: admin.uid });
      return { status, unchanged: false };
    });
    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.statusCode || 400).json({ error: error.message || "تعذر تحديث الطلب." });
  }
}
