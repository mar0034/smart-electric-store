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

## الطلبات الحقيقية وواتساب

- تأكيد الطلب يرسل `POST /api/order`. الخادم يعيد قراءة السعر والمخزون من `products/{productId}`، ويخصم المخزون ويحفظ الطلب في معاملة Firestore واحدة؛ السعر والكمية اللذان يرسلهما المتصفح لا يُعتمدان.
- أضف مستندات المنتجات بمعرفات المتجر مثل `se-101` إلى `se-108`، وحقول `name`, `code`, `price` (رقم بالجنيه), `stock` (عدد صحيح فعلي), و`isActive: true`. لا تضف مخزونًا تقديريًا. الطلب يتوقف إذا لم يكن المنتج موجودًا أو لم تكفِ الكمية.
- بيانات الاسم والموبايل والعنوان تُشفّر في الخادم بـAES-256-GCM قبل تخزينها في Firestore. لا يرجعها إلا `/api/admin-orders` بعد تحقق تسجيل الدخول وFirebase Custom Claim `admin: true`.
- اضبط `ORDER_PII_ENCRYPTION_KEY` كـServer-only environment variable في Vercel، بقيمة Base64 لـ32 بايت عشوائية. لتوليدها محليًا في PowerShell: `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`. انسخ القيمة مباشرة إلى إعدادات Vercel، ولا ترسلها في واتساب أو تضفها للمستودع. فقدان المفتاح يعني فقدان القدرة على فك بيانات العملاء المشفّرة.
- اجعل `FIREBASE_APP_CHECK_REQUIRED=true` في Vercel، وسجّل تطبيق الويب في Firebase App Check باستخدام reCAPTCHA v3، واضبط `VITE_FIREBASE_APPCHECK_SITE_KEY` كمتغير Vite غير سري. يرفض endpoint الطلبات التي لا تحمل رمز App Check صالحًا.
- حد الطلبات العام 5 محاولات لكل IP في الدقيقة. يجزّأ IP بـHMAC قبل التخزين؛ فعّل Firestore TTL لحقل `expiresAt` في مجموعتي `_orderRateLimits` و`_orderIdempotency` لتنظيف السجلات القديمة. كل تغييرات المخزون وحفظ الطلب تتم ذريًا، وإعادة المحاولة بنفس مفتاح الإرسال لا تنشئ طلبًا مكررًا.
- بعد حفظ الطلب في الداشبورد، يفتح زر واتساب محادثة مع رقم المحل برسالة جاهزة فيها بيانات الطلب والعنوان. العميل لازم يضغط «إرسال» داخل واتساب؛ تطبيق WhatsApp Business وحده لا يرسل رسالة آلية من الموقع.
- الطلب يظهر في الداشبورد `/admin.html` فورًا عبر Firestore listener، وحالته توضّح أن إرسال واتساب ينتظر ضغطة العميل. صفحة الإدارة غير مرتبطة بقوائم المتجر ومعلّمة `noindex`، لكن الحماية الفعلية هي Firebase Auth وCustom Claim؛ معرفة الرابط وحدها لا تسمح برؤية الطلبات.

قبل تشغيل endpoint على قاعدة فعلية، اختر مشروع Firestore وتأكد من نوعه وموقعه، وانشر القواعد، وأدخل إعدادات Vercel أعلاه، ثم املأ أسعار ومخزون المنتجات الحقيقية. لا تتوفر بيانات اعتماد Firebase في هذا checkout.

## شكل بيانات المرحلة الأولى

- `orders/{orderId}`: `orderCode`, `customer: {name, phone, address}`, `items: [{productId, name, quantity, unitPrice, lineTotal}]`, `total`, `status`, `createdAt` كـ Firestore Timestamp. يلزم API الطلب الحالي أن يكتب هذا الشكل، وأن يخزن `productId` و`quantity` لكل بند.
- `products/{productId}`: `name`, `code`, `stock` كعدد صحيح، و`lowStockThreshold` اختياري (الافتراضي 5).
- صلاحيات Admin SDK تتجاوز Firestore Rules؛ لذلك تتحقق API من Firebase ID Token وصلاحية Custom Claim في كل تعديل.

## حدود المرحلة

الكود يدعم استقبال الطلبات وحفظها وتجهيز رسالة واتساب يرسلها العميل يدويًا. الخدمة لا تعمل فعليًا قبل إعداد Firebase/Firestore وبيانات المنتجات والمفاتيح السرية. راجع `SECURITY.md` واختبر Emulator قبل الإطلاق.

## أصل المشروع

الصور التجريبية في المتجر هي صور توضيحية من Pexels؛ لا تمثل مخزونًا مؤكدًا. استبدلها بصور المنتجات وأسعارها المعتمدة قبل البيع.
