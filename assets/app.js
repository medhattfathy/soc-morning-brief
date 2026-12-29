/* SOC Morning Brief — English default (LTR) with live Egyptian Arabic toggle (RTL)
 * Author: Medhat Fathy (medhattfathy)
 * To enable public email subscriptions + instant Welcome Email, set subscribeEndpoint
 * to your Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).
 */
window.BRIEF_CONFIG = {
  subscribeEndpoint: "https://script.google.com/macros/s/AKfycbxvtSUJE0JLBR4Od3H0Fmm4ngoXgKI3Gnejfmoe0I8N5kM_H88DsMqJOvYLbOjEjogP/exec",
};

(function () {
  "use strict";

  const READ_KEY = "soc_brief_read_v1";
  const SAVE_KEY = "soc_brief_saved_v1";
  const THEME_KEY = "soc_brief_theme_v1";
  const LANG_KEY = "soc_brief_lang_v1";
  const WEBHOOK_KEY = "soc_brief_webhook_v1";
  const WATCH_KEY = "soc_brief_watchlist_v1";
  const RSS_URL = "https://medhattfathy.github.io/soc-morning-brief/data/feed.xml";

  const RULE_RE = /\b(sigma\s+rules?|yara\s+rules?|snort\s+rules?|suricata\s+rules?|kql\s+quer(?:y|ies)|spl\s+quer(?:y|ies)|hunting\s+quer(?:y|ies)|detection\s+rules?|analytic\s+rules?|new\s+detections?|detection\s+engineering)\b/i;
  const POC_RE = /\b(poc|proof[\s-]of[\s-]concept|exploit\s+code|public\s+exploit|github\s+exploit|metasploit\s+module|nuclei\s+template)\b/i;

  const I18N = {
    en: {
      dir: "ltr",
      langBtn: "مصري",
      title: "SOC Morning Brief",
      sub: 'by <a href="https://medhattfathy.github.io/" target="_blank" rel="noopener">Medhat Fathy</a> · Site updates hourly · Daily email at 06:00 Cairo',
      copyBrief: "Export",
      cveTrendLbl: "TRENDING CVES",
      cveTrendHint: "Click to filter",
      expTitle: "Export & Shift Handover",
      expNote: "Copy the top 10 brief formatted for your team chat, wiki, or SOC handover — or subscribe via RSS.",
      expMd: "Copy Markdown",
      expSlack: "Copy Slack Format",
      expTeams: "Copy Teams / Text",
      expJson: "Download JSON",
      expRss: "Copy RSS Feed URL (Slack / Teams / Feedly)",
      whLbl: "Optional: Push directly to Slack / Discord Webhook (saved only in your browser)",
      whSend: "Send",
      whSending: "Sending...",
      whOk: "Sent to webhook!",
      whBadUrl: "Enter a valid https:// webhook URL first.",
      whFail: "Direct browser POST blocked by CORS (normal for Slack/Teams) — use Copy Slack/Teams Format instead, or subscribe via the RSS URL!",
      toastRss: "RSS feed URL copied!",
      toastSlack: "Slack format copied!",
      toastTeams: "Teams / handover text copied!",
      toastJson: "Brief JSON downloaded!",
      wlBtn: "Watchlist",
      wlTitle: "My Watchlist",
      wlNote: "Add your products or keywords (comma-separated). Matching stories get highlighted, boosted to the top, and stay private in your browser.",
      wlAdd: "Add",
      wlHint: "Tip: Click the Watchlist chip in the toolbar to isolate only your matches.",
      wlEmpty: "No keywords yet — add products like Fortinet, PAN-OS, or AWS IAM.",
      wlBadge: "WATCH",
      wlChip: "Watchlist",
      execBtn: "Weekly Exec",
      execTitle: "Weekly Executive Summary",
      execNote: "5-point brief generated from the last 7 days — ready to paste into your Friday CISO / Manager update.",
      execCopy: "Copy Executive Summary",
      toastExec: "Executive summary copied!",
      badgeRule: "RULE",
      badgePoc: "PoC",
      badgeRansom: "RANSOMWARE",
      srcFilterLbl: "Source",
      subscribe: "Subscribe",
      sources: "Sources",
      theme: "Light",
      themeLight: "Light",
      themeDark: "Dark",
      lblTotal: "Total (7 Days)",
      lbl24h: "New (Last 24h)",
      lblCrit: "Critical / KEV",
      lblCve: "Unique CVEs",
      lblSaved: "Saved Items",
      lblSources: "Sources",
      topTitle: "Morning Top 10",
      hide: "Hide",
      show: "Show",
      w24: "Last 24h",
      w48: "48h",
      w168: "7 Days",
      wSaved: "Saved",
      cAll: "All",
      cCve: "Vulns / KEV",
      cNews: "News",
      cRes: "Research & DFIR",
      cDet: "Detection",
      cCloud: "Cloud",
      searchPh: "Search title, CVE, vendor, or source... (press /)",
      optScore: "Highest Priority",
      optNewest: "Newest First",
      compactOn: "Grid",
      compactOff: "List",
      hideRead: "Hide Read",
      stackLabel: "Filter by stack:",
      resetFilters: "Reset filters",
      items: (n) => `${n} item${n === 1 ? "" : "s"}`,
      sevCrit: "Critical",
      sevHigh: "High",
      saveBtn: "☆ Save",
      savedBtn: "★ Saved",
      markRead: "Mark read",
      markUnread: "Unread",
      readSrc: "Read Source ↗",
      toastSaved: "Saved for later!",
      toastRemoved: "Removed from saved",
      toastCopied: "Daily brief copied (Markdown)!",
      toastCopyFail: "Clipboard copy failed",
      emptyTop: "No stories loaded yet — wait for GitHub Actions to run or refresh in a minute.",
      emptyList: "No matching items for the current filters — try '7 Days' or clear your search.",
      subTitle: "Get the Daily SOC Brief",
      close: "Close",
      subNote: "Enter your email once — click the confirmation link we send you to start getting the top 12 security stories, CISA KEV alerts, and DFIR write-ups once daily at 06:00 Cairo.",
      subEmailLbl: "Email Address",
      subSubmit: "Subscribe Free",
      subSubmitting: "Checking...",
      subNoEp: "Email subscriptions are temporarily unavailable. Please try again later.",
      subPending: "Almost done! Check your inbox and click the confirmation link to activate your subscription (check spam/promotions too).",
      subOk: "You're in! Check your inbox for your confirmation email.",
      subAlready: "You're already subscribed — the next brief will arrive at 06:00 Cairo.",
      subInvalidDomain: "That email domain looks invalid or disposable. Please enter a real email address.",
      subRateLimited: "Too many sign-ups right now. Please try again later today.",
      subErr: "Could not complete your subscription right now. Please check your email and try again.",
      subAlt: "✓ Free forever · Zero spam · One-click unsubscribe anytime · Direct links to official sources",
      srcModalTitle: "Official Sources",
      thSrc: "Source", thCat: "Category", thSt: "Status", thCnt: "Items",
      stOk: "Live", stFail: "Retrying",
      footer: 'All stories link directly to their official publishers · Site updates hourly · Daily email at 06:00 Cairo · <a href="data/feed.xml" target="_blank" rel="noopener">RSS</a> · <a href="data/digest_email.html" target="_blank" rel="noopener">Email Preview</a> · <a href="https://github.com/medhattfathy/soc-morning-brief" target="_blank" rel="noopener">GitHub</a>',
      relMin: (m) => `${m}m ago`, relHr: (h) => `${h}h ago`, relDay: (d) => `${d}d ago`,
      cats: { cve: "Vulns / KEV", news: "News", research: "Research & DFIR", detection: "Detection", cloud: "Cloud" },
    },
    arz: {
      dir: "rtl",
      langBtn: "English",
      title: "نشرة الـ SOC اليومية",
      sub: 'إعداد <a href="https://medhattfathy.github.io/" target="_blank" rel="noopener">Medhat Fathy</a> · الموقع بيتحدّث كل ساعة · الإيميل مرة يوميًا (6 ص القاهرة)',
      copyBrief: "تصدير / مشاركة",
      cveTrendLbl: "أهم الـ CVEs",
      cveTrendHint: "اضغط للفلترة",
      expTitle: "تصدير و Shift Handover",
      expNote: "انسخ أهم 10 أخبار بصيغة جاهزة لـ Slack أو Teams أو Notion — أو اشترك بالـ RSS.",
      expMd: "نسخ Markdown",
      expSlack: "نسخ صيغة Slack",
      expTeams: "نسخ Teams / نص",
      expJson: "تحميل JSON",
      expRss: "نسخ رابط RSS (Slack / Teams / Feedly)",
      whLbl: "اختياري: ابعت مباشرة لـ Slack / Discord Webhook (بيتحفظ في متصفحك فقط)",
      whSend: "إرسال",
      whSending: "جاري الإرسال...",
      whOk: "تم الإرسال للـ Webhook!",
      whBadUrl: "اكتب رابط webhook يبدأ بـ https:// الأول.",
      whFail: "المتصفح منع الإرسال بسبب CORS (طبيعي مع Slack/Teams) — استخدم زر النسخ أو رابط الـ RSS!",
      toastRss: "تم نسخ رابط الـ RSS!",
      toastSlack: "تم نسخ صيغة Slack!",
      toastTeams: "تم نسخ نص Teams!",
      toastJson: "تم تحميل ملف JSON!",
      wlBtn: "قائمتي",
      wlTitle: "قائمة المتابعة (Watchlist)",
      wlNote: "ضيف المنتجات أو الكلمات المهمة لشغلك (مفصولة بفاصلة). الأخبار المطابقة بتتعلّم وتطلع فوق، ومحفوظة في متصفحك فقط.",
      wlAdd: "إضافة",
      wlHint: "تلميح: اضغط على chip قائمتي في الشريط عشان تشوف أخبارك بس.",
      wlEmpty: "مفيش كلمات لسه — ضيف زي Fortinet أو PAN-OS أو AWS IAM.",
      wlBadge: "متابعة",
      wlChip: "قائمتي",
      execBtn: "ملخص الأسبوع",
      execTitle: "ملخص الأسبوع التنفيذي (للمدير / CISO)",
      execNote: "5 نقط جاهزة من آخر 7 أيام — انسخها وابعتها يوم الجمعة.",
      execCopy: "نسخ ملخص الأسبوع",
      toastExec: "تم نسخ ملخص الأسبوع!",
      badgeRule: "RULE",
      badgePoc: "PoC",
      badgeRansom: "RANSOMWARE",
      srcFilterLbl: "المصدر",
      subscribe: "اشترك بالإيميل",
      sources: "المصادر",
      theme: "فاتح",
      themeLight: "فاتح",
      themeDark: "داكن",
      lblTotal: "كل الأخبار (7 أيام)",
      lbl24h: "جديد آخر 24 ساعة",
      lblCrit: "حرج / KEV",
      lblCve: "عدد الـ CVEs",
      lblSaved: "المحفوظة لبعدين",
      lblSources: "المصادر",
      topTitle: "أهم 10 أخبار الصبح",
      hide: "إخفاء",
      show: "إظهار",
      w24: "آخر 24 ساعة",
      w48: "48 ساعة",
      w168: "آخر 7 أيام",
      wSaved: "المحفوظة",
      cAll: "الكل",
      cCve: "ثغرات / KEV",
      cNews: "أخبار",
      cRes: "أبحاث و DFIR",
      cDet: "Detection",
      cCloud: "Cloud",
      searchPh: "دوّر بعنوان، CVE، فيندر، أو مصدر...",
      optScore: "الأهم الأول",
      optNewest: "الأحدث الأول",
      compactOn: "شبكة",
      compactOff: "قائمة",
      hideRead: "خبّي المقروء",
      stackLabel: "فلتر بالـ Stack:",
      resetFilters: "امسح الفلاتر",
      items: (n) => `${n} خبر`,
      sevCrit: "حرج",
      sevHigh: "مهم",
      saveBtn: "☆ حفظ",
      savedBtn: "★ محفوظ",
      markRead: "قرأته",
      markUnread: "رجّعه غير مقروء",
      readSrc: "افتح المصدر ↗",
      toastSaved: "اتحفظ عندك للمراجعة!",
      toastRemoved: "اتشال من المحفوظة",
      toastCopied: "اتنسخ ملخص اليوم (Markdown)!",
      toastCopyFail: "ماقدرتش أنسخ تلقائيًا",
      emptyTop: "لسه مفيش أخبار متحمّلة — استنى GitHub Actions أو اعمل ريفريش بعد دقيقة.",
      emptyList: "مفيش أخبار ماشية مع الفلتر ده — جرّب «آخر 7 أيام» أو امسح البحث.",
      subTitle: "اشترك في النشرة اليومية",
      close: "قفل",
      subNote: "اكتب إيميلك مرة واحدة — افتح رسالة التأكيد واضغط على الرابط عشان تبدأ تستلم أهم 12 خبر، ثغرات CISA KEV، وتقارير DFIR مرة واحدة يوميًا (6 ص بتوقيت القاهرة).",
      subEmailLbl: "البريد الإلكتروني",
      subSubmit: "اشترك مجانًا",
      subSubmitting: "جاري التحقق...",
      subNoEp: "الاشتراك عبر الإيميل متوقف مؤقتًا، جرّب تاني بعد شوية.",
      subPending: "خطوة أخيرة! افتح بريدك واضغط على رابط التأكيد لتفعيل الاشتراك (وشيك على الـ Spam لو موصلتش).",
      subOk: "تم إرسال رسالة التأكيد — افتح بريدك وفعل الاشتراك.",
      subAlready: "إنت مشترك بالفعل — النشرة الجاية هتوصلك 6 ص بتوقيت القاهرة.",
      subInvalidDomain: "الدومين ده مش حقيقي أو إيميل مؤقت — اكتب إيميلك الحقيقي.",
      subRateLimited: "في طلبات اشتراك كتير حاليًا — جرّب تاني بعد شوية.",
      subErr: "مقدرناش نكمّل الاشتراك دلوقتي — اتأكد من الإيميل وجرّب تاني.",
      subAlt: "✓ مجاني تمامًا · بدون إزعاج · إلغاء الاشتراك بضغطة واحدة · روابط مباشرة للمصادر الرسمية",
      srcModalTitle: "المصادر الرسمية",
      thSrc: "المصدر", thCat: "التصنيف", thSt: "الحالة", thCnt: "العدد",
      stOk: "شغّال", stFail: "إعادة محاولة",
      footer: 'كل الأخبار مربوطة بمصادرها الرسمية مباشرةً · الموقع كل ساعة · الإيميل 6 ص يوميًا · <a href="data/feed.xml" target="_blank" rel="noopener">RSS</a> · <a href="data/digest_email.html" target="_blank" rel="noopener">معاينة الإيميل</a> · <a href="https://github.com/medhattfathy/soc-morning-brief" target="_blank" rel="noopener">GitHub</a>',
      relMin: (m) => `منذ ${m} د`, relHr: (h) => `منذ ${h} س`, relDay: (d) => `منذ ${d} يوم`,
      cats: { cve: "ثغرات / KEV", news: "أخبار", research: "أبحاث و DFIR", detection: "Detection", cloud: "Cloud" },
    },
  };

  const STACK_LABELS = {
    microsoft: "Microsoft / MDE",
    crowdstrike: "CrowdStrike",
    paloalto: "Cortex / PAN-OS",
    fortinet: "Fortinet",
    f5: "F5",
    cisco: "Cisco",
    "aws-cloud": "AWS / Cloud",
    oracle: "Oracle",
    sentinelone: "SentinelOne / Rapid7",
    "waf-web": "Web / WAF",
    ransomware: "Ransomware / Phishing",
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const loadSet = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || "[]")); } catch { return new Set(); } };
  const saveSet = (k, s) => { try { localStorage.setItem(k, JSON.stringify(Array.from(s))); } catch {} };

  let lang = "en";
  try { const sl = localStorage.getItem(LANG_KEY); if (sl === "en" || sl === "arz") lang = sl; } catch {}
  const tr = () => I18N[lang];

  let data = { items: [], sources: [], top_ids: [], stats: {} };
  let readSet = loadSet(READ_KEY);
  let savedSet = loadSet(SAVE_KEY);
  let watchlist = [];
  try { const wl = JSON.parse(localStorage.getItem(WATCH_KEY) || "[]"); if (Array.isArray(wl)) watchlist = wl.filter(Boolean).map((x) => String(x).trim()).filter(Boolean); } catch {}
  let state = { win: "24", cat: "all", tag: "", sourceId: "", sourceName: "", onlyWatch: false, onlyCrit: false, onlyCve: false, q: "", sort: "score", compact: false, hideRead: false };

  function saveWatchlist() { try { localStorage.setItem(WATCH_KEY, JSON.stringify(watchlist)); } catch {} }
  function itemBlob(it) { return `${it.title} ${it.summary} ${it.source} ${(it.cves || []).join(" ")} ${(it.tags || []).join(" ")}`.toLowerCase(); }
  function matchesWatchlist(it) {
    if (!watchlist.length) return false;
    const blob = itemBlob(it);
    return watchlist.some((kw) => blob.includes(kw.toLowerCase()));
  }
  function getSignals(it) {
    const out = new Set(Array.isArray(it.signals) ? it.signals : []);
    const txt = `${it.title || ""} ${it.summary || ""}`;
    if (it.source_id === "sigma-rel" || RULE_RE.test(txt)) out.add("rule");
    if (POC_RE.test(txt)) out.add("poc");
    if (/ransomware:\s*known/i.test(txt)) out.add("ransom");
    return Array.from(out);
  }

  function applyLang() {
    const t = tr();
    document.documentElement.lang = lang === "arz" ? "ar" : "en";
    document.documentElement.dir = t.dir;
    document.body.classList.toggle("is-rtl", t.dir === "rtl");
    $("langBtn").textContent = t.langBtn;
    $("uiTitle").textContent = t.title;
    $("uiSub").innerHTML = t.sub;
    $("copyBriefBtn").textContent = t.copyBrief;
    $("cveTrendLbl").textContent = t.cveTrendLbl;
    $("cveTrendHint").textContent = t.cveTrendHint;
    $("expTitle").textContent = t.expTitle;
    $("closeExportBtn").textContent = t.close;
    $("expNote").textContent = t.expNote;
    $("expMdBtn").textContent = t.expMd;
    $("expSlackBtn").textContent = t.expSlack;
    $("expTeamsBtn").textContent = t.expTeams;
    $("expJsonBtn").textContent = t.expJson;
    $("expRssBtn").textContent = t.expRss;
    $("whLbl").textContent = t.whLbl;
    $("whSendBtn").textContent = t.whSend;
    $("watchlistBtn").textContent = watchlist.length ? `${t.wlBtn} (${watchlist.length})` : t.wlBtn;
    $("wlTitle").textContent = t.wlTitle;
    $("closeWatchBtn").textContent = t.close;
    $("wlNote").textContent = t.wlNote;
    $("wlAddBtn").textContent = t.wlAdd;
    $("wlHint").textContent = t.wlHint;
    $("execBtn").textContent = t.execBtn;
    $("execTitle").textContent = t.execTitle;
    $("closeExecBtn").textContent = t.close;
    $("execNote").textContent = t.execNote;
    $("execCopyBtn").textContent = t.execCopy;
    $("subOpenBtn").textContent = t.subscribe;
    $("sourcesBtn").textContent = t.sources;
    $("themeBtn").textContent = document.body.classList.contains("light") ? t.themeDark : t.themeLight;
    $("lblTotal").textContent = t.lblTotal;
    $("lbl24h").textContent = t.lbl24h;
    $("lblCrit").textContent = t.lblCrit;
    $("lblCve").textContent = t.lblCve;
    $("lblSaved").textContent = t.lblSaved;
    $("lblSources").textContent = t.lblSources;
    $("uiTopTitle").textContent = t.topTitle;
    $("toggleTopBtn").textContent = $("topGrid").style.display === "none" ? t.show : t.hide;
    $("w24").textContent = t.w24; $("w48").textContent = t.w48; $("w168").textContent = t.w168; $("wSaved").textContent = t.wSaved;
    $("cAll").textContent = t.cAll; $("cCve").textContent = t.cCve; $("cNews").textContent = t.cNews; $("cRes").textContent = t.cRes; $("cDet").textContent = t.cDet; $("cCloud").textContent = t.cCloud;
    $("searchIn").placeholder = t.searchPh;
    $("optScore").textContent = t.optScore; $("optNewest").textContent = t.optNewest;
    $("viewModeBtn").textContent = state.compact ? t.compactOn : t.compactOff;
    $("hideReadBtn").textContent = t.hideRead;
    $("resetFiltersBtn").textContent = t.resetFilters;
    $("subTitle").textContent = t.subTitle;
    $("closeSubBtn").textContent = t.close;
    $("subNote").textContent = t.subNote;
    $("subEmailLbl").textContent = t.subEmailLbl;
    $("subSubmitBtn").textContent = t.subSubmit;
    $("subAlt").innerHTML = t.subAlt;
    $("srcModalTitle").textContent = t.srcModalTitle;
    $("closeSourcesBtn").textContent = t.close;
    $("thSrc").textContent = t.thSrc; $("thCat").textContent = t.thCat; $("thSt").textContent = t.thSt; $("thCnt").textContent = t.thCnt;
    $("uiFooter").innerHTML = t.footer;
    renderTop10();
    renderAll();
  }

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 1800);
  }

  function relTime(iso) {
    const ep = Date.parse(iso || "");
    if (!ep) return "";
    const t = tr();
    const mins = Math.max(0, Math.round((Date.now() - ep) / 60000));
    if (mins < 60) return t.relMin(mins);
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return t.relHr(hrs);
    return t.relDay(Math.round(hrs / 24));
  }

  function filteredItems(opts) {
    const ignoreTag = !!(opts && opts.ignoreTag);
    const now = Date.now();
    const ql = state.q.trim().toLowerCase();
    let list = (data.items || []).filter((it) => {
      if (state.win === "saved") {
        if (!savedSet.has(it.id)) return false;
      } else {
        const hrs = Number(state.win);
        const ep = Date.parse(it.published || "");
        if (ep && (now - ep) > hrs * 3600000) return false;
      }
      if (state.cat !== "all" && it.cat !== state.cat) return false;
      if (state.sourceId && it.source_id !== state.sourceId) return false;
      if (!ignoreTag && state.tag && !(it.tags || []).includes(state.tag)) return false;
      if (!ignoreTag && state.onlyWatch && !matchesWatchlist(it)) return false;
      if (state.onlyCrit && it.severity !== "critical") return false;
      if (state.onlyCve && !(it.cves || []).length) return false;
      if (state.hideRead && readSet.has(it.id)) return false;
      if (ql) {
        if (!itemBlob(it).includes(ql)) return false;
      }
      return true;
    });
    if (state.sort === "newest") list.sort((a, b) => Date.parse(b.published || "") - Date.parse(a.published || ""));
    else list.sort((a, b) => (Number(matchesWatchlist(b)) - Number(matchesWatchlist(a))) || (b.score - a.score) || (Date.parse(b.published || "") - Date.parse(a.published || "")));
    return list;
  }

  function renderStats() {
    const st = data.stats || {};
    const items = data.items || [];
    const now = Date.now();
    // Live client-side 24h count so KPI always matches the rendered list exactly
    const live24h = items.filter((it) => {
      const ep = Date.parse(it.published || "");
      return !ep || (now - ep) <= 24 * 3600000;
    }).length;
    const liveCrit = items.filter((it) => it.severity === "critical").length;
    const liveCves = new Set(items.flatMap((it) => it.cves || [])).size;
    $("stTotal").textContent = items.length;
    $("st24h").textContent = live24h;
    $("stCrit").textContent = liveCrit;
    $("stCves").textContent = liveCves;
    $("stSaved").textContent = savedSet.size;
    $("stSources").textContent = `${st.sources_ok ?? 0}/${st.sources_total ?? 0}`;
    $("stUpdated").textContent = data.generated_at ? relTime(data.generated_at) : "—";
    $("kpiAll").classList.toggle("active", state.win === "168" && !state.onlyCrit && !state.onlyCve);
    $("kpi24h").classList.toggle("active", state.win === "24" && !state.onlyCrit && !state.onlyCve);
    $("kpiCrit").classList.toggle("active", state.onlyCrit);
    $("kpiCve").classList.toggle("active", state.onlyCve);
    $("kpiSaved").classList.toggle("active", state.win === "saved");
  }

  function renderTop10() {
    const t = tr();
    const byId = new Map((data.items || []).map((x) => [x.id, x]));
    const tops = (data.top_ids || []).map((id) => byId.get(id)).filter(Boolean);
    const box = $("topGrid");
    if (!tops.length) {
      box.className = "";
      box.innerHTML = `<div class="empty">${t.emptyTop}</div>`;
      return;
    }
    const hero = tops[0];
    const side = tops.slice(1, 5);
    const more = tops.slice(5, 10);
    const badgeFor = (it) => it.severity === "critical"
      ? `<span class="pill crit">${t.sevCrit}</span>`
      : it.severity === "high"
      ? `<span class="pill high">${t.sevHigh}</span>`
      : "";
    const heroCls = hero.severity === "high" ? " is-high" : "";
    const heroCves = (hero.cves || []).slice(0, 3).map((c) => `<a class="pill cve" href="https://nvd.nist.gov/vuln/detail/${encodeURIComponent(c)}" target="_blank" rel="noopener">${esc(c)}</a>`).join("");
    const sideHtml = side.map((it, i) => {
      const sevCls = it.severity === "critical" ? "crit" : it.severity === "high" ? "high" : "";
      const rank = String(i + 2).padStart(2, "0");
      return `<div class="side-item ${sevCls}">
        <div class="top-rank">${rank}</div>
        <div class="side-body">
          <a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a>
          <div class="top-meta">${badgeFor(it)}<span>${esc(it.source)}</span><span class="dot">·</span><span>${esc(relTime(it.published))}</span></div>
        </div>
      </div>`;
    }).join("");
    const moreHtml = more.length ? `<div class="lead-more">${more.map((it, i) => {
      const sevCls = it.severity === "critical" ? "crit" : it.severity === "high" ? "high" : "";
      const rank = String(i + 6).padStart(2, "0");
      return `<div class="mini-item ${sevCls}">
        <div class="mini-head"><span class="top-rank">${rank}</span><span>${esc(relTime(it.published))}</span></div>
        <a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a>
        <div class="top-meta">${badgeFor(it)}<span>${esc(it.source)}</span></div>
      </div>`;
    }).join("")}</div>` : "";
    box.className = "";
    box.innerHTML = `<div class="lead-layout">
      <article class="hero-card${heroCls}">
        <div class="hero-meta">${badgeFor(hero)}<strong>${esc(hero.source)}</strong><span class="dot">·</span><span>${esc(relTime(hero.published))}</span></div>
        <h3 class="hero-title"><a href="${esc(hero.url)}" target="_blank" rel="noopener">${esc(hero.title)}</a></h3>
        ${hero.summary ? `<p class="hero-sum">${esc(hero.summary)}</p>` : ""}
        <div class="hero-foot">
          <div class="nc-tags">${heroCves}</div>
          <a class="hero-read" href="${esc(hero.url)}" target="_blank" rel="noopener">${t.readSrc}</a>
        </div>
      </article>
      <div class="side-stack">${sideHtml}</div>
    </div>${moreHtml}`;
  }

  function renderStackChips() {
    const t = tr();
    const pool = filteredItems({ ignoreTag: true });
    const counts = {};
    pool.forEach((it) => (it.tags || []).forEach((tg) => { counts[tg] = (counts[tg] || 0) + 1; }));
    const watchCount = watchlist.length ? pool.filter(matchesWatchlist).length : 0;
    const keys = Object.keys(STACK_LABELS).filter((k) => counts[k] > 0 || state.tag === k);
    const wlChip = (watchlist.length && (watchCount > 0 || state.onlyWatch))
      ? `<button type="button" class="chip wl-chip ${state.onlyWatch ? "active" : ""}" id="wlFilterChip">${t.wlChip}<span class="cnt">${watchCount}</span></button>`
      : "";
    const srcChip = state.sourceId
      ? `<button type="button" class="chip active" id="srcFilterChip">${esc(t.srcFilterLbl)}: ${esc(state.sourceName || state.sourceId)} ×</button>`
      : "";
    $("stackChips").innerHTML = `<span style="font-size:11px;color:var(--muted)">${t.stackLabel}</span>` + srcChip + wlChip +
      (keys.length
        ? keys.map((k) => `<button type="button" class="chip ${state.tag === k ? "active" : ""}" data-tag="${k}">${esc(STACK_LABELS[k])}<span class="cnt">${counts[k] || 0}</span></button>`).join("")
        : ((wlChip || srcChip) ? "" : `<span style="font-size:11px;color:var(--muted);opacity:.7">—</span>`));
    const sc = $("srcFilterChip");
    if (sc) sc.onclick = () => { state.sourceId = ""; state.sourceName = ""; renderAll(); };
    const wc = $("wlFilterChip");
    if (wc) wc.onclick = () => { state.onlyWatch = !state.onlyWatch; renderAll(); };
    $("stackChips").querySelectorAll("[data-tag]").forEach((b) => {
      b.onclick = () => { state.tag = state.tag === b.dataset.tag ? "" : b.dataset.tag; renderAll(); };
    });
  }

  function renderList() {
    const t = tr();
    const list = filteredItems();
    const grid = $("newsGrid");
    grid.classList.toggle("compact", state.compact);
    $("shownCount").textContent = t.items(list.length);
    const hasFilter = state.cat !== "all" || state.tag || state.sourceId || state.onlyWatch || state.onlyCrit || state.onlyCve || state.q || state.hideRead;
    $("resetFiltersBtn").style.display = hasFilter ? "inline-block" : "none";

    grid.innerHTML = list.length
      ? list.map((it) => {
          const isRead = readSet.has(it.id);
          const isSaved = savedSet.has(it.id);
          const isWatched = matchesWatchlist(it);
          const sigs = getSignals(it);
          const sevCls = it.severity === "critical" ? "crit" : it.severity === "high" ? "high" : "";
          const sevPill = it.severity === "critical" ? `<span class="pill crit">${t.sevCrit}</span>` : it.severity === "high" ? `<span class="pill high">${t.sevHigh}</span>` : "";
          const watchPill = isWatched ? `<span class="pill watch">${t.wlBadge}</span>` : "";
          const ransomPill = sigs.includes("ransom") ? `<span class="pill ransom">${t.badgeRansom}</span>` : "";
          const rulePill = sigs.includes("rule") ? `<span class="pill rule">${t.badgeRule}</span>` : "";
          const pocPill = sigs.includes("poc") ? `<span class="pill poc">${t.badgePoc}</span>` : "";
          const cvePills = (it.cves || []).slice(0, 4).map((c) => `<a class="pill cve" href="https://nvd.nist.gov/vuln/detail/${encodeURIComponent(c)}" target="_blank" rel="noopener">${esc(c)}</a>`).join("");
          const tagPills = (it.tags || []).slice(0, 3).map((tg) => `<span class="pill info">${esc(STACK_LABELS[tg] || tg)}</span>`).join("");
          return `<article class="news-card ${sevCls} ${isWatched ? "is-watched" : ""} ${isRead ? "read" : ""}" data-id="${esc(it.id)}">
            <div class="nc-head">
              <span style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap">${watchPill}${ransomPill}${sevPill}${rulePill}${pocPill}<strong>${esc(it.source)}</strong> · ${esc(t.cats[it.cat] || it.cat)}</span>
              <span>${esc(relTime(it.published))}</span>
            </div>
            <div class="nc-title"><a href="${esc(it.url)}" target="_blank" rel="noopener" data-read="${esc(it.id)}">${esc(it.title)}</a></div>
            ${it.summary ? `<div class="nc-sum">${esc(it.summary)}</div>` : ""}
            <div class="nc-tags">${cvePills}${tagPills}</div>
            <div class="nc-foot">
              <div class="row">
                <button type="button" class="btn ghost sm${isSaved ? " is-saved" : ""}" data-save="${esc(it.id)}">${isSaved ? t.savedBtn : t.saveBtn}</button>
                <button type="button" class="btn ghost sm" data-markread="${esc(it.id)}">${isRead ? t.markUnread : t.markRead}</button>
              </div>
              <a class="btn sm" href="${esc(it.url)}" target="_blank" rel="noopener" data-read="${esc(it.id)}">${t.readSrc}</a>
            </div>
          </article>`;
        }).join("")
      : `<div class="empty">${t.emptyList}</div>`;

    grid.querySelectorAll("[data-save]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.save;
        if (savedSet.has(id)) { savedSet.delete(id); toast(t.toastRemoved); }
        else { savedSet.add(id); toast(t.toastSaved); }
        saveSet(SAVE_KEY, savedSet);
        renderStats(); renderList();
      };
    });
    grid.querySelectorAll("[data-markread]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.markread;
        if (readSet.has(id)) readSet.delete(id); else readSet.add(id);
        saveSet(READ_KEY, readSet);
        if (state.hideRead) renderStackChips();
        renderList();
      };
    });
    grid.querySelectorAll("[data-read]").forEach((a) => {
      a.addEventListener("click", () => {
        const id = a.dataset.read;
        readSet.add(id);
        saveSet(READ_KEY, readSet);
        const card = a.closest(".news-card");
        if (card) {
          card.classList.add("read");
          const btn = card.querySelector("[data-markread]");
          if (btn) btn.textContent = t.markUnread;
        }
      });
    });
  }

  function renderSourcesModal() {
    const t = tr();
    const srcs = data.sources || [];
    const ok = srcs.filter((s) => s.ok).length;
    $("srcHealthCount").textContent = `${ok}/${srcs.length}`;
    $("sourcesBody").innerHTML = srcs.map((s) => `<tr>
      <td><button type="button" class="src-filter-btn" data-srcid="${esc(s.id)}" data-srcname="${esc(s.name)}" title="Filter feed to ${esc(s.name)}">${esc(s.name)}</button><a class="src-ext" href="${esc(s.url)}" target="_blank" rel="noopener" title="Open RSS feed">↗</a></td>
      <td>${esc(t.cats[s.cat] || s.cat)}</td>
      <td>${s.ok ? `<span class="pill rule">${t.stOk}</span>` : `<span class="pill crit" title="${esc(s.error || "")}">${t.stFail}</span>`}</td>
      <td class="mono">${s.count ?? 0}</td>
    </tr>`).join("");
    $("sourcesBody").querySelectorAll("[data-srcid]").forEach((b) => {
      b.onclick = () => {
        state.sourceId = b.dataset.srcid;
        state.sourceName = b.dataset.srcname;
        state.win = "168";
        state.cat = "all";
        closeModals();
        renderAll();
      };
    });
  }

  function renderTrendingCves() {
    const sec = $("cveTrendSection");
    const box = $("cveTrendList");
    if (!sec || !box) return;
    const now = Date.now();
    const hrs = state.win === "saved" ? 168 : Number(state.win);
    const map = new Map();
    (data.items || []).forEach((it) => {
      if (state.win === "saved") { if (!savedSet.has(it.id)) return; }
      else {
        const ep = Date.parse(it.published || "");
        if (ep && (now - ep) > hrs * 3600000) return;
      }
      (it.cves || []).forEach((rawCve) => {
        const cve = String(rawCve || "").toUpperCase();
        if (!cve) return;
        let rec = map.get(cve);
        if (!rec) { rec = { cve, sources: new Set(), count: 0, kev: false, crit: false }; map.set(cve, rec); }
        rec.sources.add(it.source_id || it.source);
        rec.count++;
        if (it.source_id === "cisa-kev") rec.kev = true;
        if (it.severity === "critical") rec.crit = true;
      });
    });
    const list = Array.from(map.values())
      .sort((a, b) => (Number(b.kev) - Number(a.kev)) || (b.sources.size - a.sources.size) || (Number(b.crit) - Number(a.crit)) || (b.count - a.count))
      .slice(0, 10);
    if (!list.length) { sec.style.display = "none"; return; }
    sec.style.display = "block";
    const activeQ = state.q.trim().toUpperCase();
    box.innerHTML = list.map((r) => {
      const cls = r.kev ? " is-kev" : r.crit ? " is-crit" : "";
      const act = activeQ === r.cve ? " active" : "";
      const meta = r.kev ? "KEV" : r.sources.size > 1 ? `${r.sources.size}×` : "";
      return `<button type="button" class="cve-trend-btn${cls}${act}" data-cve="${esc(r.cve)}" title="Filter news mentioning ${esc(r.cve)}">` +
        `<span class="cve-id">${esc(r.cve)}</span>` +
        (meta ? `<span class="cve-meta">${esc(meta)}</span>` : "") +
        `</button>`;
    }).join("");
    box.querySelectorAll("[data-cve]").forEach((b) => {
      b.onclick = () => {
        const cve = b.dataset.cve;
        state.q = state.q.trim().toUpperCase() === cve ? "" : cve;
        $("searchIn").value = state.q;
        renderAll();
      };
    });
  }

  function renderAll() {
    renderStats();
    renderTrendingCves();
    renderStackChips();
    renderList();
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.win === state.win));
    document.querySelectorAll(".cat-btn").forEach((b) => b.classList.toggle("active", b.dataset.cat === state.cat));
  }

  // Wiring
  $("langBtn").onclick = () => {
    lang = lang === "en" ? "arz" : "en";
    try { localStorage.setItem(LANG_KEY, lang); } catch {}
    applyLang();
  };
  document.querySelectorAll(".seg-btn").forEach((b) => { b.onclick = () => { state.win = b.dataset.win; renderAll(); }; });
  document.querySelectorAll(".cat-btn").forEach((b) => { b.onclick = () => { state.cat = b.dataset.cat; renderAll(); }; });
  $("searchIn").oninput = (e) => { state.q = e.target.value; renderStackChips(); renderList(); };
  $("sortSel").onchange = (e) => { state.sort = e.target.value; renderList(); };
  $("viewModeBtn").onclick = () => { state.compact = !state.compact; $("viewModeBtn").textContent = state.compact ? tr().compactOn : tr().compactOff; renderList(); };
  $("hideReadBtn").onclick = () => { state.hideRead = !state.hideRead; $("hideReadBtn").classList.toggle("active", state.hideRead); renderStackChips(); renderList(); };
  $("resetFiltersBtn").onclick = () => { state = { ...state, cat: "all", tag: "", sourceId: "", sourceName: "", onlyWatch: false, onlyCrit: false, onlyCve: false, q: "", hideRead: false }; $("searchIn").value = ""; $("hideReadBtn").classList.remove("active"); renderAll(); };
  $("kpiAll").onclick = () => { state.win = "168"; state.onlyCrit = false; state.onlyCve = false; renderAll(); };
  $("kpi24h").onclick = () => { state.win = "24"; state.onlyCrit = false; state.onlyCve = false; renderAll(); };
  $("kpiCrit").onclick = () => { state.onlyCrit = !state.onlyCrit; state.onlyCve = false; if (state.onlyCrit && state.win === "saved") state.win = "168"; renderAll(); };
  $("kpiCve").onclick = () => { state.onlyCve = !state.onlyCve; state.onlyCrit = false; if (state.onlyCve && state.win === "saved") state.win = "168"; renderAll(); };
  $("kpiSaved").onclick = () => { state.win = "saved"; state.onlyCrit = false; state.onlyCve = false; renderAll(); };

  $("toggleTopBtn").onclick = () => {
    const g = $("topGrid");
    const hide = g.style.display !== "none";
    g.style.display = hide ? "none" : "block";
    $("toggleTopBtn").textContent = hide ? tr().show : tr().hide;
  };

  function getTopStories() {
    const byId = new Map((data.items || []).map((x) => [x.id, x]));
    return (data.top_ids || []).map((id) => byId.get(id)).filter(Boolean);
  }
  function buildMarkdownBrief() {
    const tops = getTopStories();
    return [
      `# SOC Morning Brief (${new Date().toISOString().slice(0, 10)})`,
      `> ${data.stats?.total || 0} stories · ${data.stats?.critical || 0} critical · ${data.stats?.cves || 0} CVEs · ${data.stats?.sources_ok || 0}/${data.stats?.sources_total || 0} sources`,
      "",
      ...tops.map((it, i) => `${i + 1}. ${it.severity === "critical" ? "[CRITICAL] " : ""}**[${it.title}](${it.url})** — *${it.source}*${it.cves?.length ? ` (\`${it.cves.join(", ")}\`)` : ""}`),
      "",
      `Source: https://medhattfathy.github.io/soc-morning-brief/`,
    ].join("\n");
  }
  function buildSlackBrief() {
    const tops = getTopStories();
    return [
      `*SOC Morning Brief — ${new Date().toISOString().slice(0, 10)}*`,
      `_${data.stats?.total || 0} stories · ${data.stats?.critical || 0} critical · ${data.stats?.cves || 0} CVEs_`,
      "",
      ...tops.map((it, i) => `${i + 1}. ${it.severity === "critical" ? ":rotating_light: " : ""}<${it.url}|${it.title}> — _${it.source}_${it.cves?.length ? ` \`${it.cves.slice(0, 3).join(", ")}\`` : ""}`),
      "",
      `<https://medhattfathy.github.io/soc-morning-brief/|Open full brief>`,
    ].join("\n");
  }
  function buildTeamsBrief() {
    const tops = getTopStories();
    const kevs = tops.filter((x) => x.source_id === "cisa-kev" || x.severity === "critical");
    const lines = [
      `SOC MORNING BRIEF (${new Date().toISOString().slice(0, 10)})`,
      `Stats: ${data.stats?.total || 0} stories | ${data.stats?.critical || 0} critical | ${data.stats?.cves || 0} CVEs`,
      "",
    ];
    if (kevs.length) {
      lines.push("ACTION REQUIRED / CRITICAL:");
      kevs.forEach((it) => lines.push(`- ${it.title} (${it.source}) ${it.url}`));
      lines.push("");
    }
    lines.push("TOP 10:");
    tops.forEach((it, i) => lines.push(`${i + 1}. ${it.title} [${it.source}] — ${it.url}`));
    lines.push("", "Live: https://medhattfathy.github.io/soc-morning-brief/");
    return lines.join("\n");
  }
  async function copyText(txt, okMsg) {
    try { await navigator.clipboard.writeText(txt); toast(okMsg); }
    catch { toast(tr().toastCopyFail); }
  }

  $("copyBriefBtn").onclick = () => {
    try { $("webhookUrl").value = localStorage.getItem(WEBHOOK_KEY) || ""; } catch {}
    $("whStatus").style.display = "none";
    $("exportModal").classList.add("show");
  };
  $("expMdBtn").onclick = () => copyText(buildMarkdownBrief(), tr().toastCopied);
  $("expSlackBtn").onclick = () => copyText(buildSlackBrief(), tr().toastSlack);
  $("expTeamsBtn").onclick = () => copyText(buildTeamsBrief(), tr().toastTeams);
  $("expRssBtn").onclick = () => copyText(RSS_URL, tr().toastRss);
  $("expJsonBtn").onclick = () => {
    const blob = new Blob([JSON.stringify({ generated_at: data.generated_at, stats: data.stats, top: getTopStories(), items: filteredItems() }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `soc-morning-brief-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(tr().toastJson);
  };
  $("whSendBtn").onclick = async () => {
    const t = tr();
    const url = ($("webhookUrl").value || "").trim();
    const st = $("whStatus");
    const btn = $("whSendBtn");
    st.style.display = "block";
    if (!/^https:\/\/\S+/i.test(url)) { st.className = "sub-status err"; st.textContent = t.whBadUrl; return; }
    try { localStorage.setItem(WEBHOOK_KEY, url); } catch {}
    btn.disabled = true; btn.textContent = t.whSending;
    const isDiscord = /discord(?:app)?\.com\/api\/webhooks\//i.test(url);
    const body = isDiscord
      ? { content: buildMarkdownBrief().slice(0, 1950) }
      : { text: buildSlackBrief() };
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      st.className = "sub-status ok"; st.textContent = t.whOk;
    } catch {
      st.className = "sub-status err"; st.textContent = t.whFail;
    } finally {
      btn.disabled = false; btn.textContent = t.whSend;
    }
  };

  $("themeBtn").onclick = () => {
    document.body.classList.toggle("light");
    const isLight = document.body.classList.contains("light");
    $("themeBtn").textContent = isLight ? tr().themeDark : tr().themeLight;
    try { localStorage.setItem(THEME_KEY, isLight ? "light" : "dark"); } catch {}
  };
  try { if (localStorage.getItem(THEME_KEY) === "light") document.body.classList.add("light"); } catch {}

  // Watchlist modal logic
  function renderWatchTags() {
    const t = tr();
    $("watchlistBtn").textContent = watchlist.length ? `${t.wlBtn} (${watchlist.length})` : t.wlBtn;
    $("wlTags").innerHTML = watchlist.length
      ? watchlist.map((kw, i) => `<span class="wl-pill">${esc(kw)}<button type="button" data-rmwl="${i}" aria-label="Remove ${esc(kw)}">×</button></span>`).join("")
      : `<span style="font-size:12px;color:var(--muted)">${t.wlEmpty}</span>`;
    $("wlTags").querySelectorAll("[data-rmwl]").forEach((b) => {
      b.onclick = () => {
        watchlist.splice(Number(b.dataset.rmwl), 1);
        saveWatchlist();
        if (!watchlist.length) state.onlyWatch = false;
        renderWatchTags();
        renderAll();
      };
    });
  }
  function addWatchKeywords() {
    const raw = ($("wlInput").value || "").trim();
    if (!raw) return;
    raw.split(",").map((s) => s.trim()).filter(Boolean).forEach((kw) => {
      if (!watchlist.some((x) => x.toLowerCase() === kw.toLowerCase())) watchlist.push(kw.slice(0, 40));
    });
    $("wlInput").value = "";
    saveWatchlist();
    renderWatchTags();
    renderAll();
  }
  $("watchlistBtn").onclick = () => { renderWatchTags(); $("watchModal").classList.add("show"); setTimeout(() => $("wlInput").focus(), 40); };
  $("wlAddBtn").onclick = addWatchKeywords;
  $("wlInput").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addWatchKeywords(); } });

  // Weekly Executive Summary generator
  function buildExecBullets() {
    const items = data.items || [];
    const total = items.length;
    const kevs = items.filter((x) => x.source_id === "cisa-kev");
    const crits = items.filter((x) => x.severity === "critical");
    const cveSet = new Set(items.flatMap((x) => x.cves || []));
    const ruleCnt = items.filter((x) => getSignals(x).includes("rule")).length;
    const pocCnt = items.filter((x) => getSignals(x).includes("poc")).length;
    const tagCounts = {};
    items.forEach((it) => (it.tags || []).forEach((tg) => { tagCounts[tg] = (tagCounts[tg] || 0) + 1; }));
    const topStacks = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${STACK_LABELS[k] || k} (${v})`);
    const topKevs = (kevs.length ? kevs : crits).slice(0, 3).map((x) => x.cves?.[0] ? `${x.cves[0]} (${x.source})` : x.title.slice(0, 70));
    const topAction = items.find((x) => getSignals(x).includes("rule") || getSignals(x).includes("poc"));

    if (lang === "arz") {
      return [
        { lbl: "1 · ملخص الأسبوع", txt: `اتجمّع ${total} خبر وتقرير من ${data.stats?.sources_ok || 37} مصدر رسمي خلال آخر 7 أيام (${crits.length} حرج، ${kevs.length} ثغرة CISA KEV مستغلة، و${cveSet.size} CVE فريد).` },
        { lbl: "2 · أهم الثغرات المستغلة فعليًا", txt: topKevs.length ? topKevs.join(" · ") : "مفيش ثغرات KEV جديدة مسجلة الأسبوع ده." },
        { lbl: "3 · أكتر التقنيات المستهدفة", txt: topStacks.length ? topStacks.join(" · ") : "توزيع طبيعي بين المصادر." },
        { lbl: "4 · قواعد الكشف والـ PoCs", txt: `اتنشر ${ruleCnt} مقال فيها قواعد كشف (Sigma/YARA/KQL) و${pocCnt} خبر فيها إشارة لـ PoC / Exploit عام${topAction ? ` — أبرزها: ${topAction.title.slice(0, 85)}` : ""}.` },
        { lbl: "5 · أولوية الـ SOC الأسبوع الجاي", txt: kevs.length ? "تأكيد الـ Patching وتفعيل الـ Hunting للثغرات المضافة لـ CISA KEV ومراجعة التنبيهات على أكتر الأنظمة المستهدفة أعلاه." : "مراجعة الثغرات الحرجة وتحديث قواعد الـ Detection الجديدة والتركيز على محاولات الاستغلال الأولي." },
      ];
    }
    return [
      { lbl: "1 · Weekly Volume & Posture", txt: `Monitored ${total} items across ${data.stats?.sources_ok || 37} official feeds over the last 7 days (${crits.length} critical, ${kevs.length} CISA KEV active exploits, ${cveSet.size} unique CVEs).` },
      { lbl: "2 · Priority Exploited Vulnerabilities", txt: topKevs.length ? topKevs.join(" · ") : "No new CISA KEV entries recorded this week." },
      { lbl: "3 · Most Impacted Platforms", txt: topStacks.length ? topStacks.join(" · ") : "Broad distribution across vendors." },
      { lbl: "4 · Detection & Exploit Readiness", txt: `${ruleCnt} detection rule write-ups (Sigma/YARA/KQL) and ${pocCnt} public PoC/exploit mentions tracked${topAction ? ` — notable: ${topAction.title.slice(0, 85)}` : ""}.` },
      { lbl: "5 · Recommended Focus Next Week", txt: kevs.length ? "Verify patch coverage and run retroactive hunts for newly listed CISA KEV CVEs across the top impacted platforms above." : "Review critical vendor PSIRTs, deploy newly released detection content, and audit perimeter/cloud exposure." },
    ];
  }
  function renderExecSummary() {
    const bullets = buildExecBullets();
    $("execBody").innerHTML = bullets.map((b) => `<div class="exec-item"><div class="ex-lbl">${esc(b.lbl)}</div><p>${esc(b.txt)}</p></div>`).join("");
  }
  $("execBtn").onclick = () => { renderExecSummary(); $("execModal").classList.add("show"); };
  $("execCopyBtn").onclick = () => {
    const d = new Date().toISOString().slice(0, 10);
    const txt = [`SOC Weekly Executive Summary (${d})`, "", ...buildExecBullets().map((b) => `- ${b.lbl}: ${b.txt}`), "", "Live Brief: https://medhattfathy.github.io/soc-morning-brief/"].join("\n");
    copyText(txt, tr().toastExec);
  };

  // Modals & keyboard shortcuts
  const openSubModal = () => { $("subModal").classList.add("show"); setTimeout(() => $("subEmail").focus(), 40); };
  const closeModals = () => {
    ["subModal", "sourcesModal", "exportModal", "watchModal", "execModal"].forEach((id) => $(id).classList.remove("show"));
  };
  const openSourcesModal = () => { renderSourcesModal(); $("sourcesModal").classList.add("show"); };

  $("subOpenBtn").onclick = openSubModal;
  $("closeSubBtn").onclick = closeModals;
  $("subModal").onclick = (e) => { if (e.target === $("subModal")) closeModals(); };
  $("closeExportBtn").onclick = closeModals;
  $("exportModal").onclick = (e) => { if (e.target === $("exportModal")) closeModals(); };
  $("closeWatchBtn").onclick = closeModals;
  $("watchModal").onclick = (e) => { if (e.target === $("watchModal")) closeModals(); };
  $("closeExecBtn").onclick = closeModals;
  $("execModal").onclick = (e) => { if (e.target === $("execModal")) closeModals(); };
  $("sourcesBtn").onclick = openSourcesModal;
  $("kpiSources").onclick = openSourcesModal;
  $("closeSourcesBtn").onclick = closeModals;
  $("sourcesModal").onclick = (e) => { if (e.target === $("sourcesModal")) closeModals(); };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeModals(); return; }
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement?.tagName || ""))) {
      e.preventDefault();
      $("searchIn").focus();
    }
  });
  $("subEmail").addEventListener("input", () => {
    const st = $("subStatus");
    if (st.classList.contains("err")) st.style.display = "none";
  });

  $("subForm").onsubmit = async (e) => {
    e.preventDefault();
    const t = tr();
    const email = ($("subEmail").value || "").trim();
    const st = $("subStatus");
    const btn = $("subSubmitBtn");
    const ep = (window.BRIEF_CONFIG?.subscribeEndpoint || "").trim();
    st.style.display = "block";
    if (!ep) {
      st.className = "sub-status err";
      st.textContent = t.subNoEp;
      return;
    }
    btn.disabled = true;
    btn.textContent = t.subSubmitting;
    st.style.display = "none";
    try {
      // Google Apps Script Web Apps do not answer CORS preflight (OPTIONS),
      // so use text/plain;charset=utf-8 (CORS simple request) when posting to script.google.com.
      const isGas = /^https:\/\/script\.google\.com\//i.test(ep);
      const r = await fetch(ep, {
        method: "POST",
        headers: {
          "Content-Type": isGas ? "text/plain;charset=utf-8" : "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ action: "subscribe", email, lang, source: "soc-morning-brief" }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      let res = null;
      try { res = await r.json(); } catch {}
      if (res && res.ok === false) {
        st.style.display = "block";
        st.className = "sub-status err";
        if (res.error === "invalid_domain") st.textContent = t.subInvalidDomain;
        else if (res.error === "rate_limited") st.textContent = t.subRateLimited;
        else st.textContent = t.subErr;
        return;
      }
      st.style.display = "block";
      if (res && (res.status === "already_subscribed" || res.alreadySubscribed)) {
        st.className = "sub-status";
        st.textContent = t.subAlready;
      } else if (res && res.status === "pending_confirmation") {
        st.className = "sub-status ok";
        st.textContent = t.subPending;
        $("subEmail").value = "";
      } else {
        st.className = "sub-status ok";
        st.textContent = t.subOk;
        $("subEmail").value = "";
      }
    } catch {
      st.style.display = "block";
      st.className = "sub-status err";
      st.textContent = t.subErr;
    } finally {
      btn.disabled = false;
      btn.textContent = t.subSubmit;
    }
  };

  async function init() {
    applyLang();
    try {
      const res = await fetch(`data/brief.json?t=${Math.floor(Date.now() / 60000)}`);
      if (!res.ok) throw new Error("fetch failed");
      data = await res.json();
    } catch {
      data = { items: [], sources: [], top_ids: [], stats: {} };
    }
    renderTop10();
    renderAll();
    if (state.win === "24" && filteredItems().length === 0 && (data.items || []).length > 0) {
      state.win = "168";
      renderAll();
    }
  }
  init();
})();
