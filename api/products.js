import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function database() {
  const app = getApps()[0] || (() => {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    return raw ? initializeApp({ credential: cert(JSON.parse(raw)) }) : initializeApp();
  })();
  return getFirestore(app);
}

export default async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "الطريقة غير مسموحة." });
  }
  try {
    const snapshot = await database().collection("products").where("isActive", "==", true).limit(300).get();
    const products = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: typeof data.name === "string" ? data.name.slice(0, 120) : "",
        code: typeof data.code === "string" ? data.code.slice(0, 40) : "",
        category: typeof data.category === "string" ? data.category.slice(0, 80) : "",
        description: typeof data.description === "string" ? data.description.slice(0, 500) : "",
        price: Number.isFinite(data.price) && data.price >= 0 ? data.price : null,
        image: typeof data.image === "string" && /^https:\/\//i.test(data.image) ? data.image.slice(0, 1000) : "",
      };
    }).filter((product) => product.name);
    return res.status(200).json({ products });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ error: "الكتالوج غير متاح حاليًا." });
  }
}
