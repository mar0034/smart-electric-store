// بوت واتساب سمارت إلكتريك — Cloudflare Worker
// يستقبل رسايل واتساب من Meta Cloud API، يشغّل سكريبت المحادثة V1،
// ويجاوب على أسئلة المنتجات من Firestore بتاع المتجر.
//
// Env vars (تتظبط في Cloudflare — القيم السرية بـ wrangler secret أو من لوحة التحكم):
//   WHATSAPP_TOKEN      توكن الوصول من Meta (سرّي)
//   META_APP_SECRET     App Secret بتاع تطبيق ميتا (سرّي) — لو فاضي، التحقق من التوقيع متعطل (للتجربة بس)
//   VERIFY_TOKEN        كلمة سر بتخترعها انت للتحقق من الويب هوك (سرّي)
//   PHONE_NUMBER_ID     ID رقم التليفون من صفحة API Setup في ميتا (مش سرّي)
//   GRAPH_API_VERSION   نسخة الـ API (افتراضي v23.0 — طابق اللي ظاهر في لوحة ميتا)
//   SHOW_PRICES         "true" لو عايز البوت يقول الأسعار من الكتالوج (افتراضي مقفول لحد ما الكتالوج يتأكد)
//   PRODUCTS_API_URL    رابط كتالوج Vercel العام: https://<store>/api/products
//   CALLBACK_API_URL    رابط حفظ طلب الاتصال: https://<store>/api/bot-callback
//   BOT_CALLBACK_SECRET سر مشترك قوي، متطابق مع Vercel env، ولا يُرسل للعميل
//   STATE_KEY_SECRET    سر منفصل لتجزئة رقم واتساب قبل استخدامه كمفتاح KV
//
// KV binding: CONV (Workers KV namespace)

const AR = {
  greeting:
    "أهلاً وسهلاً بيك في سمارت إلكتريك 👋\nده موقعنا: https://smart-electric-store.vercel.app/ خش اطلب من عليه، وإن شاء الله أول ما يجيلنا الطلب هبعتهولك على طول في أسرع وقت ⚡\n\nولو محتاج حاجة، أقدر أساعدك في:\n1️⃣ أعرّفك على المتجر\n2️⃣ أجاوب على سؤال عن منتج\n3️⃣ أطلب لك مكالمة من فريقنا\nاكتب رقم الاختيار أو اكتب سؤالك.",
  storeInfo:
    "سمارت إلكتريك متجر إضاءة وأدوات كهربائية وسمارت هوم وديكور، من طنطا.\n\nالأقسام:\n• إضاءة داخلية\n• أدوات كهربائية\n• سمارت هوم\n• ديكور وإضاءة\n\nأسئلة شائعة:\n🛒 أطلب إزاي؟ تختار المنتجات وتضيفها للسلة، تكتب اسمك ورقمك وعنوانك، وتأكد الطلب وتستلم الإيصال.\n💵 الدفع إزاي؟ الدفع كاش للمندوب عند الاستلام.\n📍 فين المحل؟ شارع هداية مع شارع طه الحكيم، بجوار التأمينات، طنطا.\n📞 رقم التواصل؟ 011 5072 5831\n\nالموقع: https://smart-electric-store.vercel.app/\n\nاكتب (قائمة) للرجوع.",
  askProduct: "اكتب اسم المنتج أو سؤالك عنه.",
  productFoundSuffix:
    "\n\nتقدر تطلبه من الموقع: https://smart-electric-store.vercel.app/\nاكتب (قائمة) للرجوع.",
  productUnknown:
    "مش قادر أأكد لك المعلومة دي دلوقتي. تحب فريقنا يتصل بيك ويفيدك؟ اكتب (نعم) أو (لا).",
  priceNote:
    "الأسعار والتوفر بيأكدهم الفريق. تحب نطلب لك مكالمة؟ اكتب (نعم) أو (لا).",
  cbAskProblem:
    "اكتب لي مشكلتك أو سؤالك في جملة واحدة (عن الموقع أو عن منتج اشتريته).",
  cbAskOrder: "لو معاك رقم الطلب ابعته (اختياري). لو مفيش اكتب (تخطي).",
  cbAskPhoneConfirm: "نقدر نتصل بيك على نفس رقم الواتساب ده؟ اكتب (نعم) أو (لا).",
  cbAskAltPhone: "اكتب الرقم اللي تحب نتصل بيك عليه (بالكود الدولي لو أمكن).",
  cbDone: "تمام، سجلنا طلبك وفريقنا هيتواصل معاك. ✅",
  cbRateLimited: "سجلنا منك ٣ طلبات اتصال النهارده بالفعل، وفريقنا هيتابع معاهم. ✅",
  cbFail:
    "حصلت مشكلة وطلبك ماتسجلش. جرب تاني بعد شوية أو كلمنا على الرقم الموجود في الموقع.",
  noThanks: "تمام! لو احتجت أي حاجة تانية اكتب (قائمة).",
  nonText: "أنا بفهم الرسايل المكتوبة بس دلوقتي 😅 اكتب لي سؤالك أو اكتب (قائمة).",
  didntGet: "مش فاهم قصدك. اكتب (قائمة) لعرض الاختيارات، أو اكتب سؤالك عن منتج.",
  badPhone: "الرقم ده مش واضح. اكتبه أرقام بس من غير مسافات، زي 01012345678.",
};

const EN = {
  greeting:
    "Welcome to Smart Electric 👋\nThis is our website: https://smart-electric-store.vercel.app/ — place your order there and we'll ship it to you as fast as possible ⚡\n\nAnd if you need anything:\n1️⃣ About the store\n2️⃣ A product question\n3️⃣ Request a call from our team\nType a number or your question.",
  storeInfo:
    "Smart Electric is a lighting, electrical tools, smart home and decor store from Tanta, Egypt.\n\n• How to order: add products to cart, enter your name, phone and address, confirm, and keep the receipt.\n• Payment: cash on delivery.\n• Address: Hidaya St. corner Taha El-Hakim St., near El-Ta'minat, Tanta.\n• Phone: 011 5072 5831\n\nWebsite: https://smart-electric-store.vercel.app/\n\nType (menu) to go back.",
  askProduct: "Type the product name or your question.",
  productFoundSuffix:
    "\n\nYou can order it on the website: https://smart-electric-store.vercel.app/\nType (menu) to go back.",
  productUnknown:
    "I can't confirm that right now. Would you like our team to call you? Type (yes) or (no).",
  priceNote: "Our team confirms prices and availability. Want us to call you? Type (yes) or (no).",
  cbAskProblem: "Tell me your problem or question in one sentence (about the website or a product you bought).",
  cbAskOrder: "If you have an order number, send it (optional). Type (skip) if not.",
  cbAskPhoneConfirm: "Can we call you on this same WhatsApp number? Type (yes) or (no).",
  cbAskAltPhone: "Type the number you'd like us to call (with country code if possible).",
  cbDone: "Done, we registered your request and our team will contact you. ✅",
  cbRateLimited: "We already have three callback requests from you today. Our team will follow up on them. ✅",
  cbFail: "Something went wrong and your request wasn't saved. Try again later or call the number on the website.",
  noThanks: "Sure! If you need anything else, type (menu).",
  nonText: "I only understand text messages for now 😅 Type your question or (menu).",
  didntGet: "I didn't get that. Type (menu) for options, or ask about a product.",
  badPhone: "That number isn't clear. Type digits only, e.g. 01012345678.",
};

// ---------- تطبيع النص العربي للمقارنة ----------
function normalizeAr(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[ً-ْٰ]/g, "") // تشكيل
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

const YES = ["نعم", "ايوا", "ايوه", "اه", "اوه", "تمام", "موافق", "yes", "yeah", "y", "ok", "اوكي", "أكيد", "اكيد"];
const NO = ["لا", "لأ", "لاا", "no", "n", "مش عايز", "مش عاوز"];
const MENU = ["قائمه", "القائمه", "menu", "البدايه", "بدايه", "0", "رجوع"];
const HUMAN = ["موظف", "حقيقي", "بني ادم", "بنيادم", "حد يرد", "اكلم حد", "اكلم حد", "حد يكلمني", "مكالمه", "اتصل", "كلموني", "خدمه العملاء", "شخص", "human", "agent", "call me"];
const PROBLEM = ["مشكله", "مش شغال", "مش بيفتح", "بيفتحش", "بايظ", "عطلان", "خربان", "مكسور", "طلبي", "اوردر", "مش راضي", "غلط في الطلب", "problem", "broken", "not working", "my order"];
const GREET = ["مرحبا", "اهلا", "هاي", "السلام", "صباح", "مساء", "hi", "hello", "hey", "start"];
const SKIP = ["تخطي", "مفيش", "لا يوجد", "skip", "مش معايا"];
const PRICE_Q = ["سعر", "بكام", "بكم", "كام", "price", "cost", "موجود", "متوفر", "متاح"];

function isOneOf(norm, list) {
  return list.some((w) => norm === normalizeAr(w));
}
function hasAny(norm, list) {
  return list.some((w) => norm.includes(normalizeAr(w)));
}

// ---------- واتساب ----------
async function sendText(env, to, body) {
  const version = env.GRAPH_API_VERSION || "v23.0";
  const url = `https://graph.facebook.com/${version}/${env.PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { body },
    }),
  });
  if (!res.ok) {
    console.error("WhatsApp send failed", res.status);
  }
}

async function fetchProducts(env) {
  if (!env.PRODUCTS_API_URL) return null;
  // كاش ١٠ دقايق في KV عشان نقلل الطلبات
  try {
    const cached = await env.CONV.get("products_cache", { type: "json" });
    if (cached) return cached;
  } catch (e) {}
  const res = await fetch(env.PRODUCTS_API_URL, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    console.error("Product catalog fetch failed", res.status);
    return null;
  }
  const data = await res.json();
  const products = Array.isArray(data.products) ? data.products.slice(0, 300) : [];
  try {
    await env.CONV.put("products_cache", JSON.stringify(products), { expirationTtl: 600 });
  } catch (e) {}
  return products;
}

function matchProducts(products, query) {
  const q = normalizeAr(query);
  // كلمات البحث من غير أدوات الاستفهام الشائعة
  const stop = ["عندكم", "عندكو", "في", "فيه", "عايز", "عاوز", "ممكن", "لو", "سمحت", "بسعر", "هل", "منتج"];
  const words = q.split(" ").filter((w) => w.length > 1 && !stop.includes(w));
  if (!words.length) return [];
  return products
    .map((p) => {
      const hay = normalizeAr(`${p.name || p["اسم"] || ""} ${p.description || p["وصف"] || ""} ${p.category || p["القسم"] || ""}`);
      let score = 0;
      for (const w of words) if (hay.includes(w)) score += w.length > 3 ? 2 : 1;
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.p);
}

async function saveCallbackRequest(env, rec) {
  if (!env.CALLBACK_API_URL || !env.BOT_CALLBACK_SECRET || !rec.callbackId) return false;
  const res = await fetch(env.CALLBACK_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.BOT_CALLBACK_SECRET}` },
    body: JSON.stringify({ phone: rec.phone, altPhone: rec.altPhone || "", name: rec.name || "", problem: rec.problem, orderNumber: rec.orderNumber || "", callbackId: rec.callbackId }),
  });
  if (!res.ok) {
    console.error("Callback API failed", res.status);
    if (res.status === 429) return "rate_limited";
    return false;
  }
  return true;
}

// ---------- حالة المحادثة (KV) ----------
async function getState(env, from) {
  try {
    const stored = await env.CONV.get(`conv:${await stateKey(env, from)}`, { type: "json" });
    if (!stored) return { state: "menu", data: {} };
    const iv = Uint8Array.from(atob(stored.iv.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
    const ciphertext = Uint8Array.from(atob(stored.data.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
    const key = await stateEncryptionKey(env);
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return JSON.parse(new TextDecoder().decode(plaintext));
  } catch (e) {
    return { state: "menu", data: {} };
  }
}
async function setState(env, from, state, data = {}) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await stateEncryptionKey(env);
  const plaintext = new TextEncoder().encode(JSON.stringify({ state, data }));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  await env.CONV.put(`conv:${await stateKey(env, from)}`, JSON.stringify({ iv: base64url(iv), data: base64url(ciphertext) }), { expirationTtl: 3600 });
}

async function stateEncryptionKey(env) {
  if (!env.STATE_KEY_SECRET || env.STATE_KEY_SECRET.length < 32) throw new Error("Conversation encryption is not configured.");
  const material = new TextEncoder().encode(env.STATE_KEY_SECRET);
  const digest = await crypto.subtle.digest("SHA-256", material);
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function stateKey(env, phone) {
  if (!env.STATE_KEY_SECRET) throw new Error("Conversation key is not configured.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.STATE_KEY_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(phone));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cairoDayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function allowDailyReply(env, phone, limit = 30) {
  try {
    const key = `reply:${cairoDayKey()}:${await stateKey(env, phone)}`;
    const current = Number(await env.CONV.get(key) || "0");
    if (!Number.isSafeInteger(current) || current < 0 || current >= limit) return false;
    await env.CONV.put(key, String(current + 1), { expirationTtl: 172800 });
    return true;
  } catch {
    return false;
  }
}

// ---------- منطق المحادثة ----------
async function answerProduct(env, from, text, L, data = {}) {
  const norm = normalizeAr(text);
  const products = await fetchProducts(env);

  // سؤال سعر/توفر: حسب السكريبت، التأكيد من الفريق (إلا لو SHOW_PRICES شغال)
  if (hasAny(norm, PRICE_Q) && env.SHOW_PRICES !== "true") {
    await setState(env, from, "offer_callback", data);
    await sendText(env, from, L.priceNote);
    return;
  }
  if (!products || !products.length) {
    await setState(env, from, "offer_callback", data);
    await sendText(env, from, L.productUnknown);
    return;
  }
  const matches = matchProducts(products, text);
  if (!matches.length) {
    await setState(env, from, "offer_callback", data);
    await sendText(env, from, L.productUnknown);
    return;
  }
  const lines = matches.map((p) => {
    const name = p.name || p["اسم"] || "منتج";
    const desc = p.description || p["وصف"] || "";
    let line = `• ${name}`;
    if (desc) line += `\n  ${desc}`;
    if (env.SHOW_PRICES === "true" && (p.price || p["سعر"])) line += `\n  السعر: ${p.price || p["سعر"]} جنيه`;
    return line;
  });
  await setState(env, from, "menu", data);
  await sendText(env, from, lines.join("\n\n") + L.productFoundSuffix);
}

async function startCallback(env, from, L, data = {}) {
  await setState(env, from, "cb_problem", data);
  await sendText(env, from, L.cbAskProblem);
}

async function finishCallback(env, from, rec, L, callbackId) {
  rec.callbackId = callbackId;
  const ok = await saveCallbackRequest(env, rec);
  await setState(env, from, "menu", { lang: rec.lang });
  await sendText(env, from, ok === "rate_limited" ? L.cbRateLimited : ok ? L.cbDone : L.cbFail);
}

async function handleMessage(env, msg, profileName) {
  const from = msg.from;

  if (!(await allowDailyReply(env, from))) {
    console.log("Daily message limit reached");
    return;
  }

  if (msg.type !== "text") {
    await sendText(env, from, AR.nonText);
    return;
  }
  const text = (msg.text.body || "").trim();
  const norm = normalizeAr(text);

  const rec = await getState(env, from);

  // اللغة بتثبت مع المحادثة: الأرقام والكلمات المختصرة ماتغيرهاش
  const hasArabic = /[\u0600-\u06FF]/.test(text);
  if (hasArabic) rec.data.lang = "ar";
  else if (
    text.length > 3 &&
    text.includes(" ") &&
    /[a-zA-Z]/.test(text) &&
    !isOneOf(norm, MENU) &&
    !isOneOf(norm, YES) &&
    !isOneOf(norm, NO) &&
    !isOneOf(norm, SKIP)
  ) {
    rec.data.lang = "en";
  }
  const lang = rec.data.lang === "en" ? EN : AR;
  if (text.length > 2000) {
    await sendText(env, from, lang.didntGet);
    return;
  }

  // أوامر عامة في أي وقت
  if (isOneOf(norm, MENU)) {
    await setState(env, from, "menu", rec.data);
    await sendText(env, from, lang.greeting);
    return;
  }
  if (hasAny(norm, HUMAN) && rec.state !== "cb_problem" && rec.state !== "cb_order") {
    await startCallback(env, from, lang, rec.data);
    return;
  }
  // مشكلة في الموقع أو في منتج مشتري → مسار المكالمة على طول (قاعدة السكريبت)
  if (hasAny(norm, PROBLEM) && (rec.state === "menu" || rec.state === "awaiting_product_query" || rec.state === "offer_callback")) {
    await startCallback(env, from, lang, rec.data);
    return;
  }

  switch (rec.state) {
    case "awaiting_product_query":
      await answerProduct(env, from, text, lang, rec.data);
      return;

    case "offer_callback":
      if (isOneOf(norm, YES)) {
        await startCallback(env, from, lang, rec.data);
      } else if (isOneOf(norm, NO)) {
        await setState(env, from, "menu", rec.data);
        await sendText(env, from, lang.noThanks);
      } else {
        // اعتبرها محاولة سؤال تانية عن منتج
        await answerProduct(env, from, text, lang, rec.data);
      }
      return;

    case "cb_problem":
      rec.data.problem = text;
      await setState(env, from, "cb_order", rec.data);
      await sendText(env, from, lang.cbAskOrder);
      return;

    case "cb_order":
      if (!isOneOf(norm, SKIP)) rec.data.orderNumber = text;
      await setState(env, from, "cb_phone_confirm", rec.data);
      await sendText(env, from, lang.cbAskPhoneConfirm);
      return;

    case "cb_phone_confirm":
      if (isOneOf(norm, YES)) {
        await finishCallback(env, from, { phone: from, name: profileName, ...rec.data }, lang, msg.id);
      } else if (isOneOf(norm, NO)) {
        await setState(env, from, "cb_phone_alt", rec.data);
        await sendText(env, from, lang.cbAskAltPhone);
      } else {
        await sendText(env, from, lang.cbAskPhoneConfirm);
      }
      return;

    case "cb_phone_alt": {
      const digits = text.replace(/[^\d+]/g, "");
      if (digits.replace(/\D/g, "").length < 8) {
        await sendText(env, from, lang.badPhone);
        return;
      }
        await finishCallback(env, from, { phone: from, altPhone: digits, name: profileName, ...rec.data }, lang, msg.id);
      return;
    }

    default: {
      // menu / بداية
      if (norm === "1" || norm === "١") {
        await setState(env, from, "menu", rec.data);
        await sendText(env, from, lang.storeInfo);
      } else if (norm === "2" || norm === "٢") {
        await setState(env, from, "awaiting_product_query", rec.data);
        await sendText(env, from, lang.askProduct);
      } else if (norm === "3" || norm === "٣") {
        await startCallback(env, from, lang, rec.data);
      } else if (isOneOf(norm, GREET) || norm.split(" ").length <= 2 && hasAny(norm, GREET)) {
        await setState(env, from, "menu", rec.data);
        await sendText(env, from, lang.greeting);
      } else {
        // السكريبت: "اكتب سؤالك" — أي رسالة تانية نعتبرها سؤال عن منتج
        await answerProduct(env, from, text, lang, rec.data);
      }
    }
  }
}

async function handleIncoming(body, env) {
  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      const msgs = value.messages || [];
      const contacts = value.contacts || [];
      for (const msg of msgs) {
        if (!msg.id || await env.CONV.get(`seen:${msg.id}`)) continue;
        await env.CONV.put(`seen:${msg.id}`, "1", { expirationTtl: 172800 });
        const profileName = contacts[0]?.profile?.name || "";
        try {
          await handleMessage(env, msg, profileName);
        } catch {
          console.error("Message processing failed");
        }
      }
    }
  }
}

// ---------- التحقق من توقيع ميتا ----------
async function verifySignature(request, rawBody, secret) {
  if (!secret) return false;
  const header = request.headers.get("x-hub-signature-256") || "";
  if (!header.startsWith("sha256=") || !/^sha256=[a-f0-9]{64}$/i.test(header)) return false;
  const sig = header.slice(7).toLowerCase();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const a = new TextEncoder().encode(hex);
  const b = new TextEncoder().encode(sig);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a[i] ^ b[i];
  return difference === 0;
}

async function readLimitedBody(request, limit = 64 * 1024) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(body);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/webhook") {
      // المصافحة اللي ميتا بتعملها مرة واحدة عند حفظ رابط الويب هوك
      const mode = url.searchParams.get("hub.mode");
      const token = url.searchParams.get("hub.verify_token");
      const challenge = url.searchParams.get("hub.challenge");
      if (mode === "subscribe" && token && env.VERIFY_TOKEN && token === env.VERIFY_TOKEN) {
        return new Response(challenge, { status: 200 });
      }
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 64 * 1024) return new Response("Payload too large", { status: 413 });
      const raw = await readLimitedBody(request);
      if (raw === null) return new Response("Payload too large", { status: 413 });
      if (!(await verifySignature(request, raw, env.META_APP_SECRET))) {
        return new Response("Bad signature", { status: 403 });
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch (e) {
        return new Response("Invalid payload", { status: 400 });
      }
      if (body.object !== "whatsapp_business_account" || !Array.isArray(body.entry)) return new Response("Invalid webhook", { status: 400 });
      // نرد على ميتا فورًا ونكمل المعالجة في الخلفية
      ctx.waitUntil(handleIncoming(body, env));
      return new Response("ok", { status: 200 });
    }

    return new Response("smart-electric bot ok", { status: 200 });
  },
};

export { allowDailyReply, cairoDayKey, verifySignature };
