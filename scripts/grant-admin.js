import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [uid, value] = process.argv.slice(2);
if (!uid || !/^[A-Za-z0-9_-]{1,128}$/.test(uid) || !["true", "false"].includes(value)) {
  console.error("Usage: node scripts/grant-admin.js <firebase-auth-uid> <true|false>");
  process.exit(2);
}
const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
initializeApp({ credential: raw ? cert(JSON.parse(raw)) : applicationDefault() });
const auth = getAuth(getApps()[0]);
const user = await auth.getUser(uid);
await auth.setCustomUserClaims(uid, { ...(user.customClaims || {}), admin: value === "true" });
console.log(`Updated admin claim for ${uid}. Refresh the user's ID token.`);
