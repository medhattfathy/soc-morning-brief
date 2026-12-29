# SOC Morning Brief — نشرة الـ SOC اليومية

Automated threat brief for **SOC**, **DFIR**, and **Threat Hunting** analysts — aggregating **37 official security news, CISA KEV, vendor PSIRT, and DFIR research feeds** via **GitHub Actions** (**site updates hourly · email digest once daily at 06:00 Cairo**), free and serverless.

**Live Site:** https://medhattfathy.github.io/soc-morning-brief/  
**Language:** English default (LTR) with one-click **`مصري`** (Egyptian Arabic RTL) toggle  
**Author:** Medhat Fathy (`medhattfathy`)

## Official Sources (37 Feeds)
- **Vulns & Advisories:** CISA KEV (JSON) · CISA Advisories · Microsoft MSRC · Zero Day Initiative (ZDI) · Fortinet PSIRT · Palo Alto PSIRT
- **Breaking News:** The Hacker News · BleepingComputer · Krebs on Security · Dark Reading · SecurityWeek · The Record · SANS ISC
- **Research, DFIR & Detection:** The DFIR Report · Palo Alto Unit 42 · Microsoft Security Blog · CrowdStrike Blog · Cisco Talos · Elastic Security Labs · Huntress · Red Canary · SentinelOne Labs · Rapid7 · Google Cloud Threat Intel · Sophos News · ESET WeLiveSecurity · F5 Labs · AWS Security Blog · SigmaHQ Releases · GitHub Security Blog · Wiz Research · SpecterOps Blog · Datadog Security Labs · Proofpoint Threat Insight · Check Point Research · Securelist (Kaspersky) · Arctic Wolf Labs

## Email Subscription & Twice-Daily Digest
See [`EMAIL_SETUP.md`](EMAIL_SETUP.md) for setup guides:
1. **Google Apps Script + Gmail (active — zero CLI, no domain, free):** [`google-apps-script/Code.gs`](google-apps-script/Code.gs) — stores subscribers in Google Sheets, sends instant bilingual Welcome Emails, one-click SHA-256 Unsubscribe, and twice-daily broadcasts.
2. **Direct SMTP via GitHub Secrets:** optional fallback for personal/team inbox delivery.
