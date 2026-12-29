/**
 * SOC Morning Brief — Google Apps Script Email Backend (Free, Zero CLI, No Domain Needed)
 * Author: Medhat Fathy (medhattfathy)
 * Site:   https://medhattfathy.github.io/soc-morning-brief/
 *
 * Features:
 *   - Public Subscribe endpoint (POST): stores subscribers in bound Google Sheet ("Subscribers")
 *   - Instant Welcome Email (English or Egyptian Arabic RTL based on user's site language)
 *   - One-click Unsubscribe endpoint (GET ?action=unsubscribe&email=...&token=...) with SHA-256 token hash
 *   - Twice-daily Digest Broadcast in TWO ways (pick either!):
 *       A) Built-in Apps Script Time-Driven Trigger calling sendLatestDigestFromGitHub() (Zero GitHub Secrets!)
 *       B) GitHub Actions POSTing { action: "broadcast", token: ADMIN_TOKEN, subject, html }
 *
 * Security:
 *   - No secrets hardcoded in this file (reads ADMIN_TOKEN from Script Properties if using Mode B)
 *   - LockService prevents duplicate race-condition rows
 *   - SHA-256 hashed unsubscribe tokens + constant-time equality check
 *   - Google Sheets formula-injection protection on stored strings
 *   - doGet() never leaks subscriber emails or tokens
 */

var CONFIG = {
  SHEET_NAME: "Subscribers",
  SENDER_NAME: "SOC Morning Brief",
  SITE_URL: "https://medhattfathy.github.io/soc-morning-brief/",
  DIGEST_URL: "https://medhattfathy.github.io/soc-morning-brief/data/digest_email.html",
  TIMEZONE: "Africa/Cairo",
  MAX_EMAIL_LEN: 254,
};

var HEADERS = ["Email", "Language", "SubscribedAt", "UnsubTokenHash", "Status", "LastSentAt", "Source"];

/**
 * One-click helper: run once from Apps Script editor to initialize the Subscribers tab.
 */
function setupSheet() {
  var sheet = getSheet_();
  Logger.log("Sheet ready: " + sheet.getName() + " | Rows: " + sheet.getLastRow());
  Logger.log("Remaining daily Gmail quota: " + MailApp.getRemainingDailyQuota());
}

/**
 * One-click helper: send a test Welcome Email to your own Google account email.
 */
function testWelcomeToMe() {
  var me = Session.getActiveUser().getEmail();
  if (!me) {
    throw new Error("Could not detect active user email. Run this manually from the Apps Script editor.");
  }
  sendWelcomeEmail_(me, "en", "TEST_TOKEN_PREVIEW");
  Logger.log("Test Welcome Email sent to " + me);
}

/**
 * Option A (Zero GitHub Secrets!): attach a Time-Driven Trigger to this function
 * (e.g., twice daily at 06:00-07:00 and 18:00-19:00 Africa/Cairo).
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
 *   - ?action=unsubscribe&email=...&token=... -> unsubscribes safely and shows bilingual confirmation page
 *   - no params -> safe health check JSON (never leaks emails!)
 */
function doGet(e) {
  var params = (e && e.parameter) || {};
  if (String(params.action || "").toLowerCase() === "unsubscribe") {
    return handleUnsubscribe_(params.email, params.token);
  }
  var sheet = getSheet_();
  var active = countActive_(sheet);
  return jsonOut_({
    ok: true,
    service: "soc-morning-brief-gas",
    active_subscribers: active,
    remaining_daily_quota: MailApp.getRemainingDailyQuota(),
  });
}

/**
 * Web App POST handler:
 *   - Expects JSON body sent as Content-Type: text/plain;charset=utf-8 (avoids browser CORS preflight)
 *     or application/json (from server/Actions), or form-encoded parameters.
 *   - action: "broadcast" (requires ADMIN_TOKEN Script Property)
 *   - default / action: "subscribe" -> adds subscriber + sends instant Welcome Email
 */
function doPost(e) {
  try {
    var payload = parseBody_(e);
    var action = String(payload.action || "subscribe").toLowerCase().trim();

    if (action === "broadcast") {
      return handleBroadcast_(payload);
    }
    return handleSubscribe_(payload);
  } catch (err) {
    return jsonOut_({ ok: false, error: "Server error: " + String(err && err.message || err) });
  }
}

function handleSubscribe_(payload) {
  var email = normalizeEmail_(payload.email);
  if (!isValidEmail_(email)) {
    return jsonOut_({ ok: false, error: "invalid_email" });
  }
  var lang = String(payload.lang || "en").toLowerCase() === "arz" ? "arz" : "en";
  var source = String(payload.source || "soc-morning-brief").slice(0, 60);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheet_();
    var existingRow = findRowByEmail_(sheet, email);
    var rawToken = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
    var tokenHash = sha256Hex_(rawToken);
    var nowIso = new Date().toISOString();

    if (existingRow > 0) {
      var status = String(sheet.getRange(existingRow, 5).getValue() || "").toLowerCase();
      if (status === "active") {
        return jsonOut_({ ok: true, status: "already_subscribed" });
      }
      // Re-activate previously unsubscribed address with a fresh unsubscribe token
      sheet.getRange(existingRow, 2, 1, 4).setValues([[safeCell_(lang), safeCell_(nowIso), safeCell_(tokenHash), "active"]]);
      sheet.getRange(existingRow, 7).setValue(safeCell_(source));
    } else {
      sheet.appendRow([
        safeCell_(email),
        safeCell_(lang),
        safeCell_(nowIso),
        safeCell_(tokenHash),
        "active",
        "",
        safeCell_(source),
      ]);
    }

    var quotaLeft = MailApp.getRemainingDailyQuota();
    if (quotaLeft > 0) {
      sendWelcomeEmail_(email, lang, rawToken);
      return jsonOut_({ ok: true, status: "subscribed", welcome_sent: true });
    }
    return jsonOut_({ ok: true, status: "subscribed", welcome_sent: false, note: "daily_quota_reached" });
  } finally {
    lock.releaseLock();
  }
}

function handleUnsubscribe_(emailRaw, tokenRaw) {
  var email = normalizeEmail_(emailRaw);
  var token = String(tokenRaw || "").trim();
  if (!isValidEmail_(email) || !token) {
    return htmlStatusPage_(false, "Invalid Unsubscribe Link", "رابط إلغاء الاشتراك غير صالح.");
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
    var providedHash = sha256Hex_(token);
    if (!storedHash || !safeEqual_(storedHash, providedHash)) {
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
  var props = PropertiesService.getScriptProperties();
  var expected = String(props.getProperty("ADMIN_TOKEN") || "").trim();
  var provided = String(payload.token || payload.admin_token || "").trim();

  if (!expected || !safeEqual_(expected, provided)) {
    return jsonOut_({ ok: false, error: "unauthorized" });
  }
  var subject = String(payload.subject || "").trim();
  var html = String(payload.html || "").trim();
  if (!subject || !html) {
    return jsonOut_({ ok: false, error: "missing_subject_or_html" });
  }
  var result = broadcastDigest_(subject, html);
  return jsonOut_(result);
}

function broadcastDigest_(subject, htmlBody) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return { ok: true, sent: 0, skipped: 0, total_active: 0, remaining_quota: MailApp.getRemainingDailyQuota() };
    }

    var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    var nowIso = new Date().toISOString();
    var sent = 0;
    var failed = 0;
    var skippedQuota = 0;
    var totalActive = 0;
    var webAppUrl = getWebAppUrl_();

    for (var i = 0; i < values.length; i++) {
      var email = normalizeEmail_(values[i][0]);
      var lang = String(values[i][1] || "en").toLowerCase() === "arz" ? "arz" : "en";
      var status = String(values[i][4] || "").toLowerCase();
      if (status !== "active" || !isValidEmail_(email)) continue;
      totalActive++;

      if (MailApp.getRemainingDailyQuota() <= 0) {
        skippedQuota++;
        continue;
      }

      // Fresh tokenized unsubscribe link requires rotating? NO — rotate only if empty;
      // otherwise append a generic safe unsubscribe instruction if token isn't recoverable
      // (since we store only SHA-256 hash in the Sheet for security!).
      // To give every email a working one-click unsubscribe link, rotate a fresh token only
      // when sending OR include the recipient's unsubscribe URL via fresh token stored hashed!
      var unsubToken = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
      var unsubHash = sha256Hex_(unsubToken);
      var unsubUrl = webAppUrl
        ? webAppUrl + "?action=unsubscribe&email=" + encodeURIComponent(email) + "&token=" + encodeURIComponent(unsubToken)
        : CONFIG.SITE_URL;

      var personalizedHtml = injectUnsubFooter_(htmlBody, unsubUrl, lang);
      var plain = "SOC Morning Brief\nView online: " + CONFIG.SITE_URL + "\nUnsubscribe: " + unsubUrl;

      try {
        MailApp.sendEmail({
          to: email,
          subject: subject,
          body: plain,
          htmlBody: personalizedHtml,
          name: CONFIG.SENDER_NAME,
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
      sent: sent,
      failed: failed,
      skipped_quota: skippedQuota,
      total_active: totalActive,
      remaining_quota: MailApp.getRemainingDailyQuota(),
    };
  } finally {
    lock.releaseLock();
  }
}

function sendWelcomeEmail_(email, lang, rawToken) {
  var webAppUrl = getWebAppUrl_();
  var unsubUrl = webAppUrl
    ? webAppUrl + "?action=unsubscribe&email=" + encodeURIComponent(email) + "&token=" + encodeURIComponent(rawToken)
    : CONFIG.SITE_URL;

  var isAr = lang === "arz";
  var subject = isAr
    ? "أهلاً بيك في نشرة الـ SOC اليومية — SOC Morning Brief"
    : "Welcome to SOC Morning Brief — You're Subscribed!";

  var html = isAr
    ? '<div dir="rtl" style="font-family:Segoe UI,Tahoma,Arial,sans-serif;max-width:600px;margin:0 auto;background:#0b1220;color:#e5eefb;padding:28px;border-radius:14px;border:1px solid #1e2d45">' +
      '<h1 style="margin:0 0 8px;color:#38bdf8;font-size:22px">أهلاً بيك في نشرة الـ SOC اليومية! 🛡️</h1>' +
      '<p style="color:#cbd5e1;line-height:1.7;font-size:15px">تم تأكيد اشتراكك بنجاح. من دلوقتي هيوصلك أهم 12 خبر أمن سيبراني، ثغرات <strong>CISA KEV</strong>، وتقارير <strong>DFIR</strong> من <strong>28 مصدر رسمي</strong> مرتين يوميًا (<strong>6:00 ص و 6:00 م</strong> بتوقيت القاهرة).</p>' +
      '<p style="margin:22px 0"><a href="' + escapeHtml_(CONFIG.SITE_URL) + '" style="display:inline-block;background:#0ea5e9;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:9px">افتح الموقع دلوقتي ↗</a></p>' +
      '<hr style="border:none;border-top:1px solid #1e2d45;margin:20px 0"/>' +
      '<p style="font-size:12px;color:#94a3b8;margin:0">إعداد: Medhat Fathy (medhattfathy) · <a href="' + escapeHtml_(unsubUrl) + '" style="color:#f59e0b">إلغاء الاشتراك بضغطة واحدة</a></p>' +
      '</div>'
    : '<div dir="ltr" style="font-family:Segoe UI,Tahoma,Arial,sans-serif;max-width:600px;margin:0 auto;background:#0b1220;color:#e5eefb;padding:28px;border-radius:14px;border:1px solid #1e2d45">' +
      '<h1 style="margin:0 0 8px;color:#38bdf8;font-size:22px">Welcome to SOC Morning Brief 🛡️</h1>' +
      '<p style="color:#cbd5e1;line-height:1.7;font-size:15px">You are subscribed! Twice daily (<strong>06:00 &amp; 18:00 Cairo</strong>) you will receive the top 12 breaking security stories, <strong>CISA KEV</strong> additions, vendor PSIRTs, and <strong>DFIR</strong> research curated from <strong>28 official sources</strong>.</p>' +
      '<p style="margin:22px 0"><a href="' + escapeHtml_(CONFIG.SITE_URL) + '" style="display:inline-block;background:#0ea5e9;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:9px">Open Live Brief ↗</a></p>' +
      '<hr style="border:none;border-top:1px solid #1e2d45;margin:20px 0"/>' +
      '<p style="font-size:12px;color:#94a3b8;margin:0">Curated by Medhat Fathy (medhattfathy) · <a href="' + escapeHtml_(unsubUrl) + '" style="color:#f59e0b">Unsubscribe in one click</a></p>' +
      '</div>';

  var plain = isAr
    ? "أهلاً بيك في نشرة الـ SOC اليومية!\nهيوصلك التقرير مرتين يومياً (6 ص و 6 م بتوقيت القاهرة).\nالموقع: " + CONFIG.SITE_URL + "\nإلغاء الاشتراك: " + unsubUrl
    : "Welcome to SOC Morning Brief!\nYou will receive the top 12 stories twice daily (06:00 & 18:00 Cairo).\nSite: " + CONFIG.SITE_URL + "\nUnsubscribe: " + unsubUrl;

  MailApp.sendEmail({
    to: email,
    subject: subject,
    body: plain,
    htmlBody: html,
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

function getSheet_() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = String(props.getProperty("SHEET_ID") || "").trim();
  var ss = sheetId ? SpreadsheetApp.openById(sheetId) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Bind this script to a Google Sheet (Extensions -> Apps Script) or set SHEET_ID in Script Properties.");
  }
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getWebAppUrl_() {
  var override = String(PropertiesService.getScriptProperties().getProperty("WEB_APP_URL") || "").trim();
  if (override) return override;
  try {
    return ScriptApp.getService().getUrl() || "";
  } catch (e) {
    return "";
  }
}

function findRowByEmail_(sheet, email) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var col = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < col.length; i++) {
    if (normalizeEmail_(col[i][0]) === email) {
      return i + 2;
    }
  }
  return -1;
}

function countActive_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  var col = sheet.getRange(2, 5, lastRow - 1, 1).getValues();
  var n = 0;
  for (var i = 0; i < col.length; i++) {
    if (String(col[i][0] || "").toLowerCase() === "active") n++;
  }
  return n;
}

function parseBody_(e) {
  if (e && e.postData && e.postData.contents) {
    var raw = String(e.postData.contents).trim();
    if (raw.charAt(0) === "{") {
      return JSON.parse(raw);
    }
  }
  return (e && e.parameter) || {};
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
  var sa = String(a || "");
  var sb = String(b || "");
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
  var title = ok ? "Unsubscribed" : "Notice";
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
