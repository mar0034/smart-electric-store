import { FieldValue } from "firebase-admin/firestore";
import { requireAdmin, setPrivateHeaders } from "../lib/admin-auth.js";
import { isAllowedProductImageUrl, isValidProductId, normalizeProductInput, ProductValidationError } from "../lib/product-validation.js";

const MAX_BODY_BYTES = 24 * 1024;

function productView(doc) {
  const data = doc.data();
  return {
    id: doc.id,
    name: typeof data.name === "string" ? data.name : "",
    code: typeof data.code === "string" ? data.code : "",
    category: typeof data.category === "string" ? data.category : "",
    description: typeof data.description === "string" ? data.description : "",
    price: Number.isFinite(data.price) ? data.price : 0,
    stock: Number.isSafeInteger(data.stock) ? data.stock : 0,
    lowStockThreshold: Number.isSafeInteger(data.lowStockThreshold) ? data.lowStockThreshold : 5,
    isActive: data.isActive === true,
    image: isAllowedProductImageUrl(data.image) ? data.image : "",
  };
}

function requestTooLarge(req) {
  const length = Number(req.headers["content-length"] || 0);
  return Number.isFinite(length) && length > MAX_BODY_BYTES;
}

export default async function handler(req, res) {
  setPrivateHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  if (requestTooLarge(req)) return res.status(413).json({ error: "الطلب أكبر من المسموح." });

  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  try {
    if (body.action === "list") {
      const snapshot = await admin.db.collection("products").limit(1000).get();
      const products = snapshot.docs.map(productView).sort((a, b) => a.name.localeCompare(b.name, "ar"));
      return res.status(200).json({ products });
    }

    if (body.action === "setActive") {
      if (!isValidProductId(body.id) || typeof body.isActive !== "boolean") {
        return res.status(400).json({ error: "بيانات تغيير حالة المنتج غير صالحة." });
      }
      const ref = admin.db.collection("products").doc(body.id);
      const snapshot = await ref.get();
      if (!snapshot.exists) return res.status(404).json({ error: "المنتج غير موجود." });
      await ref.update({ isActive: body.isActive, updatedAt: FieldValue.serverTimestamp() });
      return res.status(200).json({ ok: true });
    }

    if (body.action !== "save") return res.status(400).json({ error: "العملية غير معروفة." });
    if (body.id !== undefined && !isValidProductId(body.id)) return res.status(400).json({ error: "معرّف المنتج غير صالح." });
    const product = normalizeProductInput(body.product);
    const productId = body.id || product.code.toLowerCase();
    const ref = admin.db.collection("products").doc(productId);

    await admin.db.runTransaction(async (transaction) => {
      const codeQuery = admin.db.collection("products").where("code", "==", product.code).limit(2);
      const [existing, matchingCodes] = await Promise.all([transaction.get(ref), transaction.get(codeQuery)]);
      if (matchingCodes.docs.some((doc) => doc.id !== productId)) {
        const error = new Error("كود المنتج مستخدم لمنتج تاني.");
        error.statusCode = 409;
        throw error;
      }
      if (!body.id && existing.exists) {
        const error = new Error("يوجد منتج بهذا الكود بالفعل.");
        error.statusCode = 409;
        throw error;
      }
      transaction.set(ref, {
        ...product,
        ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });

    return res.status(body.id ? 200 : 201).json({ ok: true, id: productId });
  } catch (error) {
    if (error instanceof ProductValidationError) return res.status(400).json({ error: error.message });
    if (error?.statusCode === 409) return res.status(409).json({ error: error.message });
    return res.status(503).json({ error: "تعذر حفظ المنتجات حاليًا." });
  }
}
