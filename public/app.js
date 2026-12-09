import { isValidDeliveryAddress, isValidEgyptianFullName, normalizeEgyptianPhone } from "./customer-validation.js";
import { initializeApp } from "firebase/app";
import { getToken, initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";

const firebaseClientConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
let appCheck = null;
const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;
if (appCheckSiteKey && Object.values(firebaseClientConfig).every(Boolean)) {
  const firebaseApp = initializeApp(firebaseClientConfig);
  appCheck = initializeAppCheck(firebaseApp, { provider: new ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
}

const fallbackProducts = [
  { id: "demo-led-12w", code: "DEMO-LED-12", name: "لمبة LED موفرة 12 وات إضاءة بيضاء", category: "إضاءة LED", price: 45, salePrice: 45, kind: "bulb", tone: "blue", badge: "تخفيضات", photo: "29744511", inStock: true },
  { id: "demo-switch-double", code: "DEMO-SW-02", name: "مفتاح مزدوج مع فيشة أرضي موديل ثابت", category: "مفاتيح وأفياش", price: 95, salePrice: 95, kind: "switch", tone: "gray", badge: "تخفيضات", photo: "17828637", inStock: true },
  { id: "demo-copper-wire", code: "DEMO-CU-25", name: "سلك نحاس 2.5 مم لفة 100 متر", category: "كابلات وأسلاك", price: 1250, salePrice: 1250, kind: "strip", tone: "mint", badge: "تخفيضات", photo: "27862195", inStock: true },
  { id: "demo-breaker-32a", code: "DEMO-BR-32", name: "قاطع كهربائي 32 أمبير ثنائي القطب", category: "قواطع وحماية", price: 180, salePrice: 180, kind: "flood", tone: "gray", badge: "تخفيضات", photo: "34140996", inStock: true },
  { id: "demo-tool-kit", code: "DEMO-TOOLS", name: "طقم أدوات كهربائية أساسي", category: "أدوات كهربائية", price: 390, salePrice: 390, kind: "wall", tone: "blue", badge: "اختيار مميز", photo: "8259234", inStock: true },
  { id: "demo-fan", code: "DEMO-FAN", name: "مروحة تهوية حائط", category: "مراوح وتهوية", price: 720, salePrice: 720, kind: "desk", tone: "mint", badge: "الأكثر طلبًا", photo: "11577992", inStock: true },
  { id: "demo-socket", code: "DEMO-SOCKET", name: "فيشة كهرباء آمنة", category: "وصلات وشواحن", price: 65, salePrice: 65, kind: "switch", tone: "yellow", badge: "سعر تجريبي", photo: "15029042", inStock: true }
];
const isDevelopment = import.meta.env.DEV;
let products = isDevelopment ? [...fallbackProducts] : [];

const illustrations = {
  pendant: `<svg viewBox="0 0 260 190" aria-hidden="true"><path d="M130 0v50" class="wire"/><path d="M72 54h116l-24 48H96z" class="metal"/><path d="M94 101h72l-14 17h-44z" class="rim"/><path d="M102 119h56l-12 33h-32z" class="light"/><ellipse cx="130" cy="156" rx="58" ry="11" class="glow"/></svg>`,
  desk: `<svg viewBox="0 0 260 190" aria-hidden="true"><path d="M132 24v22" class="wire"/><path d="M132 45 98 91" class="metal-stroke"/><path d="M92 90c-21 11-30 22-28 35 18 11 42 13 65 4l5-17c-11-13-23-20-42-22z" class="metal"/><path d="M132 95v49" class="metal-stroke"/><path d="m132 143-28 22m28-22 28 22" class="metal-stroke"/><path d="M97 166h70" class="base"/><ellipse cx="105" cy="117" rx="31" ry="20" class="glow"/></svg>`,
  flood: `<svg viewBox="0 0 260 190" aria-hidden="true"><path d="M130 25v33" class="wire"/><path d="M77 58h106l-12 67H89z" class="metal"/><path d="M92 70h76v40H92z" class="glass"/><path d="M100 78h60v24h-60z" class="light"/><path d="M130 125v19m-25 2h50" class="metal-stroke"/><path d="m93 64-15-8m89 8 15-8" class="metal-stroke"/></svg>`,
  switch: `<svg viewBox="0 0 260 190" aria-hidden="true"><rect x="88" y="25" width="84" height="132" rx="20" class="metal"/><rect x="99" y="37" width="62" height="108" rx="14" class="glass"/><circle cx="130" cy="87" r="25" class="light"/><path d="M118 87h24m-12-12v24" class="metal-stroke"/><circle cx="130" cy="128" r="3" class="led"/></svg>`,
  bulb: `<svg viewBox="0 0 260 190" aria-hidden="true"><path d="M130 24c-33 0-55 23-55 53 0 22 13 37 27 49 7 6 10 13 10 20h36c0-8 4-15 11-21 14-12 26-27 26-48 0-30-22-53-55-53z" class="glass-bulb"/><path d="M112 146h36m-33 9h30m-25 9h20" class="metal-stroke"/><path d="M115 126h30" class="metal-stroke"/><path d="M130 4v12m-78 17 11 9m145-9-11 9" class="ray"/></svg>`,
  wall: `<svg viewBox="0 0 260 190" aria-hidden="true"><path d="M83 31v121" class="wire"/><path d="M83 84h35" class="metal-stroke"/><path d="M116 58c29-5 53 5 61 27-13 23-32 34-61 27z" class="metal"/><path d="M116 64c24-4 42 5 49 21-10 16-27 24-49 21z" class="light"/><path d="M116 84h-20" class="metal-stroke"/><circle cx="83" cy="31" r="6" class="base"/></svg>`,
  strip: `<svg viewBox="0 0 260 190" aria-hidden="true"><path d="M55 108c-8 20 12 42 38 44l85 5c19 1 31-10 31-25v-28c0-17-13-27-30-28l-87-5c-19-1-31 12-37 37z" class="metal"/><path d="M72 109c-2 10 5 18 15 18s18-6 19-16-5-18-16-18-17 6-18 16zm47 3c-1 10 6 18 16 18s18-6 18-16-6-18-16-18-17 6-18 16zm48 3c-1 10 6 18 16 18s17-6 17-16-6-18-16-18-17 6-17 16z" class="glass"/><path d="M209 116c16-4 23-14 34-28m-35 41c19 3 28 9 39 20" class="wire"/></svg>`,
  spot: `<svg viewBox="0 0 260 190" aria-hidden="true"><path d="M75 63c0-19 25-34 55-34s55 15 55 34l-12 56H87z" class="metal"/><ellipse cx="130" cy="64" rx="55" ry="26" class="rim"/><ellipse cx="130" cy="68" rx="37" ry="15" class="light"/><path d="M97 123h66m-55 10h44" class="metal-stroke"/><path d="M105 145h50" class="wire"/></svg>`
};

const productGrid = document.querySelector("#productGrid");
const emptyState = document.querySelector("#emptyState");
const searchInput = document.querySelector("#searchInput");
// Keep this empty unless the store confirms free shipping. SHIPPING_FEE=0 means the receipt says "الشحن: بدون رسوم".
const SHIPPING_NOTICE = "";
const OFFER_COUNTDOWN_END = "";
const normalizeArabic = (value) => String(value).toLocaleLowerCase("ar").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632));
const cart = new Map();
let activeFilter = "الكل";
let visibleProductLimit = 60;
let drawerStage = 1;
let orderConfirmed = false;
let orderSubmissionId = "";
const photoUrl = (id, width = 900) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}`;
function productPhoto(product, width = 900) {
  const kind = Object.hasOwn(illustrations, product.kind) ? product.kind : "bulb";
  const imageUrl = typeof product.image === "string" && /^https:\/\/(?:images\.pexels\.com\/photos\/\d+\/pexels-photo-\d+\.(?:jpeg|jpg|png|webp)|firebasestorage\.googleapis\.com\/v0\/b\/[A-Za-z0-9._-]+\/o\/products%2F[0-9a-f-]{36}\.(?:webp|jpe?g))(?:[?#]|$)/i.test(product.image) ? product.image : "";
  if (imageUrl) return `<img src="${escapeHtml(imageUrl)}" alt="صورة المنتج ${escapeHtml(product.name)}" loading="lazy" referrerpolicy="no-referrer" data-product-photo data-fallback-kind="${kind}">`;
  const imageId = /^\d+$/.test(String(product.photo)) ? product.photo : "";
  return imageId ? `<img src="${photoUrl(imageId, width)}" alt="صورة توضيحية لمنتج ${escapeHtml(product.name)}" loading="lazy" referrerpolicy="no-referrer" data-product-photo data-fallback-kind="${kind}">` : illustrations[kind];
}
document.addEventListener("error", (event) => {
  const image = event.target.closest?.("img[data-product-photo]");
  if (!image || image.dataset.fallback) return;
  image.dataset.fallback = "true";
  image.replaceWith(document.createRange().createContextualFragment(illustrations[image.dataset.fallbackKind]));
}, true);
function renderShowcase() {
  const host = document.querySelector("#productShowcase");
  host.hidden = products.length === 0;
  const cards = [...products, ...products].map((product, index) => {
    const duplicate = index >= products.length;
    return `<button class="showcase-card" type="button" data-showcase-add="${escapeHtml(product.id)}" aria-label="أضف ${escapeHtml(product.name)} للسلة" aria-hidden="${duplicate}" tabindex="${duplicate ? -1 : 0}" ${product.inStock === false ? "disabled" : ""}><span class="showcase-image">${productPhoto(product, 360)}</span><span class="showcase-copy"><b>${escapeHtml(product.name)}</b><small>${product.inStock === false ? "غير متوفر حاليًا" : `${Number(product.price).toLocaleString("en-US")} ج.م <i>＋</i>`}</small></span></button>`;
  }).join("");
  host.innerHTML = `<div class="showcase-heading"><div><small>اختيارات سمارت إلكتريك</small><b>لفّة سريعة على المنتجات</b></div><button type="button" id="toggleShowcase" aria-pressed="false">إيقاف الحركة</button></div><div class="showcase-viewport"><div class="showcase-track">${cards}</div></div>`;
  document.querySelector("#toggleShowcase").addEventListener("click", (event) => {
    const paused = host.classList.toggle("showcase-paused");
    event.currentTarget.setAttribute("aria-pressed", String(paused));
    event.currentTarget.textContent = paused ? "تشغيل الحركة" : "إيقاف الحركة";
  });
  host.onclick = (event) => {
    const button = event.target.closest("[data-showcase-add]");
    if (button) addToCart(button.dataset.showcaseAdd);
  };
}

function refreshCategoryFilters() {
  const host = document.querySelector("#filterPills");
  const all = host.querySelector('[data-filter="الكل"]');
  const categories = [...new Set(products.map((product) => product.category).filter(Boolean))];
  host.replaceChildren(all);
  for (const category of categories) {
    const button = document.createElement("button");
    button.className = "filter-pill";
    button.type = "button";
    button.dataset.filter = category;
    button.textContent = ({ "إضاءة داخلية": "إضاءة", "ديكور وإضاءة": "ديكور" })[category] || category;
    host.append(button);
  }
  const categoryHost = document.querySelector("#categoryGrid");
  const icons = ["⌕", "⌁", "⌂", "✦", "⌘", "▦", "◉"];
  categoryHost.innerHTML = categories.map((category, index) => {
    const count = products.filter((product) => product.category === category).length;
    return `<button class="category-card" type="button" data-category="${escapeHtml(category)}"><span class="category-number">${String(count).padStart(2, "0")}</span><span class="category-art" aria-hidden="true">${icons[index % icons.length]}</span><span class="category-info"><b>${escapeHtml(category)}</b><small>اكتشف منتجات القسم ←</small></span><span class="category-arrow" aria-hidden="true">↙</span></button>`;
  }).join("");
  if (activeFilter !== "الكل" && !categories.includes(activeFilter)) activeFilter = "الكل";
  host.querySelectorAll(".filter-pill").forEach((button) => button.classList.toggle("active", button.dataset.filter === activeFilter));
}

async function loadCatalog() {
  try {
    const incoming = [];
    let cursor = "";
    for (let page = 0; page < 5; page += 1) {
      const url = new URL("/api/products", window.location.origin);
      if (cursor) url.searchParams.set("cursor", cursor);
      const response = await fetch(url, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Catalog unavailable");
      const data = await response.json();
      if (!Array.isArray(data.products)) throw new Error("Invalid catalog response");
      incoming.push(...data.products);
      cursor = typeof data.nextCursor === "string" ? data.nextCursor : "";
      if (!cursor) break;
    }
    const validProducts = incoming.filter((product) => product && /^[A-Za-z0-9_-]{1,128}$/.test(product.id) && typeof product.name === "string" && product.name.length >= 2 && typeof product.category === "string" && Number.isFinite(product.price) && product.price > 0);
    const validIds = new Set(validProducts.map((product) => product.id));
    for (const id of cart.keys()) if (!validIds.has(id)) cart.delete(id);
    products = validProducts.map((product) => ({
      ...product,
      code: typeof product.code === "string" ? product.code : product.id,
      kind: Object.hasOwn(illustrations, product.kind) ? product.kind : "bulb",
      tone: /^[a-z]+$/.test(product.tone || "") ? product.tone : "gray",
      badge: typeof product.badge === "string" ? product.badge : "",
      image: typeof product.image === "string" ? product.image : "",
      inStock: product.inStock === true,
    }));
    visibleProductLimit = 60;
    refreshCategoryFilters();
    renderProducts();
    renderShowcase();
    updateCart();
    document.querySelector("#catalogNote").textContent = "المنتجات والأسعار المعروضة من كتالوج سمارت إلكتريك. الصور التوضيحية تظهر عند عدم وجود صورة مرفوعة.";
    renderAnnouncement();
  } catch {
    if (!isDevelopment) {
      products = [];
      refreshCategoryFilters();
      renderProducts();
      renderShowcase();
      updateCart();
      document.querySelector("#catalogNote").textContent = "الكتالوج غير متاح حاليًا. جرّب مرة أخرى لاحقًا أو تواصل مع المحل.";
    }
  }
}
function renderAnnouncement() {
  const shipping = document.querySelector("#shippingNotice");
  shipping.textContent = SHIPPING_NOTICE;
  shipping.hidden = !SHIPPING_NOTICE.trim();
  const countdown = document.querySelector("#offerCountdown");
  const end = Date.parse(OFFER_COUNTDOWN_END);
  countdown.hidden = !Number.isFinite(end) || end <= Date.now();
  if (!countdown.hidden) {
    const tick = () => {
      const left = Math.max(0, end - Date.now());
      const hours = Math.floor(left / 3600000);
      const minutes = Math.floor((left % 3600000) / 60000);
      const seconds = Math.floor((left % 60000) / 1000);
      countdown.textContent = `ينتهي العرض خلال ${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
      if (!left) countdown.hidden = true;
    };
    tick(); setInterval(tick, 1000);
  }
}

function renderProducts() {
  const term = normalizeArabic(searchInput.value.trim());
  let shown = products.filter((product) => {
    const matchesFilter = activeFilter === "الكل" || product.category === activeFilter;
    const matchesSearch = !term || normalizeArabic(`${product.name} ${product.category} ${product.code}`).includes(term);
    return matchesFilter && matchesSearch;
  });
  const sort = document.querySelector("#sortProducts")?.value;
  if (sort === "low") shown = [...shown].sort((a, b) => effectivePrice(a) - effectivePrice(b));
  if (sort === "high") shown = [...shown].sort((a, b) => effectivePrice(b) - effectivePrice(a));
  document.querySelector("#resultsCount").textContent = `عرض ${shown.length} منتج`;
  productGrid.innerHTML = shown.slice(0, visibleProductLimit).map((product, index) => `
    <article class="product-card" style="--card-delay:${index * 45}ms">
      <div class="product-picture tone-${product.tone}">
        <span class="product-badge ${Number(product.salePrice) > 0 && Number(product.salePrice) < Number(product.price) ? "discount-badge" : ""}">${escapeHtml(product.inStock === false ? "اتباع" : product.badge || "")}</span>
        <span class="sku">${escapeHtml(product.code)}</span>
        <div class="product-illustration product-photo">${productPhoto(product)}</div>
      </div>
      <div class="product-info">
        <div class="product-category">${escapeHtml(product.category)}</div>
        <h3>${escapeHtml(product.name)}</h3>
        <div class="product-prices">${Number(product.salePrice) > 0 && Number(product.salePrice) < Number(product.price) ? `<del>${Number(product.price).toLocaleString("en-US")} ج.م</del>` : ""}<span class="price">${effectivePrice(product).toLocaleString("en-US")} <small>ج.م</small></span></div>
        <div class="product-actions"><button class="add-product-button" data-add="${escapeHtml(product.id)}" ${product.inStock === false ? "disabled" : ""}>إضافة إلى السلة</button><button class="buy-now-button" data-buy="${escapeHtml(product.id)}" ${product.inStock === false ? "disabled" : ""}>شراء الآن</button></div>
      </div>
    </article>`).join("");
  emptyState.hidden = shown.length > 0;
  const showMore = document.querySelector("#showMoreProducts");
  showMore.hidden = shown.length <= visibleProductLimit;
  if (!showMore.hidden) showMore.textContent = `عرض ${Math.min(visibleProductLimit, shown.length)} من ${shown.length} — المزيد`;
}
function effectivePrice(product) { return Number(product.salePrice) > 0 && Number(product.salePrice) < Number(product.price) ? Number(product.salePrice) : Number(product.price); }

function setFilter(filter) {
  activeFilter = filter;
  visibleProductLimit = 60;
  document.querySelectorAll(".filter-pill").forEach((button) => button.classList.toggle("active", button.dataset.filter === filter));
  renderProducts();
}

function addToCart(id) {
  if (!products.some((item) => item.id === id && item.inStock !== false)) return;
  orderConfirmed = false;
  orderSubmissionId = "";
  if (drawerStage !== 1) setDrawerStage(1);
  const existing = cart.get(id) || 0;
  cart.set(id, existing + 1);
  updateCart();
  const product = products.find((item) => item.id === id);
  showToast(`اتضاف «${product.name}» للسلة`);
}

function updateCart() {
  const count = [...cart.values()].reduce((sum, qty) => sum + qty, 0);
  const total = [...cart.entries()].reduce((sum, [id, qty]) => sum + (products.find((item) => item.id === id)?.price || 0) * qty, 0);
  document.querySelector("#cartCount").textContent = count;
  const mobileCount = document.querySelector("#mobileCartCount");
  if (mobileCount) mobileCount.textContent = count;
  const drawerCount = document.querySelector("#drawerCount");
  if (drawerCount) drawerCount.textContent = `(${count})`;
  document.querySelector("#subtotalValue").textContent = `${total.toLocaleString("en-US")} ج.م`;
  document.querySelector("#cartEmpty").hidden = count > 0;
  document.querySelector("#drawerFoot").hidden = count === 0;
  document.querySelector("#cartItems").innerHTML = [...cart.entries()].map(([id, qty]) => {
    const product = products.find((item) => item.id === id);
    if (!product) return "";
    return `<div class="cart-item"><div class="cart-thumb tone-${escapeHtml(product.tone)}">${productPhoto(product, 220)}</div><div class="cart-item-info"><span>${escapeHtml(product.category)}</span><b>${escapeHtml(product.name)}</b><small>${Number(product.price).toLocaleString("en-US")} ج.م</small><div class="quantity-control"><button data-qty="${escapeHtml(id)}" data-change="-1" aria-label="قلل الكمية">−</button><span>${qty}</span><button data-qty="${escapeHtml(id)}" data-change="1" aria-label="زود الكمية">+</button></div></div><button class="remove-item" data-remove="${escapeHtml(id)}" aria-label="احذف المنتج">×</button></div>`;
  }).join("");
}

function showDrawer() {
  document.querySelector("#cartDrawer").classList.add("open");
  document.querySelector("#drawerBackdrop").classList.add("open");
  document.querySelector("#cartDrawer").setAttribute("aria-hidden", "false");
  document.body.classList.add("drawer-open");
}

function hideDrawer() {
  document.querySelector("#cartDrawer").classList.remove("open");
  document.querySelector("#drawerBackdrop").classList.remove("open");
  document.querySelector("#cartDrawer").setAttribute("aria-hidden", "true");
  document.body.classList.remove("drawer-open");
}

let toastTimer;
function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2400);
}

document.querySelector("#filterPills").addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (button) setFilter(button.dataset.filter);
});
document.querySelector("#categoryGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  setFilter(button.dataset.category);
  document.querySelector("#products").scrollIntoView({ behavior: "smooth" });
});
productGrid.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add]");
  if (addButton) addToCart(addButton.dataset.add);
  const buyButton = event.target.closest("[data-buy]");
  if (buyButton) {
    addToCart(buyButton.dataset.buy);
    showDrawer();
  }
});
document.querySelector("#sortProducts").addEventListener("change", renderProducts);
document.querySelector("#cartItems").addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-remove]");
  if (removeButton) cart.delete(removeButton.dataset.remove);
  const qtyButton = event.target.closest("[data-qty]");
  if (qtyButton) {
    const id = qtyButton.dataset.qty;
    const next = (cart.get(id) || 0) + Number(qtyButton.dataset.change);
    if (next <= 0) cart.delete(id); else cart.set(id, next);
  }
  updateCart();
});
searchInput.addEventListener("input", () => { visibleProductLimit = 60; renderProducts(); });
document.querySelector("#showMoreProducts").addEventListener("click", () => { visibleProductLimit += 60; renderProducts(); });
document.querySelector("#cartTrigger").addEventListener("click", showDrawer);
document.querySelector("#closeDrawer").addEventListener("click", hideDrawer);
document.querySelector("#drawerBackdrop").addEventListener("click", hideDrawer);
document.querySelector("#continueShopping").addEventListener("click", hideDrawer);
function setProgress(step) {
  document.querySelectorAll(".progress-step").forEach((item) => {
    const number = Number(item.dataset.progress);
    item.classList.toggle("active", number <= step);
    item.classList.toggle("current", number === step);
  });
}

function setDrawerStage(stage) {
  drawerStage = stage;
  const cartItems = document.querySelector("#cartItems");
  const cartEmpty = document.querySelector("#cartEmpty");
  const drawerFoot = document.querySelector("#drawerFoot");
  const checkoutPanel = document.querySelector("#checkoutPanel");
  const reviewPanel = document.querySelector("#reviewPanel");
  const receiptPanel = document.querySelector("#receiptPanel");
  cartItems.hidden = stage !== 1;
  cartEmpty.hidden = stage !== 1 || cart.size > 0;
  drawerFoot.hidden = stage !== 1 || cart.size === 0;
  checkoutPanel.hidden = stage !== 2;
  reviewPanel.hidden = stage !== 3;
  receiptPanel.hidden = stage !== 4;
  document.querySelector("#checkoutProgress").hidden = stage === 4;
  document.querySelector(".drawer-head h2").innerHTML = stage === 2 ? "بيانات الاستلام" : stage === 3 ? "راجع طلبك" : stage === 4 ? "تم تأكيد الطلب" : `سلة التسوق <span id="drawerCount">(${[...cart.values()].reduce((sum, qty) => sum + qty, 0)})</span>`;
  if (stage < 4) setProgress(stage);
}

document.querySelector("#checkoutPreview").addEventListener("click", () => setDrawerStage(2));
document.querySelector("#backToCart").addEventListener("click", () => setDrawerStage(1));
document.querySelector("#customerForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const nameField = form.elements.customerName;
  const phoneField = form.elements.customerPhone;
  const addressField = form.elements.customerAddress;
  nameField.value = nameField.value.trim();
  addressField.value = addressField.value.trim();
  phoneField.value = normalizeEgyptianPhone(phoneField.value);
  nameField.setCustomValidity(isValidEgyptianFullName(nameField.value) ? "" : "اكتب الاسم الكامل بحروف عربية أو إنجليزية، مثل أحمد محمد.");
  addressField.setCustomValidity(isValidDeliveryAddress(addressField.value) ? "" : "اكتب عنوانًا واضحًا: المحافظة والمنطقة والشارع ورقم العقار أو علامة مميزة.");
  phoneField.setCustomValidity(phoneField.value ? (normalizeEgyptianPhone(phoneField.value) ? "" : "اكتب رقم موبايل مصري صحيحًا، مثل +20 10 1234 5678.") : "اكتب رقم الموبايل من فضلك.");
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const order = [...cart.entries()].map(([id, qty]) => ({ product: products.find((item) => item.id === id), qty }));
  let total = order.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  const name = String(data.get("customerName")).trim();
  const phone = String(data.get("customerPhone")).trim();
  if (order.length === 0) { setDrawerStage(1); showToast("السلة فاضية؛ أضف منتجًا الأول"); return; }
  const address = String(data.get("customerAddress")).trim();
  const reviewPanel = document.querySelector("#reviewPanel");
  const renderReview = () => { reviewPanel.innerHTML = `
    <div class="review-intro"><span class="step-kicker">الخطوة ٢ من ٣</span><h3>راجع التفاصيل قبل التأكيد</h3></div>
    <div class="review-customer"><b>${escapeHtml(name)}</b><span>${escapeHtml(phone)}</span><small>${escapeHtml(address)}</small></div>
    <div class="review-lines">${order.map(({ product, qty }) => `<div class="review-line"><span><b>${escapeHtml(product.code)}</b> · ${escapeHtml(product.name)} <small>× ${qty}</small></span><strong>${(product.price * qty).toLocaleString("en-US")} ج.م</strong></div>`).join("")}</div>
    <div class="review-total"><span>المبلغ المطلوب من المندوب</span><b>${total.toLocaleString("en-US")} ج.م</b></div>
    <div class="cash-note"><span>✓</span><div><b>الدفع كاش عند الاستلام</b><small>لو سعر أي منتج اتغير، هنراجع السعر معاك قبل تسجيل الطلب.</small></div></div>
    <div class="form-actions"><button type="button" class="back-button" id="editCustomer">تعديل بياناتي</button><button type="button" class="button button-lime" id="confirmOrder">تأكيد الطلب <span>←</span></button></div>`; };
  const bindReviewActions = () => {
  document.querySelector("#editCustomer").addEventListener("click", () => {
    orderConfirmed = false;
    orderSubmissionId = "";
    setDrawerStage(2);
  });
  document.querySelector("#confirmOrder").addEventListener("click", async () => {
    if (orderConfirmed || cart.size === 0) return;
    orderConfirmed = true;
    const confirmButton = document.querySelector("#confirmOrder");
    confirmButton.disabled = true;
    try {
      if (!orderSubmissionId) orderSubmissionId = globalThis.crypto.randomUUID();
      const headers = { "Content-Type": "application/json" };
      if (appCheck) headers["X-Firebase-AppCheck"] = (await getToken(appCheck)).token;
      const response = await fetch("/api/order", {
        method: "POST",
        headers,
        body: JSON.stringify({
          submissionId: orderSubmissionId,
          customer: { name, phone, address },
          items: [...cart.entries()].map(([productId, quantity]) => ({
            productId,
            quantity,
            expectedUnitPrice: products.find((product) => product.id === productId).price,
          })),
        }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(result.error || "تعذر تأكيد الطلب. راجع بياناتك وحاول مرة أخرى.");
        error.priceUpdates = result.priceUpdates;
        throw error;
      }
      const savedOrder = result.order;
      const whatsappNumber = "201147917709";
      const whatsappLines = savedOrder.items.map((item) => `• ${item.code} - ${item.name} × ${item.quantity} = ${Number(item.lineTotal).toLocaleString("en-US")} ج.م`);
      const whatsappText = [
        "طلب جديد من متجر سمارت إلكتريك",
        `رقم الطلب: ${savedOrder.orderCode}`,
        `الاسم: ${name}`,
        `رقم الموبايل: ${phone}`,
        `العنوان: ${address}`,
        "المنتجات:",
        ...whatsappLines,
        `الإجمالي كاش عند الاستلام: ${Number(savedOrder.total).toLocaleString("en-US")} ج.م`,
      ].join("\n");
      const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`;
      document.querySelector("#receiptPanel").innerHTML = `
        <div class="receipt-success"><span>✓</span><small>تم تسجيل طلبك</small><h3>أهلًا يا ${escapeHtml(name.split(/\s+/)[0])}</h3><p>احتفظ بالإيصال على موبايلك أو خدله Screenshot.</p></div>
        <div class="receipt-paper"><div class="receipt-brand"><img src="assets/logo-mark.svg" alt="شعار سمارت إلكتريك"><b>سمارت إلكتريك</b><small>SMART ELECTRIC</small></div><div class="receipt-number"><span>رقم الطلب</span><b>${escapeHtml(savedOrder.orderCode)}</b></div>
        ${savedOrder.items.map((item) => `<div class="receipt-line"><span><b>${escapeHtml(item.code)}</b> · ${escapeHtml(item.name)} <small>× ${Number(item.quantity)}</small></span><strong>${Number(item.lineTotal).toLocaleString("en-US")} ج.م</strong></div>`).join("")}
        <div class="receipt-total"><span>المبلغ المطلوب من المندوب</span><b>${Number(savedOrder.total).toLocaleString("en-US")} ج.م</b></div><div class="receipt-cash">الدفع كاش عند الاستلام</div></div>
        <p class="prototype-disclaimer" role="status">تم تسجيل الطلب في لوحة المحل. اضغط الزر لفتح واتساب، ثم اضغط إرسال لإبلاغ المحل وتأكيد التجهيز.</p>
        <div class="receipt-actions"><button class="button button-lime" id="downloadReceipt" type="button">تحميل الإيصال</button><button class="button button-dark" id="printReceipt" type="button">طباعة / حفظ PDF</button></div>
        <a class="button receipt-whatsapp" href="${escapeHtml(whatsappUrl)}" target="_blank" rel="noopener noreferrer">إرسال الطلب على واتساب</a>
        <button class="button button-dark receipt-done" id="receiptDone">تمام</button>`;
      cart.clear();
      updateCart();
      setDrawerStage(4);
      document.querySelector("#customerForm").reset();
      reviewPanel.replaceChildren();
      orderSubmissionId = "";
      document.querySelector("#receiptDone").addEventListener("click", hideDrawer);
      document.querySelector("#printReceipt").addEventListener("click", () => window.print());
      document.querySelector("#downloadReceipt").addEventListener("click", async () => {
        const receipt = document.querySelector(".receipt-paper");
        const text = receipt.innerText;
        const escaped = (value) => value.replace(/[&<>\"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
        const lines = text.split("\n").map((line, index) => `<text x="540" y="${100 + index * 42}" text-anchor="end" class="line">${escaped(line)}</text>`).join("");
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${Math.max(540, 150 + text.split("\n").length * 42)}" viewBox="0 0 600 ${Math.max(540, 150 + text.split("\n").length * 42)}"><rect width="100%" height="100%" fill="#fffefa"/><rect x="20" y="20" width="560" height="calc(100% - 40px)" rx="12" fill="none" stroke="#ccd5c9" stroke-width="2"/><text x="300" y="65" text-anchor="middle" class="brand">سمارت إلكتريك · SMART ELECTRIC</text>${lines}<style>.brand{font:700 23px sans-serif;fill:#14272e}.line{font:18px sans-serif;fill:#14272e;direction:rtl;unicode-bidi:plaintext}</style></svg>`;
        const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
        const svgUrl = URL.createObjectURL(svgBlob);
        const image = new Image();
        image.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = 1200;
          canvas.height = Math.round(image.height * 2);
          const context = canvas.getContext("2d");
          context.scale(2, 2);
          context.drawImage(image, 0, 0);
          URL.revokeObjectURL(svgUrl);
          canvas.toBlob((blob) => {
            if (!blob) return showToast("تعذر تحميل الإيصال. استخدم الطباعة أو خد Screenshot.");
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `smart-electric-${savedOrder.orderCode}.png`;
            link.click();
            URL.revokeObjectURL(url);
          }, "image/png");
        };
        image.onerror = () => { URL.revokeObjectURL(svgUrl); showToast("تعذر تحميل الإيصال. استخدم الطباعة أو خد Screenshot."); };
        image.src = svgUrl;
      });
    } catch (error) {
      orderConfirmed = false;
      confirmButton.disabled = false;
      if (Array.isArray(error.priceUpdates) && error.priceUpdates.length) {
        for (const update of error.priceUpdates) {
          const product = products.find((item) => item.id === update.productId);
          if (product && Number.isFinite(update.unitPrice) && update.unitPrice >= 0) product.price = update.unitPrice;
        }
        total = order.reduce((sum, item) => sum + item.product.price * item.qty, 0);
        renderProducts();
        updateCart();
        renderReview();
        bindReviewActions();
        showToast("اتحدث سعر منتج. راجع المجموع الجديد وأكد الطلب مرة تانية.");
        return;
      }
      showToast(error.message || "تعذر تأكيد الطلب. حاول مرة أخرى.");
    }
  });
  };
  renderReview();
  setDrawerStage(3);
  bindReviewActions();
});
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}
document.querySelector("#nextProducts").addEventListener("click", () => document.querySelector("#productGrid").scrollIntoView({ behavior: "smooth", block: "center" }));
document.querySelector("#mobileMenu").addEventListener("click", () => document.querySelector(".main-nav").classList.toggle("mobile-open"));
document.querySelector("#mobileCart").addEventListener("click", () => document.querySelector("#cartTrigger").click());
document.querySelector("#mobileSearch").addEventListener("click", () => {
  document.querySelector("#products").scrollIntoView({ behavior: "smooth" });
  searchInput.focus({ preventScroll: true });
  searchInput.closest(".search-box").classList.add("search-active");
});
document.querySelectorAll(".main-nav a").forEach((link) => link.addEventListener("click", () => document.querySelector(".main-nav").classList.remove("mobile-open")));
document.addEventListener("keydown", (event) => { if (event.key === "Escape") hideDrawer(); });

renderProducts();
renderShowcase();
updateCart();
refreshCategoryFilters();
loadCatalog();
