# دليل تفعيل الإيميل + Welcome Email — SOC Morning Brief

## الطريقة 1 (الموصى بها — للجميع + إيميل ترحيب فوري): **Cloudflare Worker + KV + Resend**

الكود جاهز بالكامل في مجلد [`worker/`](worker/)! خطوات التفعيل لمرة واحدة (~3 دقايق):

### 1. حساب مجاني على Resend (لإرسال الإيميلات)
1. افتح https://resend.com واعمل حساب مجاني (يسمح بـ 100 إيميل يوميًا / 3,000 شهريًا مجانًا).
2. انسخ الـ **API Key** (`re_...`).
   > **مهم:** بدون دومين خاص موثّق في Resend، الإرسال باستخدام `onboarding@resend.dev` مسموح **لإيميل حسابك فقط** كـ test. عشان تبعت لأي إيميل زائر في العالم، اربط أي دومين خاص بيك (DNS Records بسيطة) وغيّر `FROM_EMAIL` في `worker/wrangler.jsonc`.

### 2. نشر الـ Cloudflare Worker + KV
من جوه فولدر `worker/` (بعد إنشاء حساب مجاني على https://dash.cloudflare.com):

```bash
npm install -g wrangler
wrangler login
wrangler kv namespace create SUBSCRIBERS
```
انسخ الـ `id` اللي هيطلعلك وحطه مكان `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` في `worker/wrangler.jsonc`.

بعدها حط الـ Secrets (مش بتتحط في GitHub أبدًا!):
```bash
wrangler secret put RESEND_API_KEY   # الصق مفتاح Resend
wrangler secret put ADMIN_TOKEN      # أي كلمة سر قوية عشوائية للـ broadcast
wrangler deploy
```
هيديك رابط زي: `https://soc-morning-brief-mailer.<subdomain>.workers.dev`

### 3. ربط الرابط بالموقع و GitHub Actions
1. افتح `assets/app.js` وحط الرابط في أول ملف:
   ```js
   window.BRIEF_CONFIG = {
     subscribeEndpoint: "https://soc-morning-brief-mailer.<subdomain>.workers.dev/subscribe",
   };
   ```
2. في GitHub: `Settings → Secrets and variables → Actions` ضيف اتنين Secrets:
   - `WORKER_BROADCAST_URL` = `https://soc-morning-brief-mailer.<subdomain>.workers.dev`
   - `WORKER_ADMIN_TOKEN` = نفس قيمة `ADMIN_TOKEN`

**كده خلصت!** أي حد يكتب إيميله في الموقع → يوصله **Welcome Email فوري** (إنجليزي أو مصري حسب اللغة اللي فاتحها!) → وبعدها التقرير أوتوماتيك **6 ص و 6 م بتوقيت القاهرة** مع لينك **Unsubscribe** بضغطة واحدة!

---

## الطريقة 2 (لإيميلك الشخصي أو فريقك فقط — بدون Cloudflare)
ضيف في `GitHub Secrets`:
`SMTP_HOST` (`smtp.gmail.com`), `SMTP_PORT` (`587`), `SMTP_USER`, `SMTP_PASS` (App Password), `DIGEST_TO` (مفصولة بفاصلة).
