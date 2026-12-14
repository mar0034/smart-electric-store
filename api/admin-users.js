import { requireAdmin, requireSuperAdmin, setPrivateHeaders } from "../lib/admin-auth.js";

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default async function handler(req, res) {
  setPrivateHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  if (!requireSuperAdmin(admin, res)) return;
  const body = req.body || {};
  try {
    if (body.action === "list") {
      const result = await admin.auth.listUsers(1000);
      const users = result.users.map((user) => ({
        uid: user.uid,
        email: user.email || "",
        displayName: user.displayName || "",
        disabled: user.disabled,
        role: user.customClaims?.role === "superadmin" ? "superadmin" : user.customClaims?.role === "admin" || user.customClaims?.admin === true ? "admin" : "customer",
        createdAt: user.metadata.creationTime || null,
        lastSignInAt: user.metadata.lastSignInTime || null,
      }));
      return res.status(200).json({ users, truncated: result.pageToken != null });
    }

    if (body.action === "invite") {
      const email = String(body.email || "").trim().toLowerCase();
      const displayName = String(body.displayName || "").trim().replace(/\s+/g, " ");
      if (!validEmail(email) || displayName.length < 3 || displayName.length > 80 || /[\u0000-\u001f\u007f]/.test(displayName)) {
        return res.status(400).json({ error: "اكتب بريدًا صحيحًا واسمًا واضحًا." });
      }
      let user;
      try { user = await admin.auth.getUserByEmail(email); }
      catch (error) { if (error.code !== "auth/user-not-found") throw error; }
      if (user) return res.status(409).json({ error: "البريد مسجل بالفعل. غيّر صلاحية الحساب من القائمة." });
      user = await admin.auth.createUser({ email, displayName, disabled: false, emailVerified: false });
      await admin.auth.setCustomUserClaims(user.uid, { role: "customer", admin: false });
      const passwordSetupLink = await admin.auth.generatePasswordResetLink(email);
      await admin.db.collection("admin_audit").add({ actorUid: admin.uid, action: "invite_user", targetUid: user.uid, createdAt: admin.FieldValue.serverTimestamp() });
      return res.status(201).json({ ok: true, email, passwordSetupLink });
    }

    if (body.action === "setRole") {
      const { uid, role } = body;
      if (typeof uid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(uid) || !["customer", "admin", "superadmin"].includes(role)) {
        return res.status(400).json({ error: "بيانات الحساب أو الصلاحية غير صالحة." });
      }
      if (uid === admin.uid) return res.status(409).json({ error: "لا يمكن تغيير صلاحيتك من جلستك الحالية." });
      const target = await admin.auth.getUser(uid);
      if (target.disabled && role !== "customer") return res.status(409).json({ error: "فعّل الحساب أولًا قبل منحه صلاحية." });
      if (target.customClaims?.role === "superadmin" && role !== "superadmin") {
        const all = await admin.auth.listUsers(1000);
        const activeSuperAdmins = all.users.filter((item) => !item.disabled && item.customClaims?.role === "superadmin");
        if (activeSuperAdmins.length < 2) return res.status(409).json({ error: "لا يمكن إزالة آخر سوبر أدمن." });
      }
      await admin.auth.setCustomUserClaims(uid, { ...(target.customClaims || {}), role, admin: role !== "customer" });
      await admin.db.collection("admin_audit").add({ actorUid: admin.uid, action: "set_role", targetUid: uid, role, createdAt: admin.FieldValue.serverTimestamp() });
      return res.status(200).json({ ok: true });
    }

    if (body.action === "setDisabled") {
      const { uid, disabled } = body;
      if (typeof uid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(uid) || typeof disabled !== "boolean" || uid === admin.uid) {
        return res.status(400).json({ error: "بيانات الحساب غير صالحة." });
      }
      const target = await admin.auth.getUser(uid);
      if (disabled && target.customClaims?.role === "superadmin") {
        const all = await admin.auth.listUsers(1000);
        const activeSuperAdmins = all.users.filter((item) => !item.disabled && item.customClaims?.role === "superadmin");
        if (activeSuperAdmins.length < 2) return res.status(409).json({ error: "لا يمكن إيقاف آخر سوبر أدمن." });
      }
      await admin.auth.updateUser(uid, { disabled });
      await admin.db.collection("admin_audit").add({ actorUid: admin.uid, action: disabled ? "disable_user" : "enable_user", targetUid: uid, createdAt: admin.FieldValue.serverTimestamp() });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "العملية غير معروفة." });
  } catch (error) {
    if (error?.code === "auth/user-not-found") return res.status(404).json({ error: "الحساب غير موجود." });
    return res.status(503).json({ error: "تعذر إكمال إدارة الحسابات." });
  }
}
