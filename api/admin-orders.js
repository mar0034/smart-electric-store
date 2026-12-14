import { requireAdmin, setPrivateHeaders } from "../lib/admin-auth.js";
import { decodeEncryptionKey, decryptCustomer, decryptJson } from "../lib/order-crypto.js";

export default async function handler(req, res) {
  setPrivateHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  let key;
  try { key = decodeEncryptionKey(process.env.ORDER_PII_ENCRYPTION_KEY); }
  catch { return res.status(503).json({ error: "تعذر فتح بيانات الطلبات المشفّرة. إعداد الإدارة غير مكتمل." }); }
  try {
    const [snapshot, callbackSnapshot] = await Promise.all([
      admin.db.collection("orders").orderBy("createdAt", "desc").limit(100).get(),
      admin.db.collection("callback_requests").orderBy("createdAt", "desc").limit(100).get(),
    ]);
    const orders = snapshot.docs.map((doc) => {
      const data = doc.data();
      const customer = data.customerEncrypted ? decryptCustomer(data.customerEncrypted, key) : data.customer || null;
      return {
        id: doc.id,
        orderCode: data.orderCode,
        invoiceNo: data.invoiceNo || null,
        customer,
        items: Array.isArray(data.items) ? data.items : [],
        total: data.total,
        status: data.status,
        confirmedAt: data.confirmedAt?.toDate?.().toISOString?.() || null,
        shippedAt: data.shippedAt?.toDate?.().toISOString?.() || null,
        deliveredAt: data.deliveredAt?.toDate?.().toISOString?.() || null,
        cancelledAt: data.cancelledAt?.toDate?.().toISOString?.() || null,
        cancellationReason: typeof data.cancellationReason === "string" ? data.cancellationReason : "",
        pointsAwarded: Number.isSafeInteger(data.pointsAwarded) ? data.pointsAwarded : 0,
        pointsValueEgp: Number.isFinite(data.pointsValueEgp) ? data.pointsValueEgp : 0,
        pointsReason: typeof data.pointsReason === "string" ? data.pointsReason : "",
        source: data.source || "legacy",
        whatsappNotification: data.whatsappNotification || "customer_action_required",
        createdAt: data.createdAt?.toDate?.().toISOString?.() || null,
        updatedAt: data.updatedAt?.toDate?.().toISOString?.() || null,
      };
    });
    const callbackRequests = callbackSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        contact: data.contactEncrypted ? decryptJson(data.contactEncrypted, key) : null,
        status: data.status || "new",
        createdAt: data.createdAt?.toDate?.().toISOString?.() || null,
      };
    });
    return res.status(200).json({ orders, callbackRequests });
  } catch {
    return res.status(500).json({ error: "تعذر تحميل تفاصيل الطلبات." });
  }
}
