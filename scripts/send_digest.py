#!/usr/bin/env python3
"""Twice-daily email digest sender for GitHub Actions.
Supports three modes (reads credentials strictly from GitHub Secrets):
  1) Google Apps Script Web App (zero CLI, free Gmail, no domain needed):
       GAS_WEB_APP_URL  (https://script.google.com/macros/s/.../exec)
       GAS_ADMIN_TOKEN
  2) Cloudflare Worker Broadcast (public subscribers + Welcome Email):
       WORKER_BROADCAST_URL  (e.g. https://soc-morning-brief-mailer.<you>.workers.dev)
       WORKER_ADMIN_TOKEN
  3) Direct SMTP (private inbox / small team):
       SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS, DIGEST_TO, DIGEST_FROM (optional)
If none is configured, exits 0 cleanly without failing the workflow.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import smtplib
import ssl
import urllib.request
from email.message import EmailMessage
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIGEST_HTML = ROOT / "data" / "digest_email.html"


def send_via_gas(url: str, token: str, subject: str, html_body: str) -> None:
    payload = json.dumps({
        "action": "broadcast",
        "token": token,
        "subject": subject,
        "html": html_body,
    }).encode("utf-8")
    req = urllib.request.Request(
        url.strip(),
        data=payload,
        method="POST",
        headers={
            "Content-Type": "text/plain;charset=utf-8",
            "Accept": "application/json",
            "User-Agent": "SOC-Morning-Brief-Actions/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        try:
            out = json.loads(raw)
        except json.JSONDecodeError:
            out = {"raw": raw[:300]}
        print(f"[GAS BROADCAST] {out}")
        if isinstance(out, dict) and out.get("ok") is False:
            raise RuntimeError(f"GAS broadcast failed: {out}")


def send_via_worker(url: str, token: str, subject: str, html_body: str) -> None:
    endpoint = url.rstrip("/") + "/broadcast"
    payload = json.dumps({"subject": subject, "html": html_body}).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "SOC-Morning-Brief-Actions/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        out = json.loads(resp.read().decode("utf-8", errors="replace"))
        print(f"[WORKER BROADCAST] {out}")


def send_via_smtp(host: str, port: int, user: str, pwd: str, sender: str, recipients: list[str], subject: str, html_body: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender
    msg["To"] = ", ".join(recipients)
    msg.set_content("View as HTML or visit https://medhattfathy.github.io/soc-morning-brief/")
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
    print(f"[SMTP SENT] Digest delivered to {len(recipients)} recipient(s).")


def main() -> int:
    if not DIGEST_HTML.exists():
        print("[SKIP] digest_email.html not found.")
        return 0

    cairo_date = dt.datetime.now(dt.timezone(dt.timedelta(hours=2))).strftime("%Y-%m-%d %H:%M")
    subject = f"SOC Morning Brief — {cairo_date} Cairo"
    html_body = DIGEST_HTML.read_text(encoding="utf-8")

    gas_url = os.environ.get("GAS_WEB_APP_URL", "").strip()
    gas_tok = os.environ.get("GAS_ADMIN_TOKEN", "").strip()
    if gas_url and gas_tok:
        send_via_gas(gas_url, gas_tok, subject, html_body)
        return 0

    w_url = os.environ.get("WORKER_BROADCAST_URL", "").strip()
    w_tok = os.environ.get("WORKER_ADMIN_TOKEN", "").strip()
    if w_url and w_tok:
        send_via_worker(w_url, w_tok, subject, html_body)
        return 0

    host = os.environ.get("SMTP_HOST", "").strip()
    user = os.environ.get("SMTP_USER", "").strip()
    pwd = os.environ.get("SMTP_PASS", "").strip()
    to_raw = os.environ.get("DIGEST_TO", "").strip()
    if host and user and pwd and to_raw:
        port = int(os.environ.get("SMTP_PORT", "587").strip() or "587")
        sender = os.environ.get("DIGEST_FROM", "").strip() or user
        recipients = [x.strip() for x in to_raw.split(",") if x.strip()]
        send_via_smtp(host, port, user, pwd, sender, recipients, subject, html_body)
        return 0

    print("[SKIP] Neither GAS, Worker, nor SMTP secrets configured — skipping email digest.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
