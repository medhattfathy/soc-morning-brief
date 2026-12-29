# Email Subscription Setup Guide — Google Apps Script + Gmail

Free, zero-CLI, no custom domain required. Runs directly on your Gmail account and stores subscribers in a private Google Sheet.

## Highlights
- **Zero extra accounts or CLI tools** (uses your existing Gmail + Google Sheets).
- **Private subscriber list** stored in your own Google Sheet (`Subscribers` tab).
- **Instant bilingual Welcome Email** (English or Egyptian Arabic RTL based on the visitor's active language).
- **One-click Unsubscribe** secured with SHA-256 hashed tokens.
- **Sheets Formula Injection protection** + `LockService` duplicate protection.
- **Fake-email protection (Double Opt-In + DNS MX):** Validates syntax, blocks disposable domains, verifies domain MX records via `dns.google` before spending quota, and stores new signups as `pending` until the user clicks the confirmation link in their real inbox (unconfirmed rows auto-expire after 48h). Includes a 10-minute resend cooldown and daily pending email cap.
- **Daily quota:** Free Gmail allows **100 sent emails/day** (resets every 24h — NOT 100 total subscribers). With twice-daily delivery, that covers **~50 active subscribers/day**; once-daily covers ~100/day. Google Workspace allows **1,500/day**.

---

## Step 1: Create the Google Sheet & Apps Script
1. Open [sheets.new](https://sheets.new) and rename the spreadsheet to **`SOC Brief Subscribers`**.
2. Go to **Extensions → Apps Script**.
3. Replace the default `Code.gs` content with [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
4. Rename the Apps Script project to **`SOC Morning Brief Mailer`** and press **Save**.

## Step 2: Initialize the Sheet (Optional Test)
1. In the function dropdown, select **`setupSheet`** and click **Run**.
2. Approve permissions (**Review permissions → your Google account → Advanced → Go to SOC Morning Brief Mailer (unsafe) → Allow**).
3. A **`Subscribers`** tab is created automatically and the execution log shows your remaining daily Gmail quota.
4. *(Optional)* Run **`testWelcomeToMe`** to send a test welcome email to your own inbox.

## Step 3: Deploy as Web App
1. Click **Deploy → New deployment**.
2. Click the gear icon next to *Select type* → choose **Web app**.
3. Set:
   - **Description:** `SOC Morning Brief Mailer`
   - **Execute as:** **`Me`**
   - **Who has access:** **`Anyone`** *(required so site visitors can subscribe without logging into Google; nobody can view your Sheet, emails, or code)*
4. Click **Deploy**, complete **Authorize access** if prompted, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

## Step 4: Connect to the Site
Set the Web App `/exec` URL in [`assets/app.js`](assets/app.js):
```js
window.BRIEF_CONFIG = {
  subscribeEndpoint: "https://script.google.com/macros/s/.../exec",
};
```
Commit and push to `main`. GitHub Pages automatically deploys the live Subscribe form.

## Step 5: Schedule Twice-Daily Digests

### Option A — Built-in Apps Script Triggers (Zero GitHub Secrets)
1. Open **Triggers** (clock icon) → **Add Trigger**.
2. Create two triggers for **`sendLatestDigestFromGitHub`** (`Deployment: Head`, `Time-driven`, `Day timer`):
   - **6am to 7am** (project timezone: `Africa/Cairo`)
   - **6pm to 7pm** (project timezone: `Africa/Cairo`)

### Option B — Trigger from GitHub Actions
1. In Apps Script → **Project Settings → Script Properties**, add `ADMIN_TOKEN` (a long random secret — never commit it).
2. In **GitHub Repo → Settings → Secrets and variables → Actions**, add:
   - `GAS_WEB_APP_URL` = your Web App `/exec` URL
   - `GAS_ADMIN_TOKEN` = the same `ADMIN_TOKEN` value

---

## Where to View Subscribers
- **Full list (emails, language, status, timestamps):** Open the **`Subscribers`** tab inside your private Google Sheet.
- **Quick count & remaining quota (no emails exposed):** Open your Web App `/exec` URL in a browser to see JSON:
  ```json
  { "ok": true, "service": "soc-morning-brief-gas", "active_subscribers": 0, "remaining_daily_quota": 100 }
  ```

---

## Optional Upgrade: 300 Emails/Day Free via Brevo (Zero Code Change!)
The same Apps Script automatically switches from Gmail (`100/day`) to **Brevo API v3 (`300/day`, free forever, no custom domain needed)** as soon as you add two Script Properties:
1. Sign up free at [brevo.com](https://www.brevo.com/) (**Sign up free** — skip paid plans).
2. Verify your Gmail address under **Senders, Domains & Dedicated IPs → Senders**.
3. Create an API key under **SMTP & API → API Keys** *(never commit or paste it in chat!)*.
4. In **Apps Script → Project Settings → Script Properties**, add:
   - `BREVO_API_KEY` = your Brevo API key
   - `BREVO_FROM_EMAIL` = your verified sender Gmail address
5. Open your Web App `/exec` URL — JSON now shows `"provider": "brevo"`!

---

## Optional Fallback: Direct SMTP
To send digests solely to your own inbox or a small team via GitHub Actions, set `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and `DIGEST_TO` (plus optional `SMTP_PORT`, `DIGEST_FROM`) in GitHub Secrets.
