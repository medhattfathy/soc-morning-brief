/**
 * SOC Morning Brief — Google Apps Script Email Backend (Free, Zero CLI, No Domain Needed)
 * Author: Medhat Fathy (medhattfathy)
 * Site:   https://medhattfathy.github.io/soc-morning-brief/
 *
 * Features:
 *   - Anti-fake protection:
 *       1) Email syntax + disposable/test domain blocklist
 *       2) Live DNS MX check (via dns.google) — rejects non-existent domains BEFORE using Gmail quota
 *       3) Double Opt-In: new signups start as "pending" and only become "active" after clicking
 *          the confirmation link sent to their real inbox (unconfirmed rows auto-expire after 48h)
 *       4) CacheService cooldown per email (10 min) + daily cap on pending verification emails
 *   - One-click Unsubscribe endpoint (GET ?action=unsubscribe&email=...&token=...) with SHA-256 token hash
 *   - Twice-daily Digest Broadcast in TWO ways:
 *       A) Built-in Apps Script Time-Driven Triggers calling sendLatestDigestFromGitHub() (Zero GitHub Secrets!)
 *       B) GitHub Actions POSTing { action: "broadcast", token: ADMIN_TOKEN, subject, html }
 *
 *   - Dual mail provider (automatic!):
 *       * Default: Gmail (MailApp, 100 emails/day free)
 *       * Optional upgrade: set BREVO_API_KEY + BREVO_FROM_EMAIL in Script Properties
 *         to switch automatically to Brevo API v3 (300 emails/day free, no custom domain needed!)
 *   - Security:
 *       * No secrets hardcoded in this file (reads BREVO_API_KEY / BREVO_FROM_EMAIL / ADMIN_TOKEN from Script Properties)
 *       * LockService prevents duplicate race-condition rows
 *       * SHA-256 hashed confirm/unsubscribe tokens + constant-time equality check
 *       * Google Sheets formula-injection protection on stored strings
 *       * doGet() never leaks subscriber emails, API keys, or tokens
 */

var CONFIG = {
  SHEET_NAME: "Subscribers",
  SENDER_NAME: "SOC Morning Brief",
  SITE_URL: "https://medhattfathy.github.io/soc-morning-brief/",
  DIGEST_URL: "https://medhattfathy.github.io/soc-morning-brief/data/digest_email.html",
  TIMEZONE: "Africa/Cairo",
  MAX_EMAIL_LEN: 254,
  PENDING_TTL_HOURS: 48,
  EMAIL_COOLDOWN_SEC: 600,       // 10 min per-email resend cooldown
  MAX_PENDING_EMAILS_DAY: 30,    // Gmail default; automatically 60 when Brevo is enabled
  MAX_PENDING_BREVO_DAY: 60,
};

var HEADERS = ["Email", "Language", "SubscribedAt", "TokenHash", "Status", "LastSentAt", "Source"];

// Common disposable / dummy domains blocked immediately (zero email quota spent)
var BLOCKED_DOMAINS = {
  "example.com": 1, "example.org": 1, "example.net": 1, "test.com": 1, "fake.com": 1,
  "mailinator.com": 1, "guerrillamail.com": 1, "guerrillamail.net": 1, "sharklasers.com": 1,
  "10minutemail.com": 1, "10minutemail.net": 1, "temp-mail.org": 1, "tempmail.com": 1,
  "tempmail.net": 1, "yopmail.com": 1, "throwawaymail.com": 1, "trashmail.com": 1,
  "dispostable.com": 1, "getnada.com": 1, "maildrop.cc": 1, "mohmal.com": 1,
  "fakeinbox.com": 1, "mintemail.com": 1, "emailondeck.com": 1, "mailnesia.com": 1,
};

function setupSheet() {
  var sheet = getSheet_();
  Logger.log("Sheet ready: " + sheet.getName() + " | Rows: " + sheet.getLastRow());
  Logger.log("Mail provider: " + getMailProvider_());
  Logger.log("Remaining daily Gmail quota: " + MailApp.getRemainingDailyQuota());
}

function testWelcomeToMe() {
  var me = Session.getActiveUser().getEmail();
  if (!me) {
    throw new Error("Could not detect active user email. Run this manually from the Apps Script editor.");
  }
  sendConfirmEmail_(me, "en", "TEST_TOKEN_PREVIEW");
  Logger.log("Test Confirmation Email sent to " + me);
}

/**
 * Option A (Zero GitHub Secrets!): attach Time-Driven Triggers to this function
 * (e.g., twice daily at 6am-7am and 6pm-7pm Africa/Cairo).
 */
function sendLatestDigestFromGitHub() {
  var url = CONFIG.DIGEST_URL + "?t=" + Math.floor(Date.now() / 60000);
  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var code = resp.getResponseCode();
  if (code !== 200) {
    throw new Error("Failed to fetch digest_email.html (HTTP " + code + ")");
  }
  var html = resp.getContentText("UTF-8");
  var stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd HH:mm");
  var subject = "SOC Morning Brief — " + stamp + " Cairo";
  var result = broadcastDigest_(subject, html);
  Logger.log("Broadcast result: " + JSON.stringify(result));
  return result;
}

/**
 * Web App GET handler:
 *   - ?action=confirm&email=...&token=...     -> confirms Double Opt-In (pending -> active)
 *   - ?action=unsubscribe&email=...&token=... -> unsubscribes safely (active -> unsubscribed)
 *   - no params                               -> safe health check JSON (never leaks emails!)
 */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = String(params.action || "").toLowerCase();
  if (action === "confirm") {
    return handleConfirm_(params.email, params.token);
  }
  if (action === "unsubscribe") {
    return handleUnsubscribe_(params.email, params.token);
  }
  var sheet = getSheet_();
  var provider = getMailProvider_();
  return jsonOut_({
    ok: true,
    service: "soc-morning-brief-gas",
    provider: provider,
    active_subscribers: countByStatus_(sheet, "active"),
    pending_subscribers: countByStatus_(sheet, "pending"),
    remaining_daily_quota: provider === "brevo" ? "300/day (Brevo)" : MailApp.getRemainingDailyQuota(),
    double_opt_in: true,
  });
}

function doPost(e) {
  try {
    var payload = parseBody_(e);
    var action = String(payload.action || "subscribe").toLowerCase().trim();
    if (action === "broadcast") {
      return handleBroadcast_(payload);
    }
    return handleSubscribe_(payload);
  } catch (err) {
    return jsonOut_({ ok: false, error: "Server error: " + String((err && err.message) || err) });
  }
}

function handleSubscribe_(payload) {
  var email = normalizeEmail_(payload.email);
  if (!isValidEmail_(email)) {
    return jsonOut_({ ok: false, error: "invalid_email" });
  }
  var domain = email.split("@")[1];
  if (isBlockedDomain_(domain)) {
    return jsonOut_({ ok: false, error: "invalid_domain" });
  }
  if (!hasMxRecord_(domain)) {
    return jsonOut_({ ok: false, error: "invalid_domain" });
  }

  var lang = String(payload.lang || "en").toLowerCase() === "arz" ? "arz" : "en";
  var source = String(payload.source || "soc-morning-brief").slice(0, 60);

  // Per-email resend cooldown (10 min) so nobody spams verification emails
  var cache = CacheService.getScriptCache();
  var cdKey = "cd_" + sha256Hex_(email).slice(0, 24);
  if (cache.get(cdKey)) {
    return jsonOut_({ ok: true, status: "pending_confirmation", note: "cooldown" });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheet_();
    var existingRow = findRowByEmail_(sheet, email);
    if (existingRow > 0) {
      var curStatus = String(sheet.getRange(existingRow, 5).getValue() || "").toLowerCase();
      if (curStatus === "active") {
        return jsonOut_({ ok: true, status: "already_subscribed" });
      }
    }

    // Protect daily mail quota from spam floods of fake-looking real domains
    var provider = getMailProvider_();
    var pendingCap = provider === "brevo" ? CONFIG.MAX_PENDING_BREVO_DAY : CONFIG.MAX_PENDING_EMAILS_DAY;
    var dayKey = "pcnt_" + Utilities.formatDate(new Date(), "UTC", "yyyyMMdd");
    var sentToday = parseInt(cache.get(dayKey) || "0", 10);
    if (sentToday >= pendingCap || !hasSendQuota_(provider)) {
      return jsonOut_({ ok: false, error: "rate_limited" });
    }

    var rawToken = newRawToken_();
    var tokenHash = sha256Hex_(rawToken);
    var nowIso = new Date().toISOString();

    if (existingRow > 0) {
      sheet.getRange(existingRow, 2, 1, 4).setValues([[safeCell_(lang), safeCell_(nowIso), safeCell_(tokenHash), "pending"]]);
      sheet.getRange(existingRow, 7).setValue(safeCell_(source));
    } else {
      sheet.appendRow([
        safeCell_(email),
        safeCell_(lang),
        safeCell_(nowIso),
        safeCell_(tokenHash),
        "pending",
        "",
        safeCell_(source),
      ]);
    }

    sendConfirmEmail_(email, lang, rawToken);
    cache.put(cdKey, "1", CONFIG.EMAIL_COOLDOWN_SEC);
    cache.put(dayKey, String(sentToday + 1), 86400);
    return jsonOut_({ ok: true, status: "pending_confirmation", confirm_sent: true });
  } finally {
    lock.releaseLock();
  }
}

function handleConfirm_(emailRaw, tokenRaw) {
  var email = normalizeEmail_(emailRaw);
  var token = String(tokenRaw || "").trim();
  if (!isValidEmail_(email) || !token) {
    return htmlStatusPage_(false, "Invalid confirmation link.", "رابط التأكيد غير صالح.");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheet_();
    var row = findRowByEmail_(sheet, email);
    if (row < 2) {
      return htmlStatusPage_(false, "Confirmation link expired or not found. Please subscribe again.", "رابط التأكيد منتهي أو غير موجود. اشترك تاني من الموقع.");
    }
    var status = String(sheet.getRange(row, 5).getValue() || "").toLowerCase();
    if (status === "active") {
      return htmlStatusPage_(true, "Your email is already confirmed! You'll receive the brief at 06:00 & 18:00 Cairo.", "إيميلك متأكد بالفعل! هتوصلك النشرة الساعة 6 ص و 6 م بتوقيت القاهرة.");
    }
    var storedHash = String(sheet.getRange(row, 4).getValue() || "");
    if (!storedHash || !safeEqual_(storedHash, sha256Hex_(token))) {
      return htmlStatusPage_(false, "Invalid or expired confirmation token.", "رمز التأكيد غير صحيح أو منتهي الصلاحية.");
    }

    // Activate subscriber & rotate token for future one-click Unsubscribe
    var unsubToken = newRawToken_();
    sheet.getRange(row, 4).setValue(safeCell_(sha256Hex_(unsubToken)));
    sheet.getRange(row, 5).setValue("active");
    sheet.getRange(row, 3).setValue(safeCell_(new Date().toISOString()));

    return htmlStatusPage_(
      true,
      "Subscription confirmed! You'll receive SOC Morning Brief twice daily (06:00 & 18:00 Cairo).",
      "تم تأكيد اشتراكك بنجاح! هتوصلك نشرة الـ SOC اليومية مرتين كل يوم (6 ص و 6 م بتوقيت القاهرة)."
    );
  } finally {
    lock.releaseLock();
  }
}

function handleUnsubscribe_(emailRaw, tokenRaw) {
  var email = normalizeEmail_(emailRaw);
  var token = String(tokenRaw || "").trim();
  if (!isValidEmail_(email) || !token) {
    return htmlStatusPage_(false, "Invalid unsubscribe link.", "رابط إلغاء الاشتراك غير صالح.");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheet_();
    var row = findRowByEmail_(sheet, email);
    if (row < 2) {
      return htmlStatusPage_(false, "Email not found in subscriber list.", "الإيميل غير موجود في قائمة المشتركين.");
    }
    var storedHash = String(sheet.getRange(row, 4).getValue() || "");
    if (!storedHash || !safeEqual_(storedHash, sha256Hex_(token))) {
      return htmlStatusPage_(false, "Invalid or expired unsubscribe token.", "الرمز غير صحيح أو منتهي الصلاحية.");
    }
    sheet.getRange(row, 5).setValue("unsubscribed");
    return htmlStatusPage_(
      true,
      "You have been unsubscribed from SOC Morning Brief. You can re-subscribe anytime.",
      "تم إلغاء اشتراكك بنجاح من نشرة الـ SOC اليومية. تقدر تشترك تاني في أي وقت."
    );
  } finally {
    lock.releaseLock();
  }
}

function handleBroadcast_(payload) {
  var expected = String(PropertiesService.getScriptProperties().getProperty("ADMIN_TOKEN") || "").trim();
  var provided = String(payload.token || payload.admin_token || "").trim();
  if (!expected || !safeEqual_(expected, provided)) {
    return jsonOut_({ ok: false, error: "unauthorized" });
  }
  var subject = String(payload.subject || "").trim();
  var html = String(payload.html || "").trim();
  if (!subject || !html) {
    return jsonOut_({ ok: false, error: "missing_subject_or_html" });
  }
  return jsonOut_(broadcastDigest_(subject, html));
}

function broadcastDigest_(subject, htmlBody) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_();
    pruneExpiredPending_(sheet);

    var provider = getMailProvider_();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return { ok: true, provider: provider, sent: 0, skipped: 0, total_active: 0, remaining_quota: provider === "brevo" ? "300/day (Brevo)" : MailApp.getRemainingDailyQuota() };
    }

    var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    var nowIso = new Date().toISOString();
    var sent = 0, failed = 0, skippedQuota = 0, totalActive = 0;
    var webAppUrl = getWebAppUrl_();

    for (var i = 0; i < values.length; i++) {
      var email = normalizeEmail_(values[i][0]);
      var lang = String(values[i][1] || "en").toLowerCase() === "arz" ? "arz" : "en";
      var status = String(values[i][4] || "").toLowerCase();
      if (status !== "active" || !isValidEmail_(email)) continue;
      totalActive++;

      if (!hasSendQuota_(provider)) {
        skippedQuota++;
        continue;
      }

      var unsubToken = newRawToken_();
      var unsubHash = sha256Hex_(unsubToken);
      var unsubUrl = webAppUrl
        ? webAppUrl + "?action=unsubscribe&email=" + encodeURIComponent(email) + "&token=" + encodeURIComponent(unsubToken)
        : CONFIG.SITE_URL;

      var personalizedHtml = injectUnsubFooter_(htmlBody, unsubUrl, lang);
      var plain = "SOC Morning Brief\nView online: " + CONFIG.SITE_URL + "\nUnsubscribe: " + unsubUrl;

      try {
        sendEmail_({
          to: email,
          subject: subject,
          body: plain,
          htmlBody: personalizedHtml,
          unsubUrl: unsubUrl,
        });
        sheet.getRange(i + 2, 4).setValue(safeCell_(unsubHash));
        sheet.getRange(i + 2, 6).setValue(safeCell_(nowIso));
        sent++;
      } catch (e) {
        failed++;
      }
    }

    return {
      ok: true,
      provider: provider,
      sent: sent,
      failed: failed,
      skipped_quota: skippedQuota,
      total_active: totalActive,
      remaining_quota: provider === "brevo" ? "300/day (Brevo)" : MailApp.getRemainingDailyQuota(),
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Removes unconfirmed "pending" rows older than PENDING_TTL_HOURS (48h) so random junk never piles up.
 */
function pruneExpiredPending_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  var values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  var cutoffMs = Date.now() - CONFIG.PENDING_TTL_HOURS * 3600000;
  for (var i = values.length - 1; i >= 0; i--) {
    var status = String(values[i][4] || "").toLowerCase();
    if (status !== "pending") continue;
    var ts = Date.parse(String(values[i][2] || ""));
    if (!isNaN(ts) && ts < cutoffMs) {
      sheet.deleteRow(i + 2);
    }
  }
}

function sendConfirmEmail_(email, lang, rawToken) {
  var webAppUrl = getWebAppUrl_();
  var confirmUrl = webAppUrl
    ? webAppUrl + "?action=confirm&email=" + encodeURIComponent(email) + "&token=" + encodeURIComponent(rawToken)
    : CONFIG.SITE_URL;

  var isAr = lang === "arz";
  var subject = isAr
    ? "أكّد اشتراكك في نشرة الـ SOC اليومية — SOC Morning Brief"
    : "Confirm your subscription — SOC Morning Brief";

  var html = isAr
    ? '<div dir="rtl" style="font-family:Segoe UI,Tahoma,Arial,sans-serif;max-width:600px;margin:0 auto;background:#0b1220;color:#e5eefb;padding:28px;border-radius:14px;border:1px solid #1e2d45">' +
      '<h1 style="margin:0 0 10px;color:#38bdf8;font-size:21px">خطوة أخيرة — أكّد إيميلك</h1>' +
      '<p style="color:#cbd5e1;line-height:1.7;font-size:15px">اضغط الزرار اللي تحت عشان تأكّد اشتراكك في <strong>نشرة الـ SOC اليومية</strong> (مرتين يوميًا: 6:00 ص و 6:00 م بتوقيت القاهرة).</p>' +
      '<p style="margin:22px 0"><a href="' + escapeHtml_(confirmUrl) + '" style="display:inline-block;background:#0ea5e9;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:9px">تأكيد الاشتراك ✓</a></p>' +
      '<p style="font-size:12.5px;color:#94a3b8;line-height:1.6">لو إنت مطلبتش الاشتراك ده، تجاهل الرسالة تمامًا ومش هيوصلك أي حاجة. اللينك صالح لمدة 48 ساعة.</p>' +
      '<hr style="border:none;border-top:1px solid #1e2d45;margin:18px 0"/>' +
      '<p style="font-size:12px;color:#64748b;margin:0">SOC Morning Brief · <a href="' + escapeHtml_(CONFIG.SITE_URL) + '" style="color:#38bdf8">' + escapeHtml_(CONFIG.SITE_URL) + '</a></p>' +
      '</div>'
    : '<div dir="ltr" style="font-family:Segoe UI,Tahoma,Arial,sans-serif;max-width:600px;margin:0 auto;background:#0b1220;color:#e5eefb;padding:28px;border-radius:14px;border:1px solid #1e2d45">' +
      '<h1 style="margin:0 0 10px;color:#38bdf8;font-size:21px">One quick step — confirm your email</h1>' +
      '<p style="color:#cbd5e1;line-height:1.65;font-size:15px">Click the button below to confirm your subscription to <strong>SOC Morning Brief</strong> (top 12 security news, CISA KEV &amp; DFIR updates twice daily at 06:00 &amp; 18:00 Cairo).</p>' +
      '<p style="margin:22px 0"><a href="' + escapeHtml_(confirmUrl) + '" style="display:inline-block;background:#0ea5e9;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:9px">Confirm Subscription ✓</a></p>' +
      '<p style="font-size:12.5px;color:#94a3b8;line-height:1.6">If you didn\'t request this, safely ignore this email — you will not be subscribed. This link expires in 48 hours.</p>' +
      '<hr style="border:none;border-top:1px solid #1e2d45;margin:18px 0"/>' +
      '<p style="font-size:12px;color:#64748b;margin:0">SOC Morning Brief · <a href="' + escapeHtml_(CONFIG.SITE_URL) + '" style="color:#38bdf8">' + escapeHtml_(CONFIG.SITE_URL) + '</a></p>' +
      '</div>';

  var plain = isAr
    ? "أكّد اشتراكك في نشرة الـ SOC اليومية:\n" + confirmUrl + "\nلو مطلبتش الاشتراك تجاهل الرسالة."
    : "Confirm your SOC Morning Brief subscription:\n" + confirmUrl + "\nIf you didn't request this, ignore this email.";

  sendEmail_({
    to: email,
    subject: subject,
    body: plain,
    htmlBody: html,
  });
}

/**
 * Dual-provider mail sender:
 *   - Uses Brevo API v3 (300/day free, no custom domain needed) when BOTH Script Properties are set:
 *       BREVO_API_KEY     (from Brevo -> SMTP & API -> API Keys)
 *       BREVO_FROM_EMAIL  (verified sender email in Brevo)
 *   - Otherwise falls back cleanly to Gmail MailApp (100/day free).
 */
function getMailProvider_() {
  var props = PropertiesService.getScriptProperties();
  var key = String(props.getProperty("BREVO_API_KEY") || "").trim();
  var from = String(props.getProperty("BREVO_FROM_EMAIL") || "").trim();
  return (key && from) ? "brevo" : "gmail";
}

function hasSendQuota_(provider) {
  if (provider === "brevo") return true;
  return MailApp.getRemainingDailyQuota() > 0;
}

function sendEmail_(opts) {
  var props = PropertiesService.getScriptProperties();
  var apiKey = String(props.getProperty("BREVO_API_KEY") || "").trim();
  var fromEmail = String(props.getProperty("BREVO_FROM_EMAIL") || "").trim();

  if (apiKey && fromEmail) {
    var payload = {
      sender: { name: CONFIG.SENDER_NAME, email: fromEmail },
      to: [{ email: opts.to }],
      subject: opts.subject,
      htmlContent: opts.htmlBody,
      textContent: opts.body,
    };
    if (opts.unsubUrl) {
      payload.headers = { "List-Unsubscribe": "<" + opts.unsubUrl + ">" };
    }
    var resp = UrlFetchApp.fetch("https://api.brevo.com/v3/smtp/email", {
      method: "post",
      contentType: "application/json",
      headers: { accept: "application/json", "api-key": apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    var code = resp.getResponseCode();
    if (code < 200 || code >= 300) {
      throw new Error("Brevo HTTP " + code + ": " + String(resp.getContentText() || "").slice(0, 200));
    }
    return;
  }

  MailApp.sendEmail({
    to: opts.to,
    subject: opts.subject,
    body: opts.body,
    htmlBody: opts.htmlBody,
    name: CONFIG.SENDER_NAME,
  });
}

function injectUnsubFooter_(html, unsubUrl, lang) {
  var label = lang === "arz" ? "إلغاء الاشتراك" : "Unsubscribe";
  var visit = lang === "arz" ? "افتح النسخة التفاعلية" : "Open interactive site";
  var footer =
    '<div style="max-width:680px;margin:16px auto 0;padding:12px 16px;text-align:center;font-family:Segoe UI,Arial,sans-serif;font-size:12px;color:#64748b">' +
    '<a href="' + escapeHtml_(CONFIG.SITE_URL) + '" style="color:#0ea5e9;text-decoration:none">' + visit + '</a>' +
    ' &nbsp;·&nbsp; ' +
    '<a href="' + escapeHtml_(unsubUrl) + '" style="color:#94a3b8;text-decoration:underline">' + label + '</a>' +
    '</div>';
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, footer + "</body>");
  }
  return html + footer;
}

/**
 * Checks if the domain has valid MX records via Google Public DNS-over-HTTPS.
 * Fail-open ONLY on transient DNS API errors so real users aren't blocked by a DoH blip.
 */
function hasMxRecord_(domain) {
  if (!domain) return false;
  var cache = CacheService.getScriptCache();
  var key = "mx_" + domain;
  var cached = cache.get(key);
  if (cached === "1") return true;
  if (cached === "0") return false;
  try {
    var resp = UrlFetchApp.fetch("https://dns.google/resolve?name=" + encodeURIComponent(domain) + "&type=MX", {
      muteHttpExceptions: true,
    });
    if (resp.getResponseCode() !== 200) return true;
    var data = JSON.parse(resp.getContentText());
    var ok = data.Status === 0 && Array.isArray(data.Answer) && data.Answer.length > 0;
    cache.put(key, ok ? "1" : "0", ok ? 21600 : 1800);
    return ok;
  } catch (e) {
    return true;
  }
}

function isBlockedDomain_(domain) {
  if (!domain) return true;
  var d = domain.toLowerCase();
  if (BLOCKED_DOMAINS[d]) return true;
  var parts = d.split(".");
  if (parts.length > 2) {
    var root = parts.slice(-2).join(".");
    if (BLOCKED_DOMAINS[root]) return true;
  }
  return false;
}

function getSheet_() {
  var sheetId = String(PropertiesService.getScriptProperties().getProperty("SHEET_ID") || "").trim();
  var ss = sheetId ? SpreadsheetApp.openById(sheetId) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Bind this script to a Google Sheet (Extensions -> Apps Script) or set SHEET_ID in Script Properties.");
  }
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getWebAppUrl_() {
  var override = String(PropertiesService.getScriptProperties().getProperty("WEB_APP_URL") || "").trim();
  if (override) return override;
  try { return ScriptApp.getService().getUrl() || ""; } catch (e) { return ""; }
}

function findRowByEmail_(sheet, email) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var col = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < col.length; i++) {
    if (normalizeEmail_(col[i][0]) === email) return i + 2;
  }
  return -1;
}

function countByStatus_(sheet, targetStatus) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  var col = sheet.getRange(2, 5, lastRow - 1, 1).getValues();
  var n = 0;
  for (var i = 0; i < col.length; i++) {
    if (String(col[i][0] || "").toLowerCase() === targetStatus) n++;
  }
  return n;
}

function parseBody_(e) {
  if (e && e.postData && e.postData.contents) {
    var raw = String(e.postData.contents).trim();
    if (raw.charAt(0) === "{") return JSON.parse(raw);
  }
  return (e && e.parameter) || {};
}

function newRawToken_() {
  return Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
}

function normalizeEmail_(s) {
  return String(s || "").trim().toLowerCase();
}

function isValidEmail_(email) {
  if (!email || email.length > CONFIG.MAX_EMAIL_LEN) return false;
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(email);
}

function safeCell_(val) {
  var s = String(val == null ? "" : val);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function sha256Hex_(input) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  var out = [];
  for (var i = 0; i < digest.length; i++) {
    out.push(("0" + (digest[i] & 0xff).toString(16)).slice(-2));
  }
  return out.join("");
}

function safeEqual_(a, b) {
  var sa = String(a || ""), sb = String(b || "");
  var len = Math.max(sa.length, sb.length);
  var diff = sa.length ^ sb.length;
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function escapeHtml_(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function htmlStatusPage_(ok, msgEn, msgAr) {
  var color = ok ? "#22c55e" : "#ef4444";
  var title = ok ? "Confirmed" : "Notice";
  var html =
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + title + ' — SOC Morning Brief</title></head>' +
    '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1220;color:#e5eefb;font-family:Segoe UI,Tahoma,Arial,sans-serif;padding:20px">' +
    '<div style="max-width:480px;background:#111b2e;border:1px solid #1e2d45;border-radius:14px;padding:28px;text-align:center">' +
    '<div style="font-size:36px;color:' + color + ';margin-bottom:10px">' + (ok ? "✓" : "!") + '</div>' +
    '<p style="font-size:15px;line-height:1.6;margin:0 0 12px">' + escapeHtml_(msgEn) + '</p>' +
    '<p dir="rtl" style="font-size:15px;line-height:1.7;color:#cbd5e1;margin:0 0 22px">' + escapeHtml_(msgAr) + '</p>' +
    '<a href="' + escapeHtml_(CONFIG.SITE_URL) + '" style="display:inline-block;background:#0ea5e9;color:#fff;text-decoration:none;font-weight:700;padding:10px 20px;border-radius:8px">Back to SOC Morning Brief</a>' +
    '</div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title + " — SOC Morning Brief");
}
