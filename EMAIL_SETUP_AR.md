# دليل تفعيل الإيميل + Welcome Email (بدون دومين خاص!) — **Cloudflare Worker + KV + Brevo**

> **ميزة Brevo:** مجاني (**300 إيميل يوميًا**!) ويبعت **لأي إيميل زائر** باستخدام **إيميل Gmail بتاعك العادي** — مش محتاج تشتري دومين ولا تضيف DNS records!

---

### 1. حساب مجاني على Brevo + تأكيد الـ Gmail
1. افتح **https://www.brevo.com** واعمل حساب مجاني.
2. ادخل على **Senders, Domains & Dedicated IPs → Senders → Add a sender**، واكتب إيميل الـ Gmail بتاعك → أكد كود التفعيل اللي هيوصلك في الـ Inbox.
3. ادخل على **SMTP & API → API Keys → Generate a new API key** وانسخ الـ **API Key** (`xkeysib-...` — *ماتشاركهوش في أي شات أو GitHub!*).

### 2. نشر الـ Cloudflare Worker + KV
اعمل حساب مجاني على **https://dash.cloudflare.com**، ومن التيرمينال جوه فولدر `worker/` شغّل:

```bash
npm install -g wrangler
wrangler login
wrangler kv namespace create SUBSCRIBERS
```
افتح `worker/wrangler.jsonc` وعدّل قيمتين فقط:
1. `"FROM_EMAIL"`: حط إيميل الـ Gmail اللي أكدته في Brevo.
2. `"id"`: حط الـ `id` اللي طلعلك من `kv namespace create`.

بعدها حط الـ Secrets بأمان وارفع الـ Worker:
```bash
wrangler secret put BREVO_API_KEY   # الصق مفتاح Brevo API Key
wrangler secret put ADMIN_TOKEN     # اكتب أي باسورد طويل عشوائي
wrangler deploy
```
هيديك رابط زي: `https://soc-morning-brief-mailer.<your-subdomain>.workers.dev`

### 3. ربط الرابط بالموقع و GitHub Actions
1. افتح `assets/app.js` وحط الرابط في أول سطر:
   ```js
   window.BRIEF_CONFIG = {
     subscribeEndpoint: "https://soc-morning-brief-mailer.<your-subdomain>.workers.dev/subscribe",
   };
   ```
2. في **GitHub Repo → Settings → Secrets and variables → Actions** ضيف:
   - `WORKER_BROADCAST_URL` = `https://soc-morning-brief-mailer.<your-subdomain>.workers.dev` *(من غير `/subscribe`)*
   - `WORKER_ADMIN_TOKEN` = نفس قيمة `ADMIN_TOKEN`

**كده خلصت!** أي حد يكتب إيميله في الموقع → يوصله **Welcome Email فوري** (إنجليزي أو مصري حسب اللغة) → وبعدها التقرير مرتين كل يوم أوتوماتيك (**6 ص و 6 م بتوقيت القاهرة**) مع لينك **Unsubscribe** بضغطة واحدة!
