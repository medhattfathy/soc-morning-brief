#!/usr/bin/env python3
"""Optional SMTP email digest sender for GitHub Actions.
Reads credentials strictly from environment variables (GitHub Secrets):
  SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS, DIGEST_TO (comma-separated), DIGEST_FROM (optional)
If secrets are not configured, exits 0 cleanly without failing the workflow.
"""
from __future__ import annotations

import datetime as dt
import os
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIGEST_HTML = ROOT / "data" / "digest_email.html"


def main() -> int:
    host = os.environ.get("SMTP_HOST", "").strip()
    user = os.environ.get("SMTP_USER", "").strip()
    pwd = os.environ.get("SMTP_PASS", "").strip()
    to_raw = os.environ.get("DIGEST_TO", "").strip()
    if not (host and user and pwd and to_raw):
        print("[SKIP] SMTP secrets not configured — skipping email digest.")
        return 0
    if not DIGEST_HTML.exists():
        print("[SKIP] digest_email.html not found.")
        return 0

    port = int(os.environ.get("SMTP_PORT", "587").strip() or "587")
    sender = os.environ.get("DIGEST_FROM", "").strip() or user
    recipients = [x.strip() for x in to_raw.split(",") if x.strip()]
    cairo_date = dt.datetime.now(dt.timezone(dt.timedelta(hours=2))).strftime("%Y-%m-%d %H:%M")

    html_body = DIGEST_HTML.read_text(encoding="utf-8")
    msg = EmailMessage()
    msg["Subject"] = f"نشرة الـ SOC اليومية — {cairo_date}"
    msg["From"] = sender
    msg["To"] = ", ".join(recipients)
    msg.set_content("افتح الرسالة كـ HTML أو زر https://medhattfathy.github.io/soc-morning-brief/")
    msg.add_alternative(html_body, subtype="html")

    ctx = ssl.create_default_context()
    if port == 465:
        with smtplib.SMTP_SSL(host, port, context=ctx, timeout=25) as srv:
            srv.login(user, pwd)
            srv.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=25) as srv:
            srv.starttls(context=ctx)
            srv.login(user, pwd)
            srv.send_message(msg)
    print(f"[SENT] Digest delivered to {len(recipients)} recipient(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
