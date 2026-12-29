# Plan B Team

تطبيق React لإدارة المشاريع والمهام والفريق والتعليقات والتنبيهات. يعتمد الآن على **Firebase Authentication** لتسجيل الدخول، و**Cloud Firestore** لتخزين البيانات والتحديثات اللحظية. تسجيل البريد وكلمة المرور لا يرسل رسالة تأكيد تلقائيًا؛ الموافقة على العضوية تتم من داخل مساحة الفريق بواسطة مدير.

## إعداد Firebase

1. أنشئ مشروعًا من [Firebase Console](https://console.firebase.google.com/).
2. من **Build → Authentication → Get started → Sign-in method** فعّل **Email/Password**. لا يلزم تفعيل تأكيد البريد كي يعمل تسجيل الدخول. Firebase ما زال يطبق حصصًا وحدود حماية من إساءة الاستخدام حسب المشروع والخطة، لكن تسجيل الدخول العادي لا يستهلك رسالة بريد.
3. من **Build → Firestore Database** أنشئ قاعدة بيانات في وضع الإنتاج.
4. من **Project settings → General → Your apps** أنشئ تطبيق Web وانسخ إعداداته.
5. انسخ `.env.example` إلى `.env` ثم ضع القيم:

   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   # Optional, after configuring Firebase App Check with reCAPTCHA v3:
   VITE_FIREBASE_APPCHECK_SITE_KEY=...
   ```

   هذه إعدادات تطبيق Firebase للويب، وليست مفاتيح خادم سرية. لا تضع service account أو مفاتيح Admin SDK في متغيرات `VITE_`.

6. انشر قواعد الأمان من جذر المشروع:

   ```sh
   npx firebase-tools login
   npx firebase-tools use --add
   npx firebase-tools deploy --only firestore:rules
   ```

   اختر مشروع Firebase الصحيح عند الربط. ويمكن نشر واجهة Vite على Firebase Hosting بالأوامر `npm run build` ثم `npx firebase-tools deploy --only hosting`.
7. شغّل التطبيق محليًا:

   ```sh
   npm install
   npm run dev
   ```

   في PowerShell على Windows استخدم `npm.cmd` بدل `npm` إذا منع النظام تشغيل `npm.ps1`.

## تعيين أول مدير

1. من التطبيق اختر **Request to join** وسجّل الحساب الذي تريد جعله مديرًا.
2. افتح **Firebase Console → Authentication → Users** وانسخ UID لهذا الحساب.
3. افتح **Firestore Database → Data → profiles** ثم افتح المستند الذي يحمل UID نفسه. المستند يُنشأ تلقائيًا عند طلب الانضمام.
4. غيّر الحقلين التاليين يدويًا من Console:
   - `role`: `admin`
   - `approval_status`: `approved`
5. سجّل الدخول بذلك الحساب. بعد ذلك يمكنه قبول طلبات بقية الفريق وإدارة الأدوار من صفحة **Your team**.

لا تضع `role: admin` أو `approval_status: approved` في نموذج التسجيل؛ قواعد Firestore تسمح للمستخدم بإنشاء ملفه كعضو pending فقط. موافقة المدير وتعديل الأدوار محميان بقواعد Firestore.

## البيانات والوظائف

- ملفات الأعضاء في `profiles/{uid}`؛ الحالات `pending`, `approved`, `rejected` والأدوار `member`, `admin`.
- مجموعات `projects`, `tasks`, `comments`, `notifications`, `activity`، وقناة `channels/general` ورسائلها وقراءات المستخدمين.
- شات عام لحظي للأعضاء الموافق عليهم، بتحميل آخر 50 رسالة وجلب الأقدم عند التمرير، ومؤشر غير مقروء.
- إدارة كاملة للمشاريع للمدير: إنشاء وتعديل وحذف؛ حذف المشروع يفصل المهام المرتبطة به ولا يحذفها.
- مهام مع labels وchecklist فرعية، وتقويم شهري للمواعيد، وmentions في تعليقات المهام مع تنبيه داخل التطبيق.
- صفحة بروفايل لتعديل الاسم وكلمة المرور، وسجل نشاط للمشاريع والمهام والتعليقات.
- تذكيرات متصفح اختيارية للمهام المستحقة خلال 24 ساعة؛ تظهر عند فتح لوحة العمل في متصفح يسمح بالإشعارات. لا تعمل كـ push مجدول بعد إغلاق التطبيق.
- تطبيق PWA قابل للتثبيت مع تخزين محلي جزئي لقراءات Firestore وملفات التطبيق؛ لا تُخزَّن طلبات Firebase في service worker cache.
- Firestore Rules تمنع المستخدم غير الموافق عليه من قراءة مساحة العمل، وتقصر إدارة الأعضاء والمشاريع على المدير، وتقيّد تحريك المهمة ورسائل القناة.
- صور البروفايل والمرفقات غير مفعلة على Spark لأن Cloud Storage يحتاج Blaze. App Check جاهز اختياريًا: أضف reCAPTCHA v3 site key إلى `VITE_FIREBASE_APPCHECK_SITE_KEY` وفعّل provider في Console؛ لا تفرض enforcement قبل اختبار الموقع المنشور.
- RTL وترجمة عربية كاملة، ونسخ Firestore الاحتياطية الآلية ما زالت تحتاج مرحلة إعداد منفصلة. النسخ المُدارة/التصدير قد تحتاج موارد Cloud Storage وخطة مدفوعة.
- المشروع يبدأ بقاعدة Firebase جديدة فارغة؛ لا يتم ترحيل بيانات Supabase تلقائيًا. ملف `supabase/schema.sql` المتبقي من النسخة القديمة غير مستخدم في التطبيق.
- المشروع يبدأ بقاعدة Firebase جديدة فارغة؛ لا يتم ترحيل بيانات Supabase تلقائيًا. ملف `supabase/schema.sql` المتبقي من النسخة القديمة غير مستخدم في التطبيق.

## النشر على Vercel أو Firebase Hosting

أضف متغيرات Firebase الستة نفسها إلى إعدادات بيئة النشر، ثم أعد البناء. إن استخدمت Firebase Authentication مع نطاق نشر جديد، أضف النطاق إلى **Authentication → Settings → Authorized domains**. إعدادات Vercel الحالية للروابط الداخلية موجودة في `vercel.json`، وملف `firebase.json` يجهز Firebase Hosting وFirestore Rules.

## الفحص محليًا

```sh
npm run test
npm run test:rules
npm run build
```

`test:rules` يشغّل Firestore Emulator بمشروع تجريبي `demo-*` ولا يتصل بقاعدة الإنتاج. يحتاج Java؛ التنزيل الأول للمحاكي يتم تلقائيًا.
