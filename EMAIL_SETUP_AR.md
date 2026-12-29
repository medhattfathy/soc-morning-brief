# دليل تفعيل الإيميل + Welcome Email (مجاني 100% — بدون CLI ولا دومين ولا Brevo!)

## الخيار الأسهل (الموصى به): **Google Apps Script + Gmail**

> **المميزات:**
> - **صفر حسابات جديدة** (بيشتغل بحساب الـ Gmail بتاعك الحالي).
> - **صفر تنزيل برامج / CLI / Node / Wrangler.**
> - بيحفظ المشتركين في **Google Sheet** خاص بيك.
> - بيبعت **Welcome Email فوري** (إنجليزي أو مصري حسب لغة الزائر) + لينك **Unsubscribe** بضغطة واحدة.
> - **حد Gmail المجاني:** **100 إيميل يوميًا** (يعني مع الإرسال مرتين يوميًا يكفي لحد ~50 مشترك نشط تقريبًا؛ ولو Google Workspace بيبقى 1,500/يوم).

---

### الخطوة 1: اعمل Google Sheet وافتح Apps Script
1. افتح **https://sheets.new** واعمل شيت جديد وسمّيه مثلاً `SOC Brief Subscribers`.
2. من القائمة فوق اضغط **Extensions → Apps Script**.
3. امسح أي كود موجود جوه `Code.gs`، والصق محتوى الملف [`google-apps-script/Code.gs`](google-apps-script/Code.gs) كامل.
4. اضغط **Save** (أيقونة الديسك أو `Ctrl+S`).

### الخطوة 2: هيّئ الشيت وجرّب إيميل الترحيب (اختياري)
1. من القائمة اللي جنب زرار **Run** فوق، اختار `setupSheet` واضغط **Run** → هيطلب منك صلاحية (Authorization):
   - اضغط **Review permissions** → اختار حسابك → لو ظهرت *"Google hasn't verified this app"* اضغط **Advanced → Go to ... (unsafe)** → **Allow** *(ده عادي لأن السكربت بتاعك إنت الشخصي)*.
2. هيعملك تاب اسمها `Subscribers` أوتوماتيك.
3. تقدر تختار `testWelcomeToMe` وتضغط **Run** عشان يبعتلك إيميل ترحيب تجريبي على إيميلك فورًا!

### الخطوة 3: انشر الـ Web App
1. فوق على اليمين اضغط **Deploy → New deployment**.
2. اضغط الترس جنب *Select type* واختار **Web app**.
3. اضبط الخيارات دي بالظبط:
   - **Description:** `SOC Morning Brief Mailer`
   - **Execute as:** **Me**
   - **Who has access:** **Anyone** *(مهم جدًا عشان أي زائر على الموقع يقدر يشترك!)*
4. اضغط **Deploy** وانسخ رابط الـ **Web app URL** (شكله: `https://script.google.com/macros/s/.../exec`).

### الخطوة 4: ابعتلي الرابط عشان أربطه بالموقع
ابعتلي **رابط الـ Web app URL فقط** (آمن تمامًا، مش سر!) وأنا هحطه في `assets/app.js` في:
```js
window.BRIEF_CONFIG = {
  subscribeEndpoint: "https://script.google.com/macros/s/.../exec",
};
```
*(أول ما يتربط، أي زائر يكتب إيميله في الموقع → يتحفظ في الـ Google Sheet → ويوصله Welcome Email في لحظتها!)*

### الخطوة 5: شغّل الإرسال مرتين يوميًا (اختار طريقة واحدة)

#### الطريقة (أ) — الأسهل (من غير GitHub Secrets خالص!): Time Trigger جوه Apps Script
1. جوه Apps Script، افتح أيقونة الساعة **Triggers** على الشمال → **Add Trigger**.
2. اختار:
   - Function: **`sendLatestDigestFromGitHub`**
   - Event source: **Time-driven**
   - Type: **Day timer**
   - Time of day: **6am to 7am** *(توقيت القاهرة)* → **Save**.
3. اعمل Trigger تاني بنفس الخطوات بس الوقت **6pm to 7pm** → **Save**.

**خلاص كده!** مرتين كل يوم هيسحب آخر نسخة من `digest_email.html` من الموقع ويبعتها لكل المشتركين النشطين!

#### الطريقة (ب) — عبر GitHub Actions (لو عايز الإرسال يطلع بعد التحديث مباشرة)
1. جوه Apps Script → **Project Settings (الترس) → Script Properties → Add script property**:
   - Property: `ADMIN_TOKEN`
   - Value: *(باسورد طويل عشوائي — متشاركهوش في أي شات!)*
2. جوه **GitHub Repo → Settings → Secrets and variables → Actions** ضيف:
   - `GAS_WEB_APP_URL` = نفس رابط الـ Web app URL (`/exec`)
   - `GAS_ADMIN_TOKEN` = نفس قيمة `ADMIN_TOKEN`

---

## البدائل التانية (جاهزة في الريبو برضو)
- **Cloudflare Worker + KV + Brevo:** موجود في فولدر `worker/` (300 إيميل يوميًا مجانًا بدون دومين خاص، يحتاج `wrangler`).
- **SMTP مباشر (لإيميلك أو فريقك فقط):** ضيف `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `DIGEST_TO` في GitHub Secrets.
