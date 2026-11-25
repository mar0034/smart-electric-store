import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { collection, getFirestore, limit, onSnapshot, orderBy, query, Timestamp, where } from "firebase/firestore";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
const loginPanel = document.querySelector("#login-panel");
const dashboard = document.querySelector("#dashboard");
const loginError = document.querySelector("#login-error");
const dashboardError = document.querySelector("#dashboard-error");
const signoutButton = document.querySelector("#signout");
let auth;
let db;
let stopListeners = [];
let callbackRefreshTimer;

function escapeText(value) { return String(value ?? ""); }
function money(value) {
  return `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(Number(value) || 0)} ج.م`;
}
function localDayRange(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const today = `${p.year}-${p.month}-${p.day}`;
  const utcDay = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + 1));
  const next = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(utcDay);
  const midnight = (dateString) => {
    const [year, month, day] = dateString.split("-").map(Number);
    const noon = new Date(Date.UTC(year, month - 1, day, 12));
    const zone = new Intl.DateTimeFormat("en", { timeZone: "Africa/Cairo", timeZoneName: "shortOffset" }).formatToParts(noon).find((part) => part.type === "timeZoneName")?.value || "GMT+2";
    const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(zone);
    const offset = match ? (match[1] === "+" ? 1 : -1) * (+match[2] * 60 + +(match[3] || 0)) : 120;
    return new Date(Date.UTC(year, month - 1, day) - offset * 60_000);
  };
  return [midnight(today), midnight(next)];
}
function showLogin() {
  stopListeners.forEach((stop) => stop());
  stopListeners = [];
  dashboard.classList.add("hidden"); loginPanel.classList.remove("hidden"); signoutButton.classList.add("hidden");
}
function showDashboard() { loginPanel.classList.add("hidden"); dashboard.classList.remove("hidden"); signoutButton.classList.remove("hidden"); }
function apiErrorMessage(body) { return body?.error || "حصلت مشكلة. حاول مرة تانية."; }
async function postAdmin(path, payload) {
  const user = auth.currentUser;
  if (!user) throw new Error("انتهت الجلسة. سجّل الدخول مرة تانية.");
  const token = await user.getIdToken();
  const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(payload), cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(apiErrorMessage(body));
  return body;
}
let orderRenderVersion = 0;
async function renderOrders(snap) {
  const target = document.querySelector("#orders");
  const renderVersion = ++orderRenderVersion;
  try {
    const { orders, callbackRequests = [] } = await postAdmin("/api/admin-orders", {});
    if (renderVersion !== orderRenderVersion) return;
    renderCallbackRequests(callbackRequests);
    if (!orders.length) { target.innerHTML = '<p class="empty">مفيش طلبات لحد دلوقتي.</p>'; return; }
    target.replaceChildren(...orders.map((order) => {
    const card = document.createElement("article"); card.className = "order-card";
    const top = document.createElement("div"); top.className = "order-top";
    const code = document.createElement("span"); code.className = "order-code"; code.textContent = `طلب ${escapeText(order.orderCode || order.id)}`;
    const customer = document.createElement("div"); customer.className = "order-customer order-meta";
    const customerName = document.createElement("b"); customerName.textContent = escapeText(order.customer?.name || "بيانات العميل غير متاحة");
    const customerPhone = document.createElement("span"); customerPhone.textContent = escapeText(order.customer?.phone || "");
    const customerAddress = document.createElement("span"); customerAddress.textContent = escapeText(order.customer?.address || "");
    customer.append(customerName, customerPhone, customerAddress);
    top.append(code, customer);
    const items = document.createElement("p"); items.className = "order-items";
    items.textContent = Array.isArray(order.items) ? order.items.map((item) => `${escapeText(item.code || item.productId)} · ${escapeText(item.name || item.productId)} × ${Number(item.quantity) || 0} — ${money(item.lineTotal)}`).join("\n") : "لا توجد تفاصيل منتجات";
    const bottom = document.createElement("div"); bottom.className = "order-bottom";
    const total = document.createElement("strong"); total.className = "order-total"; total.textContent = money(order.total);
    const noticeLabels = { customer_action_required: "في انتظار إرسال العميل على واتساب" };
    const notice = document.createElement("span"); notice.className = "order-meta"; notice.textContent = `واتساب: ${noticeLabels[order.whatsappNotification] || "غير معروف"}`;
    const select = document.createElement("select"); select.className = "status-select"; select.setAttribute("aria-label", `حالة الطلب ${order.orderCode || order.id}`);
    const labels = { new:"جديد", confirmed:"تم التأكيد", out_for_delivery:"خرج للتوصيل", delivered:"تم التسليم", cancelled:"ملغي" };
    for (const [value, label] of Object.entries(labels)) { const option = document.createElement("option"); option.value = value; option.textContent = label; select.append(option); }
    select.value = labels[order.status] ? order.status : "new";
    const oldStatus = select.value;
    select.addEventListener("change", async () => {
      select.disabled = true; dashboardError.textContent = "";
      try { await postAdmin("/api/order-status", { orderId: order.id, status: select.value }); }
      catch (error) { dashboardError.textContent = error.message; select.value = oldStatus; }
      finally { select.disabled = false; }
    });
    bottom.append(total, notice, select); card.append(top, items, bottom); return card;
    }));
  } catch (error) {
    if (renderVersion !== orderRenderVersion) return;
    dashboardError.textContent = error.message;
  }
}
function renderCallbackRequests(requests) {
  const target = document.querySelector("#callback-requests");
  if (!target) return;
  if (!requests.length) { target.innerHTML = '<p class="empty">مفيش طلبات اتصال من واتساب.</p>'; return; }
  target.replaceChildren(...requests.map((request) => {
    const card = document.createElement("article"); card.className = "order-card";
    const contact = request.contact || {};
    const top = document.createElement("div"); top.className = "order-top";
    const title = document.createElement("span"); title.className = "order-code"; title.textContent = "طلب اتصال من واتساب";
    const details = document.createElement("div"); details.className = "order-customer order-meta";
    const name = document.createElement("b"); name.textContent = escapeText(contact.name || "عميل");
    const phone = document.createElement("span"); phone.textContent = escapeText(contact.altPhone || contact.phone || "");
    const when = document.createElement("span"); when.textContent = request.createdAt ? new Date(request.createdAt).toLocaleString("ar-EG") : "";
    details.append(name, phone, when); top.append(title, details);
    const problem = document.createElement("p"); problem.className = "order-items"; problem.textContent = escapeText(contact.problem || "لم يذكر تفاصيل.");
    card.append(top, problem);
    if (contact.orderNumber) { const order = document.createElement("div"); order.className = "order-meta"; order.textContent = `رقم الطلب: ${escapeText(contact.orderNumber)}`; card.append(order); }
    return card;
  }));
}
function renderLowStock(snap) {
  const target = document.querySelector("#low-stock");
  const products = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => Number.isSafeInteger(p.stock) && p.stock <= (Number.isSafeInteger(p.lowStockThreshold) ? p.lowStockThreshold : 5));
  document.querySelector("#low-count").textContent = new Intl.NumberFormat("ar-EG").format(products.length);
  if (!products.length) { target.innerHTML = '<p class="empty">المخزون تمام حاليًا.</p>'; return; }
  target.replaceChildren(...products.map((product) => {
    const row = document.createElement("article"); row.className = "stock-row";
    const label = document.createElement("div");
    const name = document.createElement("div"); name.className = "stock-name"; name.textContent = escapeText(product.name || product.code || product.id);
    const detail = document.createElement("div"); detail.className = "stock-detail"; detail.textContent = `المتاح: ${product.stock}`; label.append(name, detail);
    const badge = document.createElement("span"); badge.className = "low-badge"; badge.textContent = "مخزون منخفض";
    const form = document.createElement("form"); form.className = "threshold";
    const input = document.createElement("input"); input.type = "number"; input.min = "0"; input.max = "100000"; input.step = "1"; input.required = true; input.value = Number.isSafeInteger(product.lowStockThreshold) ? product.lowStockThreshold : 5; input.setAttribute("aria-label", `حد التنبيه للمنتج ${name.textContent}`);
    const save = document.createElement("button"); save.className = "save-threshold"; save.textContent = "حفظ الحد";
    form.append(input, save); form.addEventListener("submit", async (event) => { event.preventDefault(); save.disabled = true; dashboardError.textContent = ""; try { await postAdmin("/api/product-threshold", { productId: product.id, lowStockThreshold: Number(input.value) }); } catch (error) { dashboardError.textContent = error.message; } finally { save.disabled = false; } });
    row.append(label, badge, form); return row;
  }));
}
function startListeners() {
  stopListeners.forEach((stop) => stop()); stopListeners = [];
  clearInterval(callbackRefreshTimer);
  document.querySelector("#connection").textContent = "متصل — تحديث مباشر";
  stopListeners.push(onSnapshot(query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(100)), renderOrders, (error) => { dashboardError.textContent = `تعذر تحميل الطلبات: ${error.message}`; }));
  callbackRefreshTimer = setInterval(async () => {
    try { const { callbackRequests = [] } = await postAdmin("/api/admin-orders", {}); renderCallbackRequests(callbackRequests); }
    catch (error) { dashboardError.textContent = error.message; }
  }, 60_000);
  const [start, end] = localDayRange();
  stopListeners.push(onSnapshot(query(collection(db, "orders"), where("createdAt", ">=", Timestamp.fromDate(start)), where("createdAt", "<", Timestamp.fromDate(end))), (snap) => {
    const valid = snap.docs.map((d) => d.data()).filter((order) => order.status !== "cancelled");
    document.querySelector("#today-count").textContent = new Intl.NumberFormat("ar-EG").format(snap.size);
    document.querySelector("#today-sales").textContent = money(valid.reduce((sum, order) => sum + (Number(order.total) || 0), 0));
  }, (error) => { dashboardError.textContent = `تعذر تحميل إحصائيات اليوم: ${error.message}`; }));
  stopListeners.push(onSnapshot(query(collection(db, "products"), limit(1000)), renderLowStock, (error) => { dashboardError.textContent = `تعذر تحميل المخزون: ${error.message}`; }));
}

if (Object.values(config).some((value) => !value)) {
  loginError.textContent = "إعداد Firebase غير مكتمل. انسخ .env.example إلى .env.local وأضف بيانات مشروعك.";
} else {
  const app = initializeApp(config); auth = getAuth(app); db = getFirestore(app);
  document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault(); loginError.textContent = "";
    const data = new FormData(event.currentTarget);
    try { await signInWithEmailAndPassword(auth, String(data.get("email")), String(data.get("password"))); }
    catch { loginError.textContent = "تعذر تسجيل الدخول. راجع البريد وكلمة المرور."; }
  });
  onAuthStateChanged(auth, async (user) => {
    if (!user) { showLogin(); return; }
    try {
      const token = await user.getIdTokenResult(true);
      if (token.claims.admin !== true) { await signOut(auth); showLogin(); loginError.textContent = "هذا الحساب غير مفعّل كمدير للمتجر."; return; }
      showDashboard(); startListeners();
    } catch { showLogin(); loginError.textContent = "تعذر التحقق من صلاحية الحساب."; }
  });
  signoutButton.addEventListener("click", () => signOut(auth));
  document.querySelector("#refresh").addEventListener("click", () => startListeners());
}
