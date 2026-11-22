# سمارت إلكتريك

متجر عربي RTL؛ تصميم الواجهة الحالية محفوظ، والمرحلة الأولى تضيف لوحة متابعة الطلبات والمخزون.

## المرحلة الأولى

- لوحة مدير على `/admin.html` بتسجيل Firebase Authentication.
- صلاحية اللوحة والتحكم تعتمد على Firebase Custom Claim باسم `admin: true`.
- الطلبات تتحدث لحظيًا، مع إحصاء طلبات اليوم ومبيعات اليوم بتوقيت القاهرة.
- الحالات: جديد ← تم التأكيد ← خرج للتوصيل ← تم التسليم. الإلغاء متاح قبل الخروج للتوصيل فقط.
- إلغاء الطلب يعيد الكميات للمخزون في Firestore transaction واحدة، ويجمع تكرار المنتج داخل الطلب حتى لا يكرر/ينقص الاسترجاع.
- تنبيهات المخزون تسمح بضبط حد التنبيه لكل منتج.
- لم يتغير تصميم واجهة المتجر في `public/index.html` وملفات CSS الحالية.

## تشغيل محلي

1. ثبّت Node.js 20 أو أحدث.
2. انسخ `.env.example` إلى `.env.local` وأدخل إعدادات Firebase Web العامة.
3. `npm install` ثم `npm run dev`.
4. لوحة التحكم: `http://127.0.0.1:5173/admin.html`.
5. تشغيل التحقق: `npm test`, `npm run check`, ثم `npm run build`.

لتشغيل API محليًا يلزم Vercel CLI أو بيئة Vercel، مع `FIREBASE_SERVICE_ACCOUNT_JSON` في البيئة المحلية فقط. لا تضع بيانات Admin داخل `VITE_*` أو داخل `public/`.

## إعداد Firebase المطلوب

1. أنشئ مشروع Firestore وفعّل Email/Password في Firebase Authentication.
2. أنشئ مستخدم المدير من لوحة Firebase Auth، وخذ UID الخاص به.
3. امنح Custom Claim من بيئة موثوقة لديها صلاحيات Admin SDK:
   `node scripts/grant-admin.js <AUTH_UID> true`
   ولإلغاء الصلاحية: استبدل `true` بـ`false`. بعد ذلك سجّل خروجًا ودخولًا لتحديث الرمز.
4. انشر `firestore.rules`، واضبط متغيرات `VITE_FIREBASE_*` و`FIREBASE_SERVICE_ACCOUNT_JSON` في Vercel. بيانات الخدمة خاصة بالخادم فقط.

## شكل بيانات المرحلة الأولى

- `orders/{orderId}`: `orderCode`, `customer: {name, phone, address}`, `items: [{productId, name, quantity, unitPrice, lineTotal}]`, `total`, `status`, `createdAt` كـ Firestore Timestamp. يلزم API الطلب الحالي أن يكتب هذا الشكل، وأن يخزن `productId` و`quantity` لكل بند.
- `products/{productId}`: `name`, `code`, `stock` كعدد صحيح، و`lowStockThreshold` اختياري (الافتراضي 5).
- صلاحيات Admin SDK تتجاوز Firestore Rules؛ لذلك تتحقق API من Firebase ID Token وصلاحية Custom Claim في كل تعديل.

## حدود المرحلة

هذه المرحلة لا تنشئ بيانات Firebase أو حسابًا أو خدمة Vercel، ولا ترسل الطلبات إلى واتساب؛ فـ`api/order.js` لم يكن موجودًا في الملفات المتاحة. ربط API استقبال الطلبات الحالية بهذا الشكل يلزم قبل تجربة تدفق طلب حقيقي. راجع `SECURITY.md` قبل النشر العام.

## أصل المشروع

الصور التجريبية في المتجر هي صور توضيحية من Pexels؛ لا تمثل مخزونًا مؤكدًا. استبدلها بصور المنتجات وأسعارها المعتمدة قبل البيع.

