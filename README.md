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

## المرحلة الثانية: إدارة المنتجات

- من لوحة الإدارة يمكن إضافة المنتج وتعديل الاسم والكود والقسم والوصف والسعر والمخزون، أو إخفاؤه دون حذف مستند Firestore.
- الحفظ يمر عبر `POST /api/admin-products` بعد Firebase Auth وCustom Claim `admin: true`. الخادم يتحقق من الحقول ويمنع تكرار كود المنتج؛ لا توجد كتابة عامة من المتصفح إلى Firestore.
- الكتالوج العام يقرأ المنتجات النشطة فقط من `GET /api/products`، مع حقول محدودة وتخزين مؤقت 60 ثانية. إذا رجع الكتالوج فارغًا لا يعرض منتجات تجريبية؛ إذا كان الاتصال غير متاح يعرض الواجهة التوضيحية الحالية مع تنبيه.
- صور المنتجات تُضغط في المتصفح إلى JPEG/WebP بحد 300 كيلوبايت، وتقبل Storage Rules صور JPEG/PNG/WebP بهذا الحد، مع كتابة للأدمن فقط وقراءة عامة للصور المنشورة. لا يُحذف ملف الصورة القديم تلقائيًا عند استبداله.
- أضف `VITE_FIREBASE_STORAGE_BUCKET` من Firebase Web Config. راجع `storage.rules` ثم انشرها للمشروع الصحيح يدويًا؛ هذا الـcheckout لا ينشر قواعد Firebase.
- **تنبيه فوترة:** Firebase Storage يتطلب ربط مشروع Firebase بخطة Blaze (الدفع حسب الاستخدام)، حتى لو كان الاستخدام ضمن حدود بلا تكلفة. لا تغيّر الخطة أو تُفعّل Storage قبل موافقة صاحب المشروع ومراجعة التكلفة. [وثائق متطلبات Firebase Storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).
- تحديد `/api/products` داخل الذاكرة بحد 120 طلبًا للدقيقة لكل عنوان IP هو best-effort لكل نسخة Function، وليس سقفًا موزعًا أو ضمانًا ضد استهلاك الخدمة عند تعدد النسخ.

## تشغيل محلي

1. ثبّت Node.js 20 أو أحدث.
2. انسخ `.env.example` إلى `.env.local` وأدخل إعدادات Firebase Web العامة.
3. `npm install` ثم `npm run dev`.
4. لوحة التحكم: `http://127.0.0.1:5173/admin.html`.
5. تشغيل التحقق: `npm test`, `npm run check`, ثم `npm run build`.

لتشغيل API محليًا يلزم Vercel CLI أو بيئة Vercel، مع `FIREBASE_SERVICE_ACCOUNT_JSON` في البيئة المحلية فقط. لا تضع بيانات Admin داخل `VITE_*` أو داخل `public/`.

## إعداد Firebase المطلوب

لوحة المدير لا تعمل إلا بعد ربطها بمشروع Firebase حقيقي. إعدادها مرة واحدة يكون كالتالي:

1. من [Firebase Console](https://console.firebase.google.com/) أنشئ مشروعًا للمتجر، وأنشئ قاعدة Firestore في وضع الإنتاج. احتفظ باسم المشروع وموقع قاعدة البيانات؛ تغيير الموقع بعد الإنشاء غير متاح عادةً.
2. من **Authentication → Sign-in method** فعّل **Email/Password**. من **Project settings → Your apps** أضف تطبيق ويب، وانسخ قيم Firebase Web Config إلى متغيرات `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` في إعدادات Vercel. هذه القيم مخصصة للواجهة، وليست كلمة مرور أو مفتاح خدمة.
3. من **Authentication → Users** أضف حساب المدير بالبريد الذي سيستعمله. عيّن كلمة مروره داخل Firebase أو استخدم إجراء إعادة تعيين كلمة المرور؛ لا ترسلها في واتساب أو GitHub أو المحادثة.
4. امنح الحساب صلاحية الأدمن باستخدام Firebase Admin SDK من جهاز موثوق. خزّن مفتاح حساب الخدمة خارج مجلد المشروع، ثم عرّف `GOOGLE_APPLICATION_CREDENTIALS` بمساره في جلسة PowerShell، وشغّل:
   `node scripts/grant-admin.js <ADMIN_EMAIL> true`
   يمكن استخدام Firebase Auth UID بدل البريد. لإلغاء الصلاحية استخدم `false`. السكربت لا يطبع البريد أو UID. بعد تغيير الصلاحية، سجّل المدير خروجًا ثم دخولًا.
5. في **Firestore → Rules** انشر محتوى `firestore.rules` بعد مراجعته للمشروع الصحيح. القواعد تمنع القراءة العامة والكتابة المباشرة؛ الطلبات والتعديلات تمر عبر Vercel API.
6. أضف متغيرات الخادم `FIREBASE_SERVICE_ACCOUNT_JSON` و`ORDER_PII_ENCRYPTION_KEY` في **Vercel → Project → Settings → Environment Variables**. اختر Production وPreview حسب البيئة، ثم أعد نشر البيئة المطلوبة. لا تضف هذين المتغيرين إلى `VITE_*` أو ملفات `public/` أو GitHub.
7. سجّل تطبيق الويب في Firebase App Check باستخدام reCAPTCHA v3، وضع site key في `VITE_FIREBASE_APPCHECK_SITE_KEY`. كود الطلب يتطلب App Check افتراضيًا، فلا تفتح استقبال الطلبات قبل إكمال هذا الإعداد.

بعدها افتح `https://<نطاق-المتجر>/admin.html`، وسجّل الدخول ببريد المدير وكلمة مروره التي أعددتها في Firebase. تظهر الطلبات والمخزون بعد توفر مستندات المنتجات الحقيقية. إرسال الطلب للواتساب ما زال يتطلب من العميل مراجعة الرسالة الجاهزة والضغط على **إرسال**.

**تنبيه أمني:** لا ترسل هنا كلمة مرور المدير أو JSON حساب الخدمة أو مفاتيح Vercel. لا تنشر Firestore Rules أو إعدادات Auth في مشروع إنتاج إلا بعد التأكد من اسم المشروع ومراجعة القواعد؛ هذه تغييرات إنتاجية تؤثر على الوصول للطلبات.

## الطلبات الحقيقية وواتساب

- تأكيد الطلب يرسل `POST /api/order`. الخادم يعيد قراءة السعر والمخزون من `products/{productId}`، ويخصم المخزون ويحفظ الطلب في معاملة Firestore واحدة؛ السعر والكمية اللذان يرسلهما المتصفح لا يُعتمدان.
- أضف مستندات المنتجات بمعرفات المتجر مثل `se-101` إلى `se-108`، وحقول `name`, `code`, `price` (رقم بالجنيه), `stock` (عدد صحيح فعلي), و`isActive: true`. لا تضف مخزونًا تقديريًا. الطلب يتوقف إذا لم يكن المنتج موجودًا أو لم تكفِ الكمية.
- بيانات الاسم والموبايل والعنوان تُشفّر في الخادم بـAES-256-GCM قبل تخزينها في Firestore. لا يرجعها إلا `/api/admin-orders` بعد تحقق تسجيل الدخول وFirebase Custom Claim `admin: true`.
- اضبط `ORDER_PII_ENCRYPTION_KEY` كـServer-only environment variable في Vercel، بقيمة Base64 لـ32 بايت عشوائية. لتوليدها محليًا في PowerShell: `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`. انسخ القيمة مباشرة إلى إعدادات Vercel، ولا ترسلها في واتساب أو تضفها للمستودع. فقدان المفتاح يعني فقدان القدرة على فك بيانات العملاء المشفّرة.
- اجعل `FIREBASE_APP_CHECK_REQUIRED=true` في Vercel، وسجّل تطبيق الويب في Firebase App Check باستخدام reCAPTCHA v3، واضبط `VITE_FIREBASE_APPCHECK_SITE_KEY` كمتغير Vite غير سري. يرفض endpoint الطلبات التي لا تحمل رمز App Check صالحًا.
- حد الطلبات العام 5 محاولات لكل IP في الدقيقة. يجزّأ IP بـHMAC قبل التخزين. سجلات `_orderRateLimits` و`_orderIdempotency` تحمل `expiresAt`؛ لا تفعّل Firestore TTL دون مراجعة التكلفة، لأن حذف TTL يتطلب خطة فوترة مفعّلة في Firebase. على Spark المجاني، تجاوز حصص Firestore يوقف استخدام Firestore للفترة المتبقية بدل التحول تلقائيًا للدفع. كل تغييرات المخزون وحفظ الطلب تتم ذريًا، وإعادة المحاولة بنفس مفتاح الإرسال لا تنشئ طلبًا مكررًا.
- بعد حفظ الطلب في الداشبورد، يفتح زر واتساب محادثة مع رقم المحل برسالة جاهزة فيها بيانات الطلب والعنوان. العميل لازم يضغط «إرسال» داخل واتساب؛ تطبيق WhatsApp Business وحده لا يرسل رسالة آلية من الموقع.
- الطلب يظهر في الداشبورد `/admin.html` فورًا عبر Firestore listener، وحالته توضّح أن إرسال واتساب ينتظر ضغطة العميل. صفحة الإدارة غير مرتبطة بقوائم المتجر ومعلّمة `noindex`، لكن الحماية الفعلية هي Firebase Auth وCustom Claim؛ معرفة الرابط وحدها لا تسمح برؤية الطلبات.

## بوت واتساب Cloud API (معاينة؛ يحتاج إعداد حساب Meta)

- كود Cloudflare Worker موجود في `worker.js` وإعداد Wrangler في `wrangler.toml`. نشر Worker على Cloudflare منفصل عن Vercel؛ رفع ملفات المشروع إلى Vercel لا ينشر البوت.
- Worker يتحقق من `X-Hub-Signature-256` ويفشل مغلقًا إذا غاب `META_APP_SECRET`، ويحد حجم webhook، ويتجاهل `wamid` المكرر. لا يكتب Firestore مباشرة بمفتاح الويب.
- المنتجات تأتي من `GET /api/products` الذي يعرض حقول المنتجات النشطة فقط. طلبات الاتصال تذهب إلى `POST /api/bot-callback` بترويسة سرية؛ الخادم يحدد المعدل ويشفّر الاسم/الرقم/المشكلة/رقم الطلب قبل Firestore، ويعرضها للمدير في لوحة الإدارة.
- أضف `BOT_CALLBACK_SECRET` في Vercel كمتغير Server-only، والسر نفسه في Cloudflare Worker كـSecret باسم `BOT_CALLBACK_SECRET`. لا تستخدم قيمة مكشوفة في Git أو المحادثة.
- أضف إلى Worker secrets: `WHATSAPP_TOKEN`, `META_APP_SECRET`, `VERIFY_TOKEN`, `PHONE_NUMBER_ID`, `BOT_CALLBACK_SECRET`, `STATE_KEY_SECRET` (قيمة عشوائية قوية بطول 32 حرفًا على الأقل). أضف متغيرات `PRODUCTS_API_URL=https://<نطاق-المتجر>/api/products` و`CALLBACK_API_URL=https://<نطاق-المتجر>/api/bot-callback`، وأنشئ KV namespace باسم `CONV` وحدّث `wrangler.toml` بمعرّفها قبل `wrangler deploy`. حالة المحادثة في KV مشفرة بـAES-GCM لمدة ساعة ومفتاح KV مشتق من `STATE_KEY_SECRET`؛ احتفظ بالسر خارج GitHub.
- Worker يحد عدد الرسائل الواردة إلى ٣٠ يوميًا لكل رقم كتخفيف أفضل للضغط والاستهلاك؛ تخزين KV ليس قفلًا ذريًا، لذلك هذا حد best-effort وليس سقفًا ماليًا مضمونًا. حد طلبات المكالمات الخادمي هو ٣ طلبات لكل رقم في اليوم. لا تضف سماح كتابة عام لمجموعة `callback_requests` في Firestore Rules؛ الكتابة تتم من API موثوق على الخادم. سجل حد المكالمات في `_botCallbackRateLimits` واحد لكل رقم مجزأ ويُحدّث يوميًا، فلا يحتاج TTL.
- `WHATSAPP_TOKEN` المؤقت للتجربة قد ينتهي. لا تعتبر ادعاءات «مجاني بالكامل» أو حد الرسائل في أي ملف ضمانًا للفوترة؛ تحقق من الأسعار وحدود حساب Meta وقت الإعداد. لا تضف وسيلة دفع أو تفعّل الرسائل على رقم حقيقي دون موافقتك. رابط واتساب اليدوي الحالي في المتجر يظل كما هو.

النشر يتطلب إعداد أسرار Cloudflare وVercel وKV وMeta أولًا. لا تغيّر إعدادات Vercel للإنتاج أو Firestore/Auth الإنتاجية لمجرد تشغيل الـWorker.

قبل تشغيل endpoint على قاعدة فعلية، اختر مشروع Firestore وتأكد من نوعه وموقعه، وانشر القواعد، وأدخل إعدادات Vercel أعلاه، ثم املأ أسعار ومخزون المنتجات الحقيقية. لا تتوفر بيانات اعتماد Firebase في هذا checkout.

## شكل بيانات المرحلة الأولى

- `orders/{orderId}`: `orderCode`, `customer: {name, phone, address}`, `items: [{productId, name, quantity, unitPrice, lineTotal}]`, `total`, `status`, `createdAt` كـ Firestore Timestamp. يلزم API الطلب الحالي أن يكتب هذا الشكل، وأن يخزن `productId` و`quantity` لكل بند.
- `products/{productId}`: `name`, `code`, `stock` كعدد صحيح، و`lowStockThreshold` اختياري (الافتراضي 5).
- صلاحيات Admin SDK تتجاوز Firestore Rules؛ لذلك تتحقق API من Firebase ID Token وصلاحية Custom Claim في كل تعديل.

## حدود المرحلة

الكود يدعم استقبال الطلبات وحفظها وتجهيز رسالة واتساب يرسلها العميل يدويًا. الخدمة لا تعمل فعليًا قبل إعداد Firebase/Firestore وبيانات المنتجات والمفاتيح السرية. راجع `SECURITY.md` واختبر Emulator قبل الإطلاق.

## أصل المشروع

الصور التجريبية في المتجر هي صور توضيحية من Pexels؛ لا تمثل مخزونًا مؤكدًا. استبدلها بصور المنتجات وأسعارها المعتمدة قبل البيع.
