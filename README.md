# همسة (Hamsa)

تطبيق رسائل مجهولة الهوية زي صراحة: كل واحد بيعمل حساب، بياخد رابط خاص بيه، وأي حد يفتح الرابط يبعتله رسالة من غير اسم ومن غير تسجيل دخول.

An anonymous-message web app (Sarahah-style) built with Express and a SQL database.

## المزايا

- حساب باسم مستخدم وكلمة سر (كلمة السر متخزنة بـ scrypt + salt، مش نص صريح).
- رابط شخصي لكل مستخدم: `/u/<username>`.
- أي حد يقدر يبعت رسالة من غير حساب ومن غير ما يتعرف عليه.
- صندوق رسائل للمالك، ومسح أي رسالة.
- Rate limiting: ٥ رسائل لكل مستخدم كل ١٠ دقايق من نفس الـ IP، و٢٠ في الساعة إجمالي، وحد لمحاولات الدخول والتسجيل.
- واجهة عربية RTL، متجاوبة، من غير أي framework في الفرونت.
- أمان: كل المخرجات متعملها escape، CSRF محمي بـ SameSite + فحص الـ Origin، security headers، ومفيش تسجيل لمحتوى الرسائل في اللوجز.

## التشغيل محليًا

```bash
npm install
npm start            # http://localhost:3000
```

من غير أي إعدادات، التطبيق بيستخدم SQLite في `data/hamsa.db`.

## متغيرات البيئة

| المتغير | إلزامي | الوصف |
| --- | --- | --- |
| `PORT` | لا | المنفذ (الافتراضي 3000) |
| `SESSION_SECRET` | في الإنتاج | مفتاح توقيع كوكيز الجلسة. لو مش موجود بيتولد عشوائيًا وكل الجلسات بتضيع مع كل restart |
| `DATABASE_URL` | لا | رابط Postgres. لو موجود، التطبيق يستخدم Postgres بدل SQLite |
| `PGSSLMODE` | لا | `disable` لإيقاف SSL في Postgres المحلي |
| `PUBLIC_URL` | لا | الرابط العام اللي بيتحط في رابط المشاركة، مثال `https://hamsa.onrender.com` |
| `SQLITE_PATH` | لا | مسار ملف SQLite |

## النشر

أي منصة بتشغل Node (Render / Railway / Fly.io / VPS):

```bash
npm install
npm start
```

- على Render: Web Service، Build `npm install`، Start `npm start`، ومتغير `SESSION_SECRET` عشوائي طويل.
- عشان الرسائل متضيعش مع إعادة التشغيل، استخدم Postgres (`DATABASE_URL`). من غير `DATABASE_URL` التطبيق بيشتغل على SQLite على القرص المحلي، واللي بيتمسح مع أي redeploy على الخطط المجانية.

## الاختبار

```bash
./test/smoke.sh
```

بيغطي: التسجيل، الدخول، إرسال رسالة، الـ escape لـ XSS، المسح، الـ rate limiting، والصلاحيات.
