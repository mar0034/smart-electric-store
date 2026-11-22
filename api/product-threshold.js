import { requireAdmin, setPrivateHeaders } from "../lib/admin-auth.js";

export default async function handler(req, res) {
  setPrivateHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const { productId, lowStockThreshold } = req.body || {};
  if (typeof productId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(productId) ||
      !Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > 100000) {
    return res.status(400).json({ error: "معرّف المنتج أو حد التنبيه غير صالح." });
  }
  try {
    const ref = admin.db.collection("products").doc(productId);
    if (!(await ref.get()).exists) return res.status(404).json({ error: "المنتج غير موجود." });
    await ref.update({ lowStockThreshold, updatedAt: admin.FieldValue.serverTimestamp() });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ error: "تعذر حفظ حد التنبيه." });
  }
}
