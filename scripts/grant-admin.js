import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [identifier, role] = process.argv.slice(2);
const validIdentifier = identifier && (identifier.includes("@")
  ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)
  : /^[A-Za-z0-9_-]{1,128}$/.test(identifier));
if (!validIdentifier || !["customer", "admin", "superadmin"].includes(role)) {
  console.error("Usage: node scripts/grant-admin.js <firebase-auth-email-or-uid> <customer|admin|superadmin>");
  process.exit(2);
}
const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
initializeApp({ credential: raw ? cert(JSON.parse(raw)) : applicationDefault() });
const auth = getAuth(getApps()[0]);
const user = identifier.includes("@") ? await auth.getUserByEmail(identifier) : await auth.getUser(identifier);
await auth.setCustomUserClaims(user.uid, { ...(user.customClaims || {}), role, admin: role !== "customer" });
console.log("Account role updated. Ask this user to sign out and sign in again.");
