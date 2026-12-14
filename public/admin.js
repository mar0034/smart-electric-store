import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { collection, getFirestore, limit, onSnapshot, orderBy, query, Timestamp, where } from "firebase/firestore";
import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
};
const loginPanel = document.querySelector("#login-panel");
const dashboard = document.querySelector("#dashboard");
const loginError = document.querySelector("#login-error");
const dashboardError = document.querySelector("#dashboard-error");
const signoutButton = document.querySelector("#signout");
let auth;
let db;
let storage;
let stopListeners = [];
let callbackRefreshTimer;
let currentRole = "customer";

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
    const invoiceNumber = document.createElement("span"); invoiceNumber.className = "order-meta"; invoiceNumber.textContent = `الفاتورة: ${escapeText(order.invoiceNo || "طلب قديم")}`;
    const customer = document.createElement("div"); customer.className = "order-customer order-meta";
    const customerName = document.createElement("b"); customerName.textContent = escapeText(order.customer?.name || "بيانات العميل غير متاحة");
    const customerPhone = document.createElement("span"); customerPhone.textContent = escapeText(order.customer?.phone || "");
    const customerAddress = document.createElement("span"); customerAddress.textContent = escapeText(order.customer?.address || "");
    customer.append(customerName, customerPhone, customerAddress);
    const identity = document.createElement("div"); identity.className = "order-identity"; identity.append(code, invoiceNumber);
    top.append(identity, customer);
    const items = document.createElement("p"); items.className = "order-items";
    items.textContent = Array.isArray(order.items) ? order.items.map((item) => `${escapeText(item.code || item.productId)} · ${escapeText(item.name || item.productId)} × ${Number(item.quantity) || 0} — ${money(item.lineTotal)}`).join("\n") : "لا توجد تفاصيل منتجات";
    const timeline = document.createElement("p"); timeline.className = "order-timeline order-meta";
    const timeLabel = (label, value) => `${label}: ${value ? new Date(value).toLocaleString("ar-EG") : "—"}`;
    timeline.textContent = [timeLabel("وقت الطلب", order.createdAt), timeLabel("وقت التأكيد", order.confirmedAt), timeLabel("وقت الخروج", order.shippedAt), timeLabel("وقت التسليم", order.deliveredAt)].join(" · ");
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
      let reason = "";
      if (select.value === "cancelled") {
        reason = window.prompt("اكتب سبب إلغاء الطلب:") || "";
        if (reason.trim().length < 3) { dashboardError.textContent = "ألغيت تغيير الحالة. سبب الإلغاء مطلوب."; select.value = oldStatus; return; }
      }
      select.disabled = true; dashboardError.textContent = "";
      try { await postAdmin("/api/order-status", { orderId: order.id, status: select.value, reason }); }
      catch (error) { dashboardError.textContent = error.message; select.value = oldStatus; }
      finally { select.disabled = false; }
    });
    bottom.append(total, notice, select);
    if (order.cancellationReason) { const cancellation = document.createElement("p"); cancellation.className = "order-meta"; cancellation.textContent = `سبب الإلغاء: ${order.cancellationReason}`; card.append(cancellation); }
    const pointsForm = document.createElement("form"); pointsForm.className = "invoice-points";
    const pointsTitle = document.createElement("b"); pointsTitle.textContent = "النقاط لهذه الفاتورة (تحديد يدوي)";
    const pointsInputLabel = document.createElement("label"); pointsInputLabel.textContent = "عدد النقاط";
    const pointsInput = document.createElement("input"); pointsInput.name = "pointsAwarded"; pointsInput.type = "number"; pointsInput.min = "0"; pointsInput.max = "1000000"; pointsInput.step = "1"; pointsInput.required = true; pointsInput.value = String(order.pointsAwarded || 0); pointsInput.inputMode = "numeric";
    pointsInputLabel.append(pointsInput);
    const valueLabel = document.createElement("label"); valueLabel.textContent = "قيمتها بالجنيه";
    const valueInput = document.createElement("input"); valueInput.name = "pointsValueEgp"; valueInput.type = "number"; valueInput.min = "0"; valueInput.max = "10000000"; valueInput.step = "0.01"; valueInput.required = true; valueInput.value = String(order.pointsValueEgp || 0); valueInput.inputMode = "decimal";
    valueLabel.append(valueInput);
    const reasonLabel = document.createElement("label"); reasonLabel.textContent = "سبب التعديل";
    const reasonInput = document.createElement("input"); reasonInput.name = "reason"; reasonInput.minLength = 3; reasonInput.maxLength = 240; reasonInput.required = true; reasonInput.value = order.pointsReason || ""; reasonInput.placeholder = "سبب تسجيل أو تعديل النقاط";
    reasonLabel.append(reasonInput);
    const pointsSave = document.createElement("button"); pointsSave.type = "submit"; pointsSave.className = "quiet"; pointsSave.textContent = "حفظ النقاط";
    pointsForm.append(pointsTitle, pointsInputLabel, valueLabel, reasonLabel, pointsSave);
    pointsForm.addEventListener("submit", async (event) => {
      event.preventDefault(); pointsSave.disabled = true;
      try {
        await postAdmin("/api/admin-invoice", { action: "setPoints", orderId: order.id, pointsAwarded: Number(pointsInput.value), pointsValueEgp: Number(valueInput.value), reason: reasonInput.value.trim() });
        dashboardError.textContent = "تم حفظ النقاط وسجل التعديل.";
      } catch (error) { dashboardError.textContent = error.message; }
      finally { pointsSave.disabled = false; }
    });
    card.append(top, items, timeline, bottom, pointsForm); return card;
    }));
  } catch (error) {
    if (renderVersion !== orderRenderVersion) return;
    dashboardError.textContent = error.message;
  }
}

async function loadUsers() {
  const list = document.querySelector("#users");
  const error = document.querySelector("#user-management-error");
  if (!list) return;
  error.textContent = "";
  try {
    const { users, truncated } = await postAdmin("/api/admin-users", { action: "list" });
    const cards = users.map((user) => {
      const row = document.createElement("article"); row.className = "user-row";
      const details = document.createElement("div"); details.className = "user-details";
      const name = document.createElement("b"); name.textContent = user.displayName || "حساب بلا اسم";
      const email = document.createElement("span"); email.textContent = user.email;
      const activity = document.createElement("small"); activity.textContent = user.lastSignInAt ? `آخر دخول: ${new Date(user.lastSignInAt).toLocaleString("ar-EG")}` : "لم يسجل الدخول بعد";
      details.append(name, email, activity);
      const controls = document.createElement("div"); controls.className = "user-controls";
      const role = document.createElement("select"); role.setAttribute("aria-label", `صلاحية ${user.email}`);
      for (const [value, label] of [["customer", "عميل"], ["admin", "أدمن"], ["superadmin", "سوبر أدمن"]]) { const option = document.createElement("option"); option.value = value; option.textContent = label; role.append(option); }
      role.value = user.role;
      role.addEventListener("change", async () => {
        role.disabled = true;
        try { await postAdmin("/api/admin-users", { action: "setRole", uid: user.uid, role: role.value }); }
        catch (err) { error.textContent = err.message; role.value = user.role; }
        finally { role.disabled = false; }
      });
      const disable = document.createElement("button"); disable.type = "button"; disable.className = "quiet"; disable.textContent = user.disabled ? "إعادة تفعيل" : "إيقاف الحساب";
      disable.addEventListener("click", async () => {
        disable.disabled = true;
        try { await postAdmin("/api/admin-users", { action: "setDisabled", uid: user.uid, disabled: !user.disabled }); await loadUsers(); }
        catch (err) { error.textContent = err.message; }
        finally { disable.disabled = false; }
      });
      controls.append(role, disable); row.append(details, controls);
      if (user.disabled) row.classList.add("user-disabled");
      return row;
    });
    if (truncated) { const note = document.createElement("p"); note.className = "muted"; note.textContent = "تُعرض أول 1000 حساب فقط."; cards.push(note); }
    list.replaceChildren(...cards);
    if (!users.length) list.innerHTML = '<p class="empty">لا توجد حسابات.</p>';
  } catch (err) { error.textContent = err.message; }
}

function setupUserManagement() {
  const panel = document.querySelector("#user-management");
  if (!panel || panel.dataset.initialized === "true") return;
  panel.dataset.initialized = "true";
  panel.classList.remove("hidden");
  document.querySelector("#refresh-users").addEventListener("click", loadUsers);
  document.querySelector("#invite-user-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const result = document.querySelector("#invite-user-result");
    const error = document.querySelector("#user-management-error");
    result.replaceChildren(); error.textContent = "";
    const button = form.querySelector("button[type=submit]"); button.disabled = true;
    try {
      const response = await postAdmin("/api/admin-users", { action: "invite", displayName: form.elements.displayName.value, email: form.elements.email.value });
      const text = document.createElement("span"); text.textContent = "اتعمل الحساب. رابط إعداد كلمة المرور: ";
      const link = document.createElement("a"); link.textContent = "فتح الرابط";
      const safeUrl = new URL(response.passwordSetupLink);
      if (safeUrl.protocol !== "https:") throw new Error("رابط إعداد كلمة المرور غير صالح.");
      link.href = safeUrl.href; link.target = "_blank"; link.rel = "noopener noreferrer";
      result.append(text, link); form.reset(); await loadUsers();
    } catch (err) { error.textContent = err.message; }
    finally { button.disabled = false; }
  });
  loadUsers();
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
  const products = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.isActive !== false && Number.isSafeInteger(p.stock) && p.stock <= (Number.isSafeInteger(p.lowStockThreshold) ? p.lowStockThreshold : 5));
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
let editingProduct = null;
let previewObjectUrl = "";

async function compressProductImage(file) {
  const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!acceptedTypes.has(file.type) || file.size <= 0 || file.size > 12 * 1024 * 1024) throw new Error("اختار صورة JPEG أو PNG أو WebP لا يتجاوز حجمها 12 ميجابايت قبل الضغط.");
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error("تعذر قراءة الصورة. جرّب صورة بصيغة تانية."); }
  if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 20_000_000) {
    bitmap.close();
    throw new Error("أبعاد الصورة كبيرة جدًا.");
  }
  let scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  let result = null;
  for (let pass = 0; pass < 8 && !result; pass += 1) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) break;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.74, 0.64, 0.54]) {
      const webp = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (!webp) break;
      const blob = webp.type === "image/webp" ? webp : await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= 300 * 1024 && ["image/webp", "image/jpeg"].includes(blob.type)) { result = blob; break; }
    }
    scale *= 0.82;
  }
  bitmap.close();
  if (!result) throw new Error("الصورة لم تصل لأقل من 300 كيلوبايت. جرّب صورة أصغر.");
  return result;
}

function makeProductPlaceholder() {
  const placeholder = document.createElement("div");
  placeholder.className = "admin-product-placeholder";
  placeholder.textContent = "بدون صورة";
  return placeholder;
}

function renderAdminProducts(products) {
  const target = document.querySelector("#admin-products");
  if (!products.length) { target.innerHTML = '<p class="empty">مفيش منتجات مسجلة لحد دلوقتي.</p>'; return; }
  target.replaceChildren(...products.map((product) => {
    const card = document.createElement("article"); card.className = "admin-product";
    if (product.image) {
      const image = document.createElement("img"); image.src = product.image; image.alt = `صورة ${product.name}`; image.loading = "lazy"; image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.replaceWith(makeProductPlaceholder()), { once: true });
      card.append(image);
    } else card.append(makeProductPlaceholder());
    const details = document.createElement("div"); details.className = "admin-product-info";
    const name = document.createElement("b"); name.textContent = product.name;
    const summary = document.createElement("span"); summary.textContent = `${product.code} · ${product.category} · ${money(product.price)} · المخزون: ${product.stock}`;
    const state = document.createElement("span"); state.className = `product-state${product.isActive ? "" : " inactive"}`; state.textContent = product.isActive ? "ظاهر في المتجر" : "مخفي";
    details.append(name, summary, state);
    const actions = document.createElement("div"); actions.className = "admin-product-actions";
    const edit = document.createElement("button"); edit.type = "button"; edit.textContent = "تعديل"; edit.addEventListener("click", () => openProductEditor(product));
    const toggle = document.createElement("button"); toggle.type = "button"; toggle.textContent = product.isActive ? "إخفاء" : "إظهار";
    toggle.addEventListener("click", async () => {
      toggle.disabled = true; dashboardError.textContent = "";
      try { await postAdmin("/api/admin-products", { action: "setActive", id: product.id, isActive: !product.isActive }); await loadAdminProducts(); }
      catch (error) { dashboardError.textContent = error.message; }
      finally { toggle.disabled = false; }
    });
    actions.append(edit, toggle); card.append(details, actions); return card;
  }));
}

async function loadAdminProducts() {
  try {
    const result = await postAdmin("/api/admin-products", { action: "list" });
    renderAdminProducts(Array.isArray(result.products) ? result.products : []);
    return true;
  } catch (error) {
    document.querySelector("#admin-products").innerHTML = '<p class="empty">تعذر تحميل المنتجات. حاول إعادة تحميل الصفحة.</p>';
    dashboardError.textContent = error.message;
    return false;
  }
}

function openProductEditor(product = null) {
  const form = document.querySelector("#product-form");
  const preview = document.querySelector("#product-image-preview");
  form.reset(); editingProduct = product;
  document.querySelector("#product-form-title").textContent = product ? "تعديل المنتج" : "إضافة منتج جديد";
  document.querySelector("#product-form-error").textContent = "";
  document.querySelector("#product-form-status").textContent = "";
  form.elements.name.value = product?.name || "";
  form.elements.code.value = product?.code || "";
  form.elements.category.value = product?.category || "";
  form.elements.description.value = product?.description || "";
  form.elements.price.value = product?.price ?? "";
  form.elements.stock.value = product?.stock ?? "";
  form.elements.isActive.checked = product?.isActive !== false;
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = "";
  if (product?.image) { preview.src = product.image; preview.hidden = false; }
  else { preview.removeAttribute("src"); preview.hidden = true; }
  form.classList.remove("hidden"); form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeProductEditor() {
  const form = document.querySelector("#product-form");
  const preview = document.querySelector("#product-image-preview");
  form.reset(); form.classList.add("hidden"); editingProduct = null;
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = ""; preview.removeAttribute("src"); preview.hidden = true;
}

function setupProductEditor() {
  const form = document.querySelector("#product-form");
  const fileInput = form.elements.image;
  const preview = document.querySelector("#product-image-preview");
  const error = document.querySelector("#product-form-error");
  const status = document.querySelector("#product-form-status");
  document.querySelector("#new-product").addEventListener("click", () => openProductEditor());
  document.querySelector("#cancel-product").addEventListener("click", closeProductEditor);
  fileInput.addEventListener("change", () => {
    error.textContent = ""; status.textContent = "";
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = "";
    const file = fileInput.files?.[0];
    if (!file) { preview.removeAttribute("src"); preview.hidden = true; return; }
    if (!storage) { error.textContent = "رفع الصور يحتاج إعداد Firebase Storage وربط الفوترة للمشروع."; fileInput.value = ""; return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) {
      error.textContent = "اختار صورة JPEG أو PNG أو WebP لا يتجاوز حجمها 12 ميجابايت قبل الضغط."; fileInput.value = ""; preview.hidden = true; return;
    }
    previewObjectUrl = URL.createObjectURL(file); preview.src = previewObjectUrl; preview.hidden = false;
    status.textContent = "الصورة هتتضغط قبل رفعها.";
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); error.textContent = ""; status.textContent = "";
    const save = document.querySelector("#save-product"); save.disabled = true;
    try {
      let image = editingProduct?.image || "";
      const file = fileInput.files?.[0];
      if (file) {
        if (!storage) throw new Error("رفع الصور يحتاج إعداد Firebase Storage وربط الفوترة للمشروع.");
        status.textContent = "جارٍ ضغط الصورة ورفعها…";
        const compressed = await compressProductImage(file);
        const extension = compressed.type === "image/webp" ? "webp" : "jpg";
        const uploaded = await uploadBytes(ref(storage, `products/${crypto.randomUUID()}.${extension}`), compressed, { contentType: compressed.type, cacheControl: "public,max-age=31536000,immutable" });
        image = await getDownloadURL(uploaded.ref);
      }
      const product = {
        name: form.elements.name.value,
        code: form.elements.code.value,
        category: form.elements.category.value,
        description: form.elements.description.value,
        price: Number(form.elements.price.value),
        stock: Number(form.elements.stock.value),
        image,
        isActive: form.elements.isActive.checked,
      };
      const payload = { action: "save", product };
      if (editingProduct) payload.id = editingProduct.id;
      await postAdmin("/api/admin-products", payload);
      closeProductEditor();
      await loadAdminProducts();
      dashboardError.textContent = "";
      startListeners();
    } catch (err) { error.textContent = err.message || "تعذر حفظ المنتج. حاول مرة تانية."; }
    finally { save.disabled = false; }
  });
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
  loadAdminProducts();
  const [start, end] = localDayRange();
  stopListeners.push(onSnapshot(query(collection(db, "orders"), where("createdAt", ">=", Timestamp.fromDate(start)), where("createdAt", "<", Timestamp.fromDate(end))), (snap) => {
    const valid = snap.docs.map((d) => d.data()).filter((order) => order.status !== "cancelled");
    document.querySelector("#today-count").textContent = new Intl.NumberFormat("ar-EG").format(snap.size);
    document.querySelector("#today-sales").textContent = money(valid.reduce((sum, order) => sum + (Number(order.total) || 0), 0));
  }, (error) => { dashboardError.textContent = `تعذر تحميل إحصائيات اليوم: ${error.message}`; }));
  stopListeners.push(onSnapshot(query(collection(db, "products"), limit(1000)), renderLowStock, (error) => { dashboardError.textContent = `تعذر تحميل المخزون: ${error.message}`; }));
}

if (Object.entries(config).some(([key, value]) => key !== "storageBucket" && !value)) {
  loginError.textContent = "إعداد Firebase غير مكتمل. انسخ .env.example إلى .env.local وأضف بيانات مشروعك.";
} else {
  const app = initializeApp(config); auth = getAuth(app); db = getFirestore(app);
  storage = config.storageBucket ? getStorage(app) : null;
  document.querySelector("#storage-notice").textContent = storage
    ? "الصور بتتضغط قبل الرفع، والحد النهائي 300 كيلوبايت. الصور القديمة لا تُحذف تلقائيًا."
    : "إدارة المنتجات تعمل بدون صور. رفع الصور يحتاج إعداد Storage في Firebase وربط خطة فوترة؛ لا تفعّلها قبل مراجعة التكلفة.";
  setupProductEditor();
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
      currentRole = token.claims.role === "superadmin" ? "superadmin" : token.claims.role === "admin" || token.claims.admin === true ? "admin" : "customer";
      if (currentRole === "customer") { await signOut(auth); showLogin(); loginError.textContent = "هذا الحساب غير مفعّل كمدير للمتجر."; return; }
      showDashboard(); startListeners();
      if (currentRole === "superadmin") setupUserManagement();
    } catch { showLogin(); loginError.textContent = "تعذر التحقق من صلاحية الحساب."; }
  });
  signoutButton.addEventListener("click", () => signOut(auth));
  document.querySelector("#refresh").addEventListener("click", () => startListeners());
}
