# دليل إعداد الإيميل — SOC Morning Brief

> **ملحوظة أمان مهمة:** GitHub Pages موقع Static لا يخزّن إيميلات الزوار ولا يرسل SMTP مباشرة. **لا تضع أي إيميلات أو كلمات مرور داخل ملفات الريبو.**

---

## أولًا: إرسال النشرة مرتين يوميًا لإيميلك (أو فريقك) — مجاني 100%

الـ workflow (`update.yml`) جاهز بالفعل ومرتبط بسكريبت `scripts/send_digest.py`. كل المطلوب إضافة هذه الـ **Repository Secrets** من:
`Settings → Secrets and variables → Actions → New repository secret`

| Secret | مثال (Gmail App Password) | الوصف |
| --- | --- | --- |
| `SMTP_HOST` | `smtp.gmail.com` | سيرفر SMTP |
| `SMTP_PORT` | `587` | البورت (`587` TLS أو `465` SSL) |
| `SMTP_USER` | `yourname@gmail.com` | بريد الإرسال |
| `SMTP_PASS` | `xxxx xxxx xxxx xxxx` | **App Password** (وليس كلمة المرور العادية!) |
| `DIGEST_TO` | `you@domain.com,team@domain.com` | المستلمين (افصل بينهم بفاصلة) |
| `DIGEST_FROM` | `SOC Brief <yourname@gmail.com>` | *(اختياري)* اسم المرسل |

> لتفعيل **Gmail App Password**: فعّل 2-Step Verification في حساب Google ثم افتح App Passwords وأنشئ كلمة مرور باسم `SOC Brief`.  
> أو استخدم أي مزود SMTP مجاني زي **Brevo** أو **Resend**.

بمجرد حفظ الـ Secrets، أي تشغيل قادم للـ workflow (6 ص و 6 م بتوقيت القاهرة، أو تشغيل يدوي من تاب **Actions**) هيبعتلك نسخة HTML عربية RTL فيها أهم 12 خبر وثغرات CVE!

---

## ثانيًا: فتح نموذج الاشتراك على الموقع لأي زائر عام

افتح `assets/app.js` وعدّل أول سطر:

```js
window.BRIEF_CONFIG = {
  subscribeEndpoint: "https://your-endpoint.example/subscribe",
};
```

تقدر تستخدم أي خدمة تستقبل POST JSON (`{ "email": "..." }`):
- **Formspree / Brevo / Buttondown** (بدون كود backend)
- أو **Cloudflare Worker + KV / D1 + Email Service** (تحكم كامل وقائمة مشتركين خاصة + إلغاء اشتراك).
