#!/usr/bin/env python3
"""SOC Morning Brief — Official RSS / Atom / JSON Feed Aggregator.
Pure Python stdlib (zero external pip dependencies).
Pulls 37 public official security news, CVE/KEV, vendor PSIRT, and DFIR/detection blogs.
Generates:
  - data/brief.json        (7-day rolling archive + source health + stats)
  - data/digest_email.html (HTML email digest ready for Apps Script / SMTP)
  - data/feed.xml          (RSS 2.0 feed of top 30 stories for Slack / Teams / Feedly / n8n)
Author: Medhat Fathy (medhattfathy)
"""
from __future__ import annotations

import datetime as dt
import email.utils
import hashlib
import html
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
BRIEF_PATH = DATA_DIR / "brief.json"
DIGEST_HTML_PATH = DATA_DIR / "digest_email.html"
RSS_PATH = DATA_DIR / "feed.xml"

UA = "SOC-Morning-Brief/1.0 (+https://github.com/medhattfathy/soc-morning-brief)"
TIMEOUT = 18
MAX_PER_FEED = 20
KEEP_DAYS = 7

# Curated official public feeds (RSS / Atom / JSON) — zero scraping, zero anti-bot bypass
FEEDS: list[dict[str, str]] = [
    # --- Priority 1: Exploited Vulns & Advisories ---
    {"id": "cisa-kev", "name": "CISA KEV (Exploited)", "cat": "cve", "type": "cisa_kev",
     "url": "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"},
    {"id": "cisa-adv", "name": "CISA Advisories", "cat": "cve", "type": "xml",
     "url": "https://www.cisa.gov/cybersecurity-advisories/all.xml"},
    {"id": "msrc", "name": "Microsoft MSRC", "cat": "cve", "type": "xml",
     "url": "https://api.msrc.microsoft.com/update-guide/rss"},
    {"id": "zdi", "name": "Zero Day Initiative (ZDI)", "cat": "cve", "type": "xml",
     "url": "https://www.zerodayinitiative.com/rss/published/"},
    {"id": "fortiguard-psirt", "name": "Fortinet PSIRT", "cat": "cve", "type": "xml",
     "url": "https://filestore.fortinet.com/fortiguard/rss/ir.xml"},
    # --- Priority 2: Breaking Security News ---
    {"id": "thn", "name": "The Hacker News", "cat": "news", "type": "xml",
     "url": "https://feeds.feedburner.com/TheHackersNews"},
    {"id": "bleeping", "name": "BleepingComputer", "cat": "news", "type": "xml",
     "url": "https://www.bleepingcomputer.com/feed/"},
    {"id": "krebs", "name": "Krebs on Security", "cat": "news", "type": "xml",
     "url": "https://krebsonsecurity.com/feed/"},
    {"id": "darkreading", "name": "Dark Reading", "cat": "news", "type": "xml",
     "url": "https://www.darkreading.com/rss.xml"},
    {"id": "securityweek", "name": "SecurityWeek", "cat": "news", "type": "xml",
     "url": "https://www.securityweek.com/feed/"},
    {"id": "record", "name": "The Record", "cat": "news", "type": "xml",
     "url": "https://therecord.media/feed"},
    {"id": "sans-isc", "name": "SANS ISC Diary", "cat": "news", "type": "xml",
     "url": "https://isc.sans.edu/rssfeed.xml"},
    # --- Priority 3: SOC / DFIR / Detection Engineering Blogs ---
    {"id": "dfir-report", "name": "The DFIR Report", "cat": "research", "type": "xml",
     "url": "https://thedfirreport.com/feed/"},
    {"id": "unit42", "name": "Palo Alto Unit 42", "cat": "research", "type": "xml",
     "url": "https://unit42.paloaltonetworks.com/feed/"},
    {"id": "ms-sec", "name": "Microsoft Security Blog", "cat": "research", "type": "xml",
     "url": "https://www.microsoft.com/en-us/security/blog/feed/"},
    {"id": "crowdstrike", "name": "CrowdStrike Blog", "cat": "research", "type": "xml",
     "url": "https://www.crowdstrike.com/en-us/blog/feed/"},
    {"id": "talos", "name": "Cisco Talos", "cat": "research", "type": "xml",
     "url": "https://blog.talosintelligence.com/rss/"},
    {"id": "elastic-sec", "name": "Elastic Security Labs", "cat": "research", "type": "xml",
     "url": "https://www.elastic.co/security-labs/rss/feed.xml"},
    {"id": "huntress", "name": "Huntress Blog", "cat": "research", "type": "xml",
     "url": "https://www.huntress.com/blog/rss.xml"},
    {"id": "redcanary", "name": "Red Canary Blog", "cat": "research", "type": "xml",
     "url": "https://redcanary.com/blog/feed/"},
    {"id": "sentinelone", "name": "SentinelOne Labs", "cat": "research", "type": "xml",
     "url": "https://www.sentinelone.com/labs/feed/"},
    {"id": "rapid7", "name": "Rapid7 Blog", "cat": "research", "type": "xml",
     "url": "https://www.rapid7.com/blog/rss/"},
    {"id": "mandiant", "name": "Google Cloud Threat Intel", "cat": "research", "type": "xml",
     "url": "https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/"},
    {"id": "sophos-news", "name": "Sophos News", "cat": "research", "type": "xml",
     "url": "https://news.sophos.com/feed/"},
    {"id": "welivesec", "name": "ESET WeLiveSecurity", "cat": "research", "type": "xml",
     "url": "https://www.welivesecurity.com/en/rss/feed/"},
    {"id": "sigma-rel", "name": "SigmaHQ Releases", "cat": "detection", "type": "xml",
     "url": "https://github.com/SigmaHQ/sigma/releases.atom"},
    {"id": "f5-labs", "name": "F5 Labs", "cat": "research", "type": "xml",
     "url": "https://www.f5.com/labs/rss-feeds/all.xml"},
    {"id": "aws-sec", "name": "AWS Security Blog", "cat": "cloud", "type": "xml",
     "url": "https://aws.amazon.com/blogs/security/feed/"},
    # --- Priority 4: Added Official PSIRT, Cloud, Identity & Threat Intel ---
    {"id": "palo-psirt", "name": "Palo Alto PSIRT", "cat": "cve", "type": "xml",
     "url": "https://security.paloaltonetworks.com/rss.xml"},
    {"id": "github-sec-blog", "name": "GitHub Security Blog", "cat": "research", "type": "xml",
     "url": "https://github.blog/security/feed/"},
    {"id": "wiz", "name": "Wiz Research", "cat": "cloud", "type": "xml",
     "url": "https://www.wiz.io/feed/rss.xml"},
    {"id": "specterops", "name": "SpecterOps Blog", "cat": "detection", "type": "xml",
     "url": "https://specterops.io/feed/"},
    {"id": "datadog-sec", "name": "Datadog Security Labs", "cat": "cloud", "type": "xml",
     "url": "https://securitylabs.datadoghq.com/rss/feed.xml"},
    {"id": "proofpoint", "name": "Proofpoint Threat Insight", "cat": "research", "type": "xml",
     "url": "https://www.proofpoint.com/us/rss.xml"},
    {"id": "checkpoint", "name": "Check Point Research", "cat": "research", "type": "xml",
     "url": "https://research.checkpoint.com/feed/"},
    {"id": "securelist", "name": "Securelist (Kaspersky)", "cat": "research", "type": "xml",
     "url": "https://securelist.com/feed/"},
    {"id": "arcticwolf", "name": "Arctic Wolf Labs", "cat": "research", "type": "xml",
     "url": "https://arcticwolf.com/feed/"},
]

STACK_RULES: list[tuple[str, str]] = [
    ("microsoft", r"\b(microsoft|defender|mde|entra|azure|office\s*365|o365|m365|exchange|sharepoint|sentinel|windows|powershell|active directory|kerberos|intune|copilot)\b"),
    ("crowdstrike", r"\b(crowdstrike|falcon|fql|logscale)\b"),
    ("paloalto", r"\b(palo\s*alto|pan-os|cortex\s*xdr|globalprotect|unit\s*42)\b"),
    ("fortinet", r"\b(fortinet|fortigate|fortiweb|fortimail|fortisiem|fortios|fortimanager|fortianalyzer)\b"),
    ("f5", r"\b(f5|big-ip|bigip|f5\s*asm|nginx)\b"),
    ("cisco", r"\b(cisco|asa|ios-xe|talos|ise|firepower|anyconnect|webex)\b"),
    ("aws-cloud", r"\b(aws|amazon|cloudtrail|guardduty|s3|ec2|iam|lambda|gcp|google cloud|kubernetes|docker)\b"),
    ("oracle", r"\b(oracle|weblogic|peoplesoft|mysql)\b"),
    ("sentinelone", r"\b(sentinelone|rapid7|velociraptor|elastic|splunk|qradar|logrhythm)\b"),
    ("waf-web", r"\b(waf|sql\s*injection|sqli|xss|ssrf|rce|deserialization|tomcat|iis|apache|wordpress|api\s*security|cloudflare|akamai|imperva)\b"),
    ("ransomware", r"\b(ransomware|extortion|lockbit|alphv|akira|clop|qilin|rhysida|phishing|infostealer|stealer|clickfix|lumma|bec|business email)\b"),
]

CVE_RE = re.compile(r"\bCVE-\d{4}-\d{4,7}\b", re.IGNORECASE)
TAG_RE = re.compile(r"<[^>]+>")
RULE_RE = re.compile(r"\b(sigma\s+rules?|yara\s+rules?|snort\s+rules?|suricata\s+rules?|kql\s+quer(?:y|ies)|spl\s+quer(?:y|ies)|hunting\s+quer(?:y|ies)|detection\s+rules?|analytic\s+rules?|new\s+detections?|detection\s+engineering)\b", re.IGNORECASE)
POC_RE = re.compile(r"\b(poc|proof[\s-]of[\s-]concept|exploit\s+code|public\s+exploit|github\s+exploit|metasploit\s+module|nuclei\s+template)\b", re.IGNORECASE)


def detect_signals(title: str, summary: str, feed_id: str) -> list[str]:
    blob = f"{title} {summary}"
    sigs: list[str] = []
    if feed_id == "sigma-rel" or RULE_RE.search(blob):
        sigs.append("rule")
    if POC_RE.search(blob):
        sigs.append("poc")
    if re.search(r"ransomware:\s*known", blob, re.IGNORECASE):
        sigs.append("ransom")
    return sigs


def clean_text(raw: str, limit: int = 340) -> str:
    txt = html.unescape(TAG_RE.sub(" ", str(raw or "")))
    txt = re.sub(r"\s+", " ", txt).strip()
    if len(txt) > limit:
        txt = txt[: limit - 1].rsplit(" ", 1)[0] + "…"
    return txt


def parse_date(raw: str | None) -> dt.datetime:
    if not raw:
        return dt.datetime.now(dt.timezone.utc)
    s = str(raw).strip()
    # Try RFC 2822
    try:
        parsed = email.utils.parsedate_to_datetime(s)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except Exception:
        pass
    # Try ISO 8601
    try:
        s_iso = s.replace("Z", "+00:00")
        parsed = dt.datetime.fromisoformat(s_iso)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except Exception:
        pass
    # Try YYYY-MM-DD
    m = re.match(r"(\d{4}-\d{2}-\d{2})", s)
    if m:
        return dt.datetime.fromisoformat(m.group(1) + "T00:00:00+00:00")
    return dt.datetime.now(dt.timezone.utc)


def fetch_url(url: str) -> bytes:
    ctx = ssl.create_default_context()
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, */*"})
    with urllib.request.urlopen(req, timeout=TIMEOUT, context=ctx) as resp:
        return resp.read(20_000_000)


def local_tag(el: ET.Element) -> str:
    return el.tag.split("}", 1)[-1].lower() if "}" in el.tag else el.tag.lower()


def classify_and_score(title: str, summary: str, cat: str, feed_id: str, cves: list[str], age_hours: float) -> tuple[list[str], int, str]:
    blob = f"{title} {summary}".lower()
    tags: list[str] = []
    for tag, pat in STACK_RULES:
        if re.search(pat, blob, re.IGNORECASE):
            tags.append(tag)
    score = 0
    if feed_id == "cisa-kev":
        score += 55
    if cat == "cve":
        score += 20
    elif cat == "research":
        score += 18
    elif cat == "detection":
        score += 14
    else:
        score += 10
    if cves:
        score += min(20, 10 + 3 * len(cves))
    high_kw = ["zero-day", "0-day", "actively exploited", "in the wild", "remote code execution", "unauthenticated", "critical flaw", "cvss 9", "cvss 10", "kev", "authentication bypass", "emergency patch"]
    med_kw = ["rce", "exploit", "backdoor", "supply chain", "malware", "apt", "campaign", "detection rule", "dfir", "breach", "leak", "ransomware", "privilege escalation", "clickfix"]
    for kw in high_kw:
        if kw in blob:
            score += 12
    for kw in med_kw:
        if kw in blob:
            score += 4
    # Boost Medhat's primary stack
    if any(t in tags for t in ("microsoft", "crowdstrike", "paloalto", "fortinet", "f5", "cisco", "aws-cloud")):
        score += 10
    # Freshness bonus
    if age_hours <= 12:
        score += 15
    elif age_hours <= 24:
        score += 10
    elif age_hours <= 48:
        score += 4
    sev = "critical" if (feed_id == "cisa-kev" or score >= 70) else "high" if score >= 48 else "normal"
    return tags, min(score, 100), sev


def make_id(url: str, title: str) -> str:
    base = (url.strip().lower().rstrip("/") or title.strip().lower()).encode("utf-8")
    return hashlib.sha1(base).hexdigest()[:14]


def parse_cisa_kev(data: bytes, feed: dict[str, str], now: dt.datetime) -> list[dict[str, Any]]:
    doc = json.loads(data.decode("utf-8", errors="replace"))
    vulns = doc.get("vulnerabilities", [])
    vulns.sort(key=lambda v: v.get("dateAdded", ""), reverse=True)
    items = []
    for v in vulns[:MAX_PER_FEED]:
        cve = str(v.get("cveID", "")).upper()
        vendor = str(v.get("vendorProject", ""))
        prod = str(v.get("product", ""))
        title = f"[CISA KEV] {cve} — {vendor} {prod}: {v.get('vulnerabilityName', '')}"
        summary = f"{v.get('shortDescription', '')} | Due: {v.get('dueDate', 'N/A')} | Ransomware: {v.get('knownRansomwareCampaignUse', 'Unknown')}"
        pub = parse_date(v.get("dateAdded"))
        link = f"https://nvd.nist.gov/vuln/detail/{cve}"
        age_h = max(0.0, (now - pub).total_seconds() / 3600)
        if age_h > KEEP_DAYS * 24:
            continue
        tags, score, sev = classify_and_score(title, summary, feed["cat"], feed["id"], [cve] if cve else [], age_h)
        items.append({
            "id": make_id(link, title),
            "title": clean_text(title, 200),
            "summary": clean_text(summary, 320),
            "url": link,
            "source": feed["name"],
            "source_id": feed["id"],
            "cat": feed["cat"],
            "published": pub.isoformat().replace("+00:00", "Z"),
            "cves": [cve] if cve else [],
            "tags": tags,
            "signals": detect_signals(title, summary, feed["id"]),
            "score": score,
            "severity": sev,
        })
    return items


def parse_xml_feed(data: bytes, feed: dict[str, str], now: dt.datetime) -> list[dict[str, Any]]:
    # Strip invalid XML control chars
    text = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F]", "", data.decode("utf-8", errors="replace"))
    root = ET.fromstring(text)
    entries = []
    for el in root.iter():
        lt = local_tag(el)
        if lt in ("item", "entry"):
            entries.append(el)
    items = []
    for el in entries[:MAX_PER_FEED]:
        title = ""
        link = ""
        summary = ""
        pub_raw = ""
        for ch in el:
            ct = local_tag(ch)
            if ct == "title" and not title:
                title = ch.text or ""
            elif ct == "link":
                href = ch.attrib.get("href", "")
                rel = ch.attrib.get("rel", "alternate")
                if href and (not link or rel == "alternate"):
                    link = href
                elif (ch.text or "").strip() and not link:
                    link = ch.text.strip()
            elif ct in ("description", "summary", "encoded", "content") and not summary:
                summary = ch.text or ""
            elif ct in ("pubdate", "published", "updated", "date") and not pub_raw:
                pub_raw = ch.text or ""
        title_c = clean_text(title, 220)
        summary_c = clean_text(summary, 320)
        if not title_c or not link:
            continue
        pub = parse_date(pub_raw)
        age_h = (now - pub).total_seconds() / 3600
        if age_h > KEEP_DAYS * 24 or age_h < -24:
            continue
        cves = sorted({m.upper() for m in CVE_RE.findall(f"{title_c} {summary_c}")})
        tags, score, sev = classify_and_score(title_c, summary_c, feed["cat"], feed["id"], cves, max(0.0, age_h))
        items.append({
            "id": make_id(link, title_c),
            "title": title_c,
            "summary": summary_c,
            "url": link.strip(),
            "source": feed["name"],
            "source_id": feed["id"],
            "cat": feed["cat"],
            "published": pub.isoformat().replace("+00:00", "Z"),
            "cves": cves,
            "tags": tags,
            "signals": detect_signals(title_c, summary_c, feed["id"]),
            "score": score,
            "severity": sev,
        })
    return items


def build_email_html(brief: dict[str, Any]) -> str:
    items = brief.get("items", [])
    by_id = {x["id"]: x for x in items}
    top: list[dict[str, Any]] = []
    seen: set[str] = set()
    for tid in brief.get("top_ids", []):
        it = by_id.get(tid)
        if it and tid not in seen:
            top.append(it)
            seen.add(tid)
    # Fill remaining slots (up to 12) by highest priority score then recency
    if len(top) < 12:
        ranked = sorted(items, key=lambda x: (x.get("score", 0), x.get("published", "")), reverse=True)
        for it in ranked:
            if it["id"] not in seen:
                top.append(it)
                seen.add(it["id"])
                if len(top) >= 12:
                    break
    now_cairo = dt.datetime.now(dt.timezone(dt.timedelta(hours=2)))
    date_long = now_cairo.strftime("%A, %d %b %Y")
    time_str = now_cairo.strftime("%H:%M")
    stats = brief.get("stats", {})

    # Collect top CVEs mentioned across rolling archive
    cve_counts: dict[str, dict[str, Any]] = {}
    for it in items:
        for c in it.get("cves", []):
            cu = c.upper()
            rec = cve_counts.setdefault(cu, {"count": 0, "kev": False, "crit": False})
            rec["count"] += 1
            if it.get("source_id") == "cisa-kev":
                rec["kev"] = True
            if it.get("severity") == "critical":
                rec["crit"] = True
    top_cves = sorted(cve_counts.items(), key=lambda kv: (kv[1]["kev"], kv[1]["count"], kv[1]["crit"]), reverse=True)[:6]
    cve_bar_html = ""
    if top_cves:
        chip_parts = []
        for c, meta in top_cves:
            is_k = meta["kev"]
            bdr = "#dc2626" if is_k else "#27272a"
            bg = "#fef2f2" if is_k else "#f4f4f5"
            fg = "#991b1b" if is_k else "#18181b"
            kev_badge = (
                '<span style="display:inline-block;background:#dc2626;color:#ffffff;font-size:10px;'
                'font-weight:700;padding:1px 5px;border-radius:3px;margin-left:7px;letter-spacing:0.5px;'
                'vertical-align:middle">KEV</span>'
                if is_k else ""
            )
            chip_parts.append(
                f'<a href="https://nvd.nist.gov/vuln/detail/{html.escape(c)}" '
                f'style="display:inline-block;padding:6px 12px;margin:0 7px 7px 0;'
                f'border:1px solid {bdr};background:{bg};color:{fg};border-radius:6px;'
                f'font-family:Consolas,Menlo,monospace;font-size:12px;font-weight:700;'
                f'line-height:1.25;text-decoration:none;vertical-align:middle">'
                f'{html.escape(c)}{kev_badge}</a>'
            )
        chips = " ".join(chip_parts)
        cve_bar_html = f"""
        <tr><td style="padding:16px 24px 12px;background:#faf9f6;border-bottom:1px solid #e4e2da">
          <div style="font-family:Consolas,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:1.3px;color:#b91c1c;margin-bottom:10px">&#9679;&nbsp;TRENDING CVES</div>
          <div>{chips}</div>
        </td></tr>"""

    rows_html = []
    for idx, it in enumerate(top, 1):
        rank = f"{idx:02d}"
        is_crit = it["severity"] == "critical"
        is_high = it["severity"] == "high"
        rank_color = "#dc2626" if is_crit else "#b45309" if is_high else "#73767e"
        badge_html = ""
        if is_crit:
            badge_html = '<span style="display:inline-block;border:1px solid #f5c2c7;background:#fef2f2;color:#b91c1c;font-family:Consolas,Menlo,monospace;font-size:9.5px;font-weight:700;letter-spacing:0.6px;border-radius:3px;padding:1px 6px;margin-right:6px">CRITICAL</span>'
        elif is_high:
            badge_html = '<span style="display:inline-block;border:1px solid #fde68a;background:#fffbeb;color:#b45309;font-family:Consolas,Menlo,monospace;font-size:9.5px;font-weight:700;letter-spacing:0.6px;border-radius:3px;padding:1px 6px;margin-right:6px">HIGH</span>'

        cves_html = " ".join(
            f'<a href="https://nvd.nist.gov/vuln/detail/{html.escape(c)}" style="display:inline-block;border:1px solid #f5c2c7;color:#b91c1c;background:#fff5f5;border-radius:3px;padding:1px 6px;font-size:10.5px;font-family:Consolas,Menlo,monospace;text-decoration:none;margin-right:4px">{html.escape(c)}</a>'
            for c in it.get("cves", [])[:4]
        )
        border_bottom = "1px solid #e4e2da" if idx < len(top) else "none"
        summary_txt = html.escape(it.get("summary", ""))
        summary_div = f'<div style="color:#4a4c52;font-size:13px;line-height:1.55;margin:5px 0 8px">{summary_txt}</div>' if summary_txt else ""
        row_bg = "#fffbfa" if is_crit else "#ffffff"
        rows_html.append(f"""
        <tr><td style="padding:16px 24px;border-bottom:{border_bottom};background:{row_bg}">
          <table role="presentation" width="100%" style="border-collapse:collapse">
            <tr>
              <td width="34" valign="top" style="font-family:Consolas,Menlo,monospace;font-size:12px;font-weight:700;color:{rank_color};padding-top:2px">{rank}</td>
              <td valign="top">
                <div style="margin-bottom:5px;font-size:11px;color:#73767e">
                  {badge_html}<strong style="color:#3f3f46;font-weight:600">{html.escape(it['source'])}</strong>
                  &nbsp;&middot;&nbsp;{html.escape(it['published'][:10])}
                </div>
                <div style="font-size:15px;font-weight:700;line-height:1.38;margin:0 0 2px">
                  <a href="{html.escape(it['url'])}" style="color:#161618;text-decoration:none">{html.escape(it['title'])}</a>
                </div>
                {summary_div}
                <div style="margin-top:4px">{cves_html}<a href="{html.escape(it['url'])}" style="font-size:11.5px;font-weight:600;color:#161618;text-decoration:underline;margin-left:{'6px' if cves_html else '0'}">Read source &rarr;</a></div>
              </td>
            </tr>
          </table>
        </td></tr>""")

    return f"""<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>SOC Morning Brief — {date_long}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f3ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;direction:ltr;text-align:left;color:#161618">
  <table role="presentation" width="100%" style="max-width:640px;margin:0 auto;border-collapse:collapse;background:#ffffff;border:1px solid #dfddd4;border-radius:10px;overflow:hidden">
    <!-- EDITORIAL MASTHEAD -->
    <tr><td style="background:#111214;color:#f4f4f0;padding:26px 24px 20px">
      <div style="font-family:Consolas,Menlo,monospace;font-size:10px;letter-spacing:1.6px;color:#a1a1aa;margin-bottom:8px">
        <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#e5484d;margin-right:6px;vertical-align:middle"></span>
        {date_long.upper()} &nbsp;&middot;&nbsp; {time_str} CAIRO
      </div>
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:28px;font-weight:700;letter-spacing:-0.4px;line-height:1.1;color:#ffffff">SOC Morning Brief</div>
      <div style="font-size:12.5px;color:#b4b7bf;margin-top:6px">Daily security news, CISA KEV alerts &amp; DFIR research from {stats.get('sources_ok', 37)} official feeds</div>
    </td></tr>

    <!-- METRIC STRIP -->
    <tr><td style="background:#18191d;border-top:1px solid #26282e;padding:0">
      <table role="presentation" width="100%" style="border-collapse:collapse">
        <tr>
          <td width="25%" align="center" style="padding:11px 6px;border-right:1px solid #26282e">
            <div style="font-family:Consolas,Menlo,monospace;font-size:16px;font-weight:700;color:#ffffff">{stats.get('total', 0)}</div>
            <div style="font-size:10px;color:#8b909a;letter-spacing:0.6px;margin-top:2px">7-DAY FEED</div>
          </td>
          <td width="25%" align="center" style="padding:11px 6px;border-right:1px solid #26282e">
            <div style="font-family:Consolas,Menlo,monospace;font-size:16px;font-weight:700;color:#ffffff">{stats.get('last_24h', 0)}</div>
            <div style="font-size:10px;color:#8b909a;letter-spacing:0.6px;margin-top:2px">LAST 24H</div>
          </td>
          <td width="25%" align="center" style="padding:11px 6px;border-right:1px solid #26282e">
            <div style="font-family:Consolas,Menlo,monospace;font-size:16px;font-weight:700;color:#f87171">{stats.get('critical', 0)}</div>
            <div style="font-size:10px;color:#8b909a;letter-spacing:0.6px;margin-top:2px">CRITICAL</div>
          </td>
          <td width="25%" align="center" style="padding:11px 6px">
            <div style="font-family:Consolas,Menlo,monospace;font-size:16px;font-weight:700;color:#ffffff">{stats.get('cves', 0)}</div>
            <div style="font-size:10px;color:#8b909a;letter-spacing:0.6px;margin-top:2px">CVES</div>
          </td>
        </tr>
      </table>
    </td></tr>

    {cve_bar_html}

    <!-- SECTION LABEL -->
    <tr><td style="padding:18px 24px 10px;background:#ffffff;border-bottom:2px solid #161618">
      <span style="font-family:Consolas,Menlo,monospace;font-size:10px;font-weight:700;letter-spacing:1.4px;color:#dc2626">LEAD WIRE</span>
      <span style="font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:700;color:#161618;margin-left:8px">Today's Top 12</span>
    </td></tr>

    <!-- STORIES -->
    {''.join(rows_html)}

    <!-- CTA FOOTER -->
    <tr><td style="background:#faf9f6;padding:20px 24px;border-top:1px solid #e4e2da;text-align:center">
      <a href="https://medhattfathy.github.io/soc-morning-brief/" style="display:inline-block;background:#111214;color:#ffffff;font-size:12.5px;font-weight:600;text-decoration:none;padding:10px 22px;border-radius:6px">Open Live Dashboard &rarr;</a>
      <div style="font-size:11.5px;color:#73767e;margin-top:12px">
        Curated by <strong style="color:#3f3f46">Medhat Fathy</strong> &nbsp;&middot;&nbsp;
        <a href="https://medhattfathy.github.io/soc-morning-brief/data/feed.xml" style="color:#4a4c52;text-decoration:underline">RSS Feed</a> &nbsp;&middot;&nbsp;
        <a href="https://github.com/medhattfathy/soc-morning-brief" style="color:#4a4c52;text-decoration:underline">GitHub</a>
      </div>
    </td></tr>
  </table>
</body></html>"""


def build_rss_xml(brief: dict[str, Any]) -> str:
    items = brief.get("items", [])[:30]
    pub_build = email.utils.format_datetime(dt.datetime.now(dt.timezone.utc))
    rows = []
    for it in items:
        try:
            pub_rfc = email.utils.format_datetime(parse_date(it.get("published")))
        except Exception:
            pub_rfc = pub_build
        cats = "".join(f"<category>{html.escape(c)}</category>" for c in ([it.get("cat", "")] + list(it.get("cves", []))[:5]) if c)
        prefix = "[CRITICAL] " if it.get("severity") == "critical" else ""
        desc = f"{it.get('source', '')}: {it.get('summary', '')}"
        rows.append(
            "    <item>\n"
            f"      <title>{html.escape(prefix + it.get('title', ''))}</title>\n"
            f"      <link>{html.escape(it.get('url', ''))}</link>\n"
            f"      <guid isPermaLink=\"true\">{html.escape(it.get('url', ''))}</guid>\n"
            f"      <pubDate>{pub_rfc}</pubDate>\n"
            f"      <description>{html.escape(desc)}</description>\n"
            f"      {cats}\n"
            "    </item>"
        )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0">\n'
        '  <channel>\n'
        '    <title>SOC Morning Brief</title>\n'
        '    <link>https://medhattfathy.github.io/soc-morning-brief/</link>\n'
        '    <description>Hourly curated SOC, CISA KEV, vendor PSIRT, DFIR &amp; Cloud threat intelligence from 37 official feeds.</description>\n'
        '    <language>en-us</language>\n'
        f'    <lastBuildDate>{pub_build}</lastBuildDate>\n'
        + "\n".join(rows) + "\n"
        '  </channel>\n'
        '</rss>\n'
    )


def main() -> int:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    now = dt.datetime.now(dt.timezone.utc)
    by_id: dict[str, dict[str, Any]] = {}

    # Load previous rolling archive if exists (keep items within KEEP_DAYS)
    if BRIEF_PATH.exists():
        try:
            old = json.loads(BRIEF_PATH.read_text(encoding="utf-8"))
            for it in old.get("items", []):
                pub = parse_date(it.get("published"))
                if (now - pub).total_seconds() <= KEEP_DAYS * 86400:
                    by_id[it["id"]] = it
        except Exception as exc:
            print(f"[warn] could not load previous brief: {exc}", file=sys.stderr)

    source_status = []
    ok_count = 0
    for feed in FEEDS:
        st = {"id": feed["id"], "name": feed["name"], "cat": feed["cat"], "url": feed["url"], "ok": False, "count": 0, "error": ""}
        try:
            raw = fetch_url(feed["url"])
            parsed = parse_cisa_kev(raw, feed, now) if feed["type"] == "cisa_kev" else parse_xml_feed(raw, feed, now)
            for it in parsed:
                if it["id"] not in by_id or it["score"] > by_id[it["id"]].get("score", 0):
                    by_id[it["id"]] = it
            st["ok"] = True
            st["count"] = len(parsed)
            ok_count += 1
            print(f"[OK]   {feed['name']}: {len(parsed)} item(s)")
        except Exception as exc:
            st["error"] = str(exc)[:140]
            print(f"[FAIL] {feed['name']}: {st['error']}", file=sys.stderr)
        source_status.append(st)

    # Sort by score desc then published desc
    items = list(by_id.values())
    items.sort(key=lambda x: (x.get("published", ""), x.get("score", 0)), reverse=True)
    # Keep top 450 items max to keep brief.json fast on mobile
    items = items[:450]

    # Top 10 priority IDs (prefer last 48h, high score)
    recent48 = [x for x in items if (now - parse_date(x.get("published"))).total_seconds() <= 48 * 3600]
    top_pool = sorted(recent48 if len(recent48) >= 10 else items, key=lambda x: (x.get("score", 0), x.get("published", "")), reverse=True)
    top_ids = [x["id"] for x in top_pool[:10]]

    all_cves = {c for it in items for c in it.get("cves", [])}
    last_24h = sum(1 for it in items if (now - parse_date(it.get("published"))).total_seconds() <= 24 * 3600)
    crit_cnt = sum(1 for it in items if it.get("severity") == "critical")

    brief = {
        "generated_at": now.isoformat().replace("+00:00", "Z"),
        "author": "Medhat Fathy (medhattfathy)",
        "stats": {
            "total": len(items),
            "last_24h": last_24h,
            "critical": crit_cnt,
            "cves": len(all_cves),
            "sources_ok": ok_count,
            "sources_total": len(FEEDS),
        },
        "top_ids": top_ids,
        "sources": source_status,
        "items": items,
    }
    BRIEF_PATH.write_text(json.dumps(brief, ensure_ascii=False, indent=2), encoding="utf-8")
    DIGEST_HTML_PATH.write_text(build_email_html(brief), encoding="utf-8")
    RSS_PATH.write_text(build_rss_xml(brief), encoding="utf-8")
    print(f"\nDONE: {len(items)} items ({last_24h} in 24h, {crit_cnt} critical, {len(all_cves)} CVEs), {ok_count}/{len(FEEDS)} feeds OK.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
