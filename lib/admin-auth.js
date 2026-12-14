import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

export function getAdminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  return initializeApp({ credential: raw ? cert(JSON.parse(raw)) : applicationDefault() });
}

export async function requireAdmin(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "الطريقة غير مسموحة." });
    return null;
  }
  const match = /^Bearer ([\w.-]+)$/.exec(req.headers.authorization || "");
  if (!match) {
    res.status(401).json({ error: "سجّل الدخول ثم أعد المحاولة." });
    return null;
  }
  try {
    const app = getAdminApp();
    const decoded = await getAuth(app).verifyIdToken(match[1], true);
    const role = decoded.role === "superadmin" ? "superadmin" : decoded.role === "admin" || decoded.admin === true ? "admin" : "customer";
    if (role === "customer") {
      res.status(403).json({ error: "هذا الحساب ليس لديه صلاحية إدارة." });
      return null;
    }
    return { db: getFirestore(app), uid: decoded.uid, role, FieldValue, auth: getAuth(app) };
  } catch {
    res.status(401).json({ error: "تعذر التحقق من الجلسة. سجّل الدخول مجددًا." });
    return null;
  }
}

export function requireSuperAdmin(admin, res) {
  if (admin?.role === "superadmin") return true;
  res.status(403).json({ error: "هذه العملية متاحة لصاحب الصلاحية العليا فقط." });
  return false;
}

export function setPrivateHeaders(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
}
