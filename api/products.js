import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldPath, getFirestore } from "firebase-admin/firestore";
import { isAllowedProductImageUrl } from "../lib/product-validation.js";
import { publicProductsRateLimit } from "../lib/public-rate-limit.js";

const PRODUCT_KINDS = new Set(["pendant", "desk", "flood", "switch", "bulb", "wall", "strip", "spot"]);
const PRODUCT_TONES = new Set(["sand", "lavender", "blue", "mint", "yellow", "rose", "gray", "olive"]);

function database() {
  const app = getApps()[0] || (() => {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    return raw ? initializeApp({ credential: cert(JSON.parse(raw)) }) : initializeApp();
  })();
  return getFirestore(app);
}

export default async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60, stale-while-revalidate=300");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "الطريقة غير مسموحة." });
  }
  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "unknown";
  const rate = publicProductsRateLimit(ip);
  if (!rate.allowed) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Retry-After", String(rate.retryAfter));
    return res.status(429).json({ error: "طلبات كثيرة. حاول بعد دقيقة." });
  }
  try {
    const url = new URL(req.url || "/api/products", `https://${req.headers.host || "localhost"}`);
    const encodedCursor = url.searchParams.get("cursor") || "";
    if (encodedCursor.length > 256 || (encodedCursor && !/^[A-Za-z0-9_-]+$/.test(encodedCursor))) {
      return res.status(400).json({ error: "مؤشر الصفحة غير صالح." });
    }
    const cursor = encodedCursor ? Buffer.from(encodedCursor, "base64url").toString("utf8") : "";
    if (cursor && !/^[A-Za-z0-9_-]{1,128}$/.test(cursor)) return res.status(400).json({ error: "مؤشر الصفحة غير صالح." });
    const pageSize = 200;
    let query = database().collection("products").where("isActive", "==", true).orderBy(FieldPath.documentId()).limit(pageSize);
    if (cursor) query = query.startAfter(cursor);
    const snapshot = await query.get();
    const products = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: typeof data.name === "string" ? data.name.trim().slice(0, 120) : "",
        code: typeof data.code === "string" ? data.code.slice(0, 40) : "",
        category: typeof data.category === "string" ? data.category.slice(0, 80) : "",
        description: typeof data.description === "string" ? data.description.slice(0, 500) : "",
        price: Number.isFinite(data.price) && data.price >= 0 ? data.price : null,
        image: isAllowedProductImageUrl(data.image) ? data.image : "",
        kind: PRODUCT_KINDS.has(data.kind) ? data.kind : "bulb",
        tone: PRODUCT_TONES.has(data.tone) ? data.tone : "gray",
        badge: typeof data.badge === "string" ? data.badge.slice(0, 40) : "",
        photo: typeof data.photo === "string" && /^\d{1,12}$/.test(data.photo) ? data.photo : "",
        inStock: Number.isSafeInteger(data.stock) && data.stock > 0,
      };
    }).filter((product) => product.name.length >= 2 && Number.isFinite(product.price) && product.price > 0);
    const lastDocument = snapshot.docs.at(-1);
    const nextCursor = snapshot.size === pageSize && lastDocument ? Buffer.from(lastDocument.id).toString("base64url") : null;
    return res.status(200).json({ products, nextCursor });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ error: "الكتالوج غير متاح حاليًا." });
  }
}
