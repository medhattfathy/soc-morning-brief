/**
 * SOC Morning Brief — Cloudflare Worker (KV + Resend)
 * Endpoints:
 *   GET  /health                          -> service health check
 *   POST /subscribe  { email, lang }      -> stores new subscriber in KV & sends instant Welcome Email
 *   GET  /unsubscribe?email=...&token=... -> one-click unsubscribe (constant-time token check)
 *   POST /broadcast  { subject, html }    -> Bearer ADMIN_TOKEN; sends twice-daily digest via Resend Batch API
 * Author: Medhat Fathy (medhattfathy)
 */

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const MAX_BODY_BYTES = 262144; // 256 KB max (bounded payload for digest HTML)
const MAX_SUB_BYTES = 2048;

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGIN || "https://medhattfathy.github.io").replace(/\/+$/, "");
  const isAllowed = origin === allowed || origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:");
  return {
    "Access-Control-Allow-Origin": isAllowed ? origin : allowed,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept",
    "Vary": "Origin",
  };
}

function jsonResp(data, status, request, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(request, env) },
  });
}

function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function constantTimeEqual(a, b) {
  const enc = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(String(a || ""))),
    crypto.subtle.digest("SHA-256", enc.encode(String(b || ""))),
  ]);
  const ba = new Uint8Array(da);
  const bb = new Uint8Array(db);
  let diff = ba.length ^ bb.length;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

async function readJsonBounded(request, maxBytes) {
  const cl = Number(request.headers.get("Content-Length") || 0);
  if (cl > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) { merged.set(ch, offset); offset += ch.byteLength; }
  return JSON.parse(new TextDecoder().decode(merged) || "{}");
}

function welcomeEmailHtml(siteUrl, unsubUrl, lang) {
  if (lang === "arz") {
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:20px;background:#f1f5f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;text-align:right">
  <table role="presentation" width="100%" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;border-collapse:collapse">
    <tr><td style="background:#0f172a;color:#f8fafc;padding:22px 24px">
      <div style="font-size:20px;font-weight:800">أهلاً بيك في نشرة الـ SOC اليومية</div>
      <div style="font-size:12px;color:#94a3b8;margin-top:4px">SOC Morning Brief · by Medhat Fathy (medhattfathy)</div>
    </td></tr>
    <tr><td style="padding:22px 24px;color:#1e293b;font-size:14px;line-height:1.7">
      <p style="margin:0 0 12px">تمام يا بطل — اشتراكك اتفعّل بنجاح!</p>
      <p style="margin:0 0 12px">من دلوقتي هيوصلك على الإيميل ده أهم <strong>12 خبر وثغرة مستغلة (CISA KEV) وتقارير DFIR</strong> مرتين كل يوم أوتوماتيك: <strong>6:00 صباحًا و 6:00 مساءً بتوقيت القاهرة</strong>.</p>
      <p style="margin:18px 0"><a href="${escHtml(siteUrl)}" style="display:inline-block;background:#0284c7;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">افتح الموقع دلوقتي</a></p>
      <p style="margin:18px 0 0;font-size:11.5px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px">لو حبيت تلغي الاشتراك في أي وقت: <a href="${escHtml(unsubUrl)}" style="color:#dc2626">إلغاء الاشتراك بضغطة واحدة</a></p>
    </td></tr>
  </table>
</body></html>`;
  }
  return `<!DOCTYPE html><html lang="en" dir="ltr"><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:20px;background:#f1f5f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif">
  <table role="presentation" width="100%" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;border-collapse:collapse">
    <tr><td style="background:#0f172a;color:#f8fafc;padding:22px 24px">
      <div style="font-size:20px;font-weight:800">Welcome to SOC Morning Brief</div>
      <div style="font-size:12px;color:#94a3b8;margin-top:4px">Curated automatically by Medhat Fathy (medhattfathy)</div>
    </td></tr>
    <tr><td style="padding:22px 24px;color:#1e293b;font-size:14px;line-height:1.65">
      <p style="margin:0 0 12px">You're subscribed! No further action is needed.</p>
      <p style="margin:0 0 12px">You'll receive the top <strong>12 security news items, CISA KEV vulnerabilities, vendor PSIRTs, and DFIR write-ups</strong> twice daily at <strong>06:00 &amp; 18:00 Cairo time</strong>.</p>
      <p style="margin:18px 0"><a href="${escHtml(siteUrl)}" style="display:inline-block;background:#0284c7;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">Open Live Brief</a></p>
      <p style="margin:18px 0 0;font-size:11.5px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px">Unsubscribe anytime with one click: <a href="${escHtml(unsubUrl)}" style="color:#dc2626">Unsubscribe</a></p>
    </td></tr>
  </table>
</body></html>`;
}

async function sendResendEmail(env, payload) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`RESEND_${res.status}: ${errText.slice(0, 200)}`);
  }
  return res.json();
}

async function sendResendBatch(env, items) {
  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(items),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`RESEND_BATCH_${res.status}: ${errText.slice(0, 200)}`);
  }
  return res.json();
}

function appendUnsubFooter(html, unsubUrl) {
  const bar = `<div style="text-align:center;font-size:11px;color:#64748b;padding:12px 10px">Don't want these emails? <a href="${escHtml(unsubUrl)}" style="color:#dc2626">Unsubscribe</a></div>`;
  return html.includes("</body>") ? html.replace("</body>", `${bar}</body>`) : `${html}${bar}`;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return jsonResp({ ok: true, service: "soc-morning-brief-mailer" }, 200, request, env);
    }

    // 1) POST /subscribe — save new email & send instant Welcome Email
    if (url.pathname === "/subscribe" && request.method === "POST") {
      try {
        const body = await readJsonBounded(request, MAX_SUB_BYTES);
        const email = String(body.email || "").trim().toLowerCase();
        const lang = body.lang === "arz" ? "arz" : "en";
        if (!EMAIL_RE.test(email)) {
          return jsonResp({ ok: false, error: "Invalid email address" }, 400, request, env);
        }
        const key = `sub:${email}`;
        const existing = await env.SUBSCRIBERS.get(key);
        if (existing) {
          console.log(JSON.stringify({ event: "subscribe_duplicate" }));
          return jsonResp({ ok: true, alreadySubscribed: true }, 200, request, env);
        }

        const token = crypto.randomUUID();
        const rec = { email, lang, token, createdAt: new Date().toISOString() };
        const unsubUrl = `${url.origin}/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
        const siteUrl = env.SITE_URL || "https://medhattfathy.github.io/soc-morning-brief/";

        await env.SUBSCRIBERS.put(key, JSON.stringify(rec));
        await sendResendEmail(env, {
          from: env.FROM_EMAIL,
          to: [email],
          subject: lang === "arz" ? "أهلاً بيك في نشرة الـ SOC اليومية" : "Welcome to SOC Morning Brief",
          html: welcomeEmailHtml(siteUrl, unsubUrl, lang),
          headers: { "List-Unsubscribe": `<${unsubUrl}>` },
        });
        console.log(JSON.stringify({ event: "subscribe_ok", lang }));
        return jsonResp({ ok: true, welcomeSent: true }, 200, request, env);
      } catch (err) {
        const msg = String(err?.message || err);
        console.error(JSON.stringify({ event: "subscribe_error", error: msg }));
        if (msg === "PAYLOAD_TOO_LARGE") {
          return jsonResp({ ok: false, error: "Payload too large" }, 413, request, env);
        }
        return jsonResp({ ok: false, error: "Could not complete subscription" }, 502, request, env);
      }
    }

    // 2) GET /unsubscribe?email=...&token=...
    if (url.pathname === "/unsubscribe" && request.method === "GET") {
      const email = String(url.searchParams.get("email") || "").trim().toLowerCase();
      const token = String(url.searchParams.get("token") || "").trim();
      if (!EMAIL_RE.test(email) || !token) {
        return new Response("<h3>Invalid unsubscribe link.</h3>", { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      const key = `sub:${email}`;
      const raw = await env.SUBSCRIBERS.get(key);
      if (!raw) {
        return new Response("<h3>You are already unsubscribed.</h3>", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      const rec = JSON.parse(raw);
      const valid = await constantTimeEqual(rec.token, token);
      if (!valid) {
        return new Response("<h3>Invalid or expired token.</h3>", { status: 403, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      await env.SUBSCRIBERS.delete(key);
      console.log(JSON.stringify({ event: "unsubscribe_ok" }));
      return new Response(
        `<!DOCTYPE html><html lang="en"><body style="font-family:system-ui;padding:40px;text-align:center;background:#0b1220;color:#e2e8f0"><h2>Unsubscribed</h2><p>You won't receive further emails from SOC Morning Brief.</p><p><a href="${escHtml(env.SITE_URL || "https://medhattfathy.github.io/soc-morning-brief/")}" style="color:#38bdf8">Back to site</a></p></body></html>`,
        { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    // 3) POST /broadcast — triggered twice daily by GitHub Actions (Bearer ADMIN_TOKEN)
    if (url.pathname === "/broadcast" && request.method === "POST") {
      const auth = request.headers.get("Authorization") || "";
      const provided = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
      if (!env.ADMIN_TOKEN || !(await constantTimeEqual(provided, env.ADMIN_TOKEN))) {
        return jsonResp({ ok: false, error: "Unauthorized" }, 401, request, env);
      }
      try {
        const body = await readJsonBounded(request, MAX_BODY_BYTES);
        const subject = String(body.subject || "SOC Morning Brief").slice(0, 140);
        const baseHtml = String(body.html || "");
        if (!baseHtml) return jsonResp({ ok: false, error: "Missing html" }, 400, request, env);

        const subs = [];
        let cursor;
        do {
          const page = await env.SUBSCRIBERS.list({ prefix: "sub:", cursor });
          for (const k of page.keys) {
            const raw = await env.SUBSCRIBERS.get(k.name);
            if (raw) {
              try { subs.push(JSON.parse(raw)); } catch {}
            }
          }
          cursor = page.list_complete ? undefined : page.cursor;
        } while (cursor);

        let sent = 0, failed = 0;
        for (let i = 0; i < subs.length; i += 100) {
          const chunk = subs.slice(i, i + 100).map((s) => {
            const unsubUrl = `${url.origin}/unsubscribe?email=${encodeURIComponent(s.email)}&token=${encodeURIComponent(s.token)}`;
            return {
              from: env.FROM_EMAIL,
              to: [s.email],
              subject,
              html: appendUnsubFooter(baseHtml, unsubUrl),
              headers: { "List-Unsubscribe": `<${unsubUrl}>` },
            };
          });
          try {
            await sendResendBatch(env, chunk);
            sent += chunk.length;
          } catch (err) {
            failed += chunk.length;
            console.error(JSON.stringify({ event: "broadcast_chunk_error", error: String(err?.message || err) }));
          }
        }
        console.log(JSON.stringify({ event: "broadcast_done", total: subs.length, sent, failed }));
        return jsonResp({ ok: true, total: subs.length, sent, failed }, 200, request, env);
      } catch (err) {
        console.error(JSON.stringify({ event: "broadcast_error", error: String(err?.message || err) }));
        return jsonResp({ ok: false, error: "Broadcast failed" }, 502, request, env);
      }
    }

    return jsonResp({ ok: false, error: "Not found" }, 404, request, env);
  },
};
