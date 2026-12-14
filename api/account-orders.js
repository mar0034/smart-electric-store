import { getAdminApp, setPrivateHeaders } from "../lib/admin-auth.js";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

export default async function handler(req, res) {
  setPrivateHeaders(res);
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "الطريقة غير مسموحة." }); }
  const match = /^Bearer ([\w.-]+)$/.exec(req.headers.authorization || "");
  if (!match) return res.status(401).json({ error: "سجّل الدخول لعرض فواتيرك." });
  try {
    const app = getAdminApp();
    const { uid } = await getAuth(app).verifyIdToken(match[1], true);
    const snapshot = await getFirestore(app).collection("orders").where("customerUid", "==", uid).limit(100).get();
    const orders = snapshot.docs.map((doc) => {
      const order = doc.data();
      return {
        orderCode: order.orderCode || doc.id,
        invoiceNo: order.invoiceNo || null,
        items: (Array.isArray(order.items) ? order.items : []).map(({ code, name, quantity, lineTotal }) => ({ code, name, quantity, lineTotal })),
        total: order.total,
        status: order.status,
        createdAt: order.createdAt?.toDate?.().toISOString?.() || null,
        deliveredAt: order.deliveredAt?.toDate?.().toISOString?.() || null,
        pointsAwarded: Number.isSafeInteger(order.pointsAwarded) ? order.pointsAwarded : 0,
        pointsValueEgp: Number.isFinite(order.pointsValueEgp) ? order.pointsValueEgp : 0,
      };
    }).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, 50);
    return res.status(200).json({ orders });
  } catch {
    return res.status(401).json({ error: "تعذر التحقق من الجلسة. سجّل الدخول مرة أخرى." });
  }
}
