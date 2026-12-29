/* SOC Morning Brief — Arabic RTL Frontend
 * Author: Medhat Fathy (medhattfathy)
 * To enable public email subscriptions, set subscribeEndpoint to your
 * Formspree / Brevo / Buttondown / Cloudflare Worker POST URL.
 */
window.BRIEF_CONFIG = {
  subscribeEndpoint: "",
};

(function () {
  "use strict";

  const READ_KEY = "soc_brief_read_v1";
  const SAVE_KEY = "soc_brief_saved_v1";
  const THEME_KEY = "soc_brief_theme_v1";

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
  const CAT_LABELS = {
    cve: "ثغرات / KEV",
    news: "أخبار",
    research: "أبحاث و DFIR",
    detection: "Detection",
    cloud: "Cloud",
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const loadSet = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || "[]")); } catch { return new Set(); } };
  const saveSet = (k, s) => { try { localStorage.setItem(k, JSON.stringify(Array.from(s))); } catch {} };

  let data = { items: [], sources: [], top_ids: [], stats: {} };
  let readSet = loadSet(READ_KEY);
  let savedSet = loadSet(SAVE_KEY);
  let state = { win: "24", cat: "all", tag: "", onlyCrit: false, onlyCve: false, q: "", sort: "score", compact: false, hideRead: false };

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 1800);
  }

  function relTime(iso) {
    const ep = Date.parse(iso || "");
    if (!ep) return "";
    const mins = Math.max(0, Math.round((Date.now() - ep) / 60000));
    if (mins < 60) return `منذ ${mins} د`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `منذ ${hrs} س`;
    return `منذ ${Math.round(hrs / 24)} يوم`;
  }

  function filteredItems() {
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
      if (state.tag && !(it.tags || []).includes(state.tag)) return false;
      if (state.onlyCrit && it.severity !== "critical") return false;
      if (state.onlyCve && !(it.cves || []).length) return false;
      if (state.hideRead && readSet.has(it.id)) return false;
      if (ql) {
        const blob = `${it.title} ${it.summary} ${it.source} ${(it.cves || []).join(" ")} ${(it.tags || []).join(" ")}`.toLowerCase();
        if (!blob.includes(ql)) return false;
      }
      return true;
    });
    if (state.sort === "newest") list.sort((a, b) => Date.parse(b.published || "") - Date.parse(a.published || ""));
    else list.sort((a, b) => (b.score - a.score) || (Date.parse(b.published || "") - Date.parse(a.published || "")));
    return list;
  }

  function renderStats() {
    const st = data.stats || {};
    $("stTotal").textContent = st.total ?? data.items.length;
    $("st24h").textContent = st.last_24h ?? 0;
    $("stCrit").textContent = st.critical ?? 0;
    $("stCves").textContent = st.cves ?? 0;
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
    const byId = new Map((data.items || []).map((x) => [x.id, x]));
    const tops = (data.top_ids || []).map((id) => byId.get(id)).filter(Boolean);
    $("topGrid").innerHTML = tops.length
      ? tops.map((it, idx) => {
          const sevCls = it.severity === "critical" ? "crit" : it.severity === "high" ? "high" : "";
          const badge = it.severity === "critical" ? `<span class="pill crit">حرج</span>` : it.severity === "high" ? `<span class="pill high">مهم</span>` : `<span class="pill info">#${idx + 1}</span>`;
          return `<div class="top-item ${sevCls}">
            <div class="top-meta"><span>${badge} ${esc(it.source)}</span><span>${esc(relTime(it.published))}</span></div>
            <a href="${esc(it.url)}" target="_blank" rel="noopener">${idx + 1}. ${esc(it.title)}</a>
          </div>`;
        }).join("")
      : `<div class="empty">لا توجد أخبار محمّلة بعد — انتظر تشغيل GitHub Actions أو حدّث الصفحة بعد دقيقة.</div>`;
  }

  function renderStackChips() {
    const counts = {};
    (data.items || []).forEach((it) => (it.tags || []).forEach((t) => { counts[t] = (counts[t] || 0) + 1; }));
    const keys = Object.keys(STACK_LABELS).filter((k) => counts[k]);
    $("stackChips").innerHTML = `<span style="font-size:11px;color:var(--muted)">تصفية بالـ Stack:</span>` +
      keys.map((k) => `<button type="button" class="chip ${state.tag === k ? "active" : ""}" data-tag="${k}">${esc(STACK_LABELS[k])}<span class="cnt">${counts[k]}</span></button>`).join("");
    $("stackChips").querySelectorAll("[data-tag]").forEach((b) => {
      b.onclick = () => { state.tag = state.tag === b.dataset.tag ? "" : b.dataset.tag; renderAll(); };
    });
  }

  function renderList() {
    const list = filteredItems();
    const grid = $("newsGrid");
    grid.classList.toggle("compact", state.compact);
    $("shownCount").textContent = `${list.length} خبر`;
    const hasFilter = state.cat !== "all" || state.tag || state.onlyCrit || state.onlyCve || state.q || state.hideRead;
    $("resetFiltersBtn").style.display = hasFilter ? "inline-block" : "none";

    grid.innerHTML = list.length
      ? list.map((it) => {
          const isRead = readSet.has(it.id);
          const isSaved = savedSet.has(it.id);
          const sevCls = it.severity === "critical" ? "crit" : it.severity === "high" ? "high" : "";
          const sevPill = it.severity === "critical" ? `<span class="pill crit">حرج</span>` : it.severity === "high" ? `<span class="pill high">مهم</span>` : "";
          const cvePills = (it.cves || []).slice(0, 4).map((c) => `<a class="pill cve" href="https://nvd.nist.gov/vuln/detail/${encodeURIComponent(c)}" target="_blank" rel="noopener">${esc(c)}</a>`).join("");
          const tagPills = (it.tags || []).slice(0, 3).map((t) => `<span class="pill info">${esc(STACK_LABELS[t] || t)}</span>`).join("");
          return `<article class="news-card ${sevCls} ${isRead ? "read" : ""}" data-id="${esc(it.id)}">
            <div class="nc-head">
              <span>${sevPill} <strong>${esc(it.source)}</strong> · ${esc(CAT_LABELS[it.cat] || it.cat)}</span>
              <span>${esc(relTime(it.published))}</span>
            </div>
            <div class="nc-title"><a href="${esc(it.url)}" target="_blank" rel="noopener" data-read="${esc(it.id)}">${esc(it.title)}</a></div>
            ${it.summary ? `<div class="nc-sum">${esc(it.summary)}</div>` : ""}
            <div class="nc-tags">${cvePills}${tagPills}</div>
            <div class="nc-foot">
              <div class="row">
                <button type="button" class="btn ghost sm" data-save="${esc(it.id)}">${isSaved ? "★ محفوظ" : "☆ حفظ"}</button>
                <button type="button" class="btn ghost sm" data-markread="${esc(it.id)}">${isRead ? "غير مقروء" : "تمت القراءة"}</button>
              </div>
              <a class="btn sm" href="${esc(it.url)}" target="_blank" rel="noopener" data-read="${esc(it.id)}">قراءة المصدر ↗</a>
            </div>
          </article>`;
        }).join("")
      : `<div class="empty">لا توجد نتائج مطابقة للفلاتر الحالية — جرّب «آخر 7 أيام» أو امسح البحث.</div>`;

    grid.querySelectorAll("[data-save]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.save;
        if (savedSet.has(id)) { savedSet.delete(id); toast("اتمسح من المحفوظة"); }
        else { savedSet.add(id); toast("اتحفظ للمراجعة!"); }
        saveSet(SAVE_KEY, savedSet);
        renderStats(); renderList();
      };
    });
    grid.querySelectorAll("[data-markread]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.markread;
        if (readSet.has(id)) readSet.delete(id); else readSet.add(id);
        saveSet(READ_KEY, readSet);
        renderList();
      };
    });
    grid.querySelectorAll("[data-read]").forEach((a) => {
      a.addEventListener("click", () => { readSet.add(a.dataset.read); saveSet(READ_KEY, readSet); });
    });
  }

  function renderSourcesModal() {
    const srcs = data.sources || [];
    const ok = srcs.filter((s) => s.ok).length;
    $("srcHealthCount").textContent = `${ok}/${srcs.length}`;
    $("sourcesBody").innerHTML = srcs.map((s) => `<tr>
      <td><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></td>
      <td>${esc(CAT_LABELS[s.cat] || s.cat)}</td>
      <td>${s.ok ? `<span class="pill" style="color:var(--green)">متصل</span>` : `<span class="pill crit" title="${esc(s.error || "")}">تعذّر مؤقتًا</span>`}</td>
      <td style="font-family:var(--mono)">${s.count ?? 0}</td>
    </tr>`).join("");
  }

  function renderAll() {
    renderStats();
    renderStackChips();
    renderList();
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.win === state.win));
    document.querySelectorAll(".cat-btn").forEach((b) => b.classList.toggle("active", b.dataset.cat === state.cat));
  }

  // Wiring
  document.querySelectorAll(".seg-btn").forEach((b) => { b.onclick = () => { state.win = b.dataset.win; renderAll(); }; });
  document.querySelectorAll(".cat-btn").forEach((b) => { b.onclick = () => { state.cat = b.dataset.cat; renderAll(); }; });
  $("searchIn").oninput = (e) => { state.q = e.target.value; renderList(); };
  $("sortSel").onchange = (e) => { state.sort = e.target.value; renderList(); };
  $("viewModeBtn").onclick = () => { state.compact = !state.compact; $("viewModeBtn").textContent = state.compact ? "عرض البطاقات" : "عرض مضغوط"; renderList(); };
  $("hideReadBtn").onclick = () => { state.hideRead = !state.hideRead; $("hideReadBtn").classList.toggle("active", state.hideRead); renderList(); };
  $("resetFiltersBtn").onclick = () => { state = { ...state, cat: "all", tag: "", onlyCrit: false, onlyCve: false, q: "", hideRead: false }; $("searchIn").value = ""; $("hideReadBtn").classList.remove("active"); renderAll(); };
  $("kpiAll").onclick = () => { state.win = "168"; state.onlyCrit = false; state.onlyCve = false; renderAll(); };
  $("kpi24h").onclick = () => { state.win = "24"; state.onlyCrit = false; state.onlyCve = false; renderAll(); };
  $("kpiCrit").onclick = () => { state.onlyCrit = !state.onlyCrit; state.onlyCve = false; if (state.onlyCrit && state.win === "saved") state.win = "168"; renderAll(); };
  $("kpiCve").onclick = () => { state.onlyCve = !state.onlyCve; state.onlyCrit = false; if (state.onlyCve && state.win === "saved") state.win = "168"; renderAll(); };
  $("kpiSaved").onclick = () => { state.win = "saved"; state.onlyCrit = false; state.onlyCve = false; renderAll(); };

  $("toggleTopBtn").onclick = () => {
    const g = $("topGrid");
    const hide = g.style.display !== "none";
    g.style.display = hide ? "none" : "grid";
    $("toggleTopBtn").textContent = hide ? "إظهار" : "إخفاء";
  };

  $("copyBriefBtn").onclick = async () => {
    const byId = new Map((data.items || []).map((x) => [x.id, x]));
    const tops = (data.top_ids || []).map((id) => byId.get(id)).filter(Boolean);
    const md = [
      `# نشرة الـ SOC اليومية (${new Date().toISOString().slice(0, 10)})`,
      `> ${data.stats?.total || 0} خبر · ${data.stats?.critical || 0} حرج · ${data.stats?.cves || 0} CVE`,
      "",
      ...tops.map((it, i) => `${i + 1}. **[${it.title}](${it.url})** — *${it.source}*${it.cves?.length ? ` (\`${it.cves.join(", ")}\`)` : ""}`),
      "",
      `المصدر: https://medhattfathy.github.io/soc-morning-brief/`,
    ].join("\n");
    try { await navigator.clipboard.writeText(md); toast("تم نسخ ملخص اليوم (Markdown)!"); }
    catch { toast("تعذّر النسخ التلقائي"); }
  };

  $("themeBtn").onclick = () => {
    document.body.classList.toggle("light");
    try { localStorage.setItem(THEME_KEY, document.body.classList.contains("light") ? "light" : "dark"); } catch {}
  };
  try { if (localStorage.getItem(THEME_KEY) === "light") document.body.classList.add("light"); } catch {}

  // Modals
  $("subOpenBtn").onclick = () => $("subModal").classList.add("show");
  $("closeSubBtn").onclick = () => $("subModal").classList.remove("show");
  $("subModal").onclick = (e) => { if (e.target === $("subModal")) $("subModal").classList.remove("show"); };
  $("sourcesBtn").onclick = () => { renderSourcesModal(); $("sourcesModal").classList.add("show"); };
  $("closeSourcesBtn").onclick = () => $("sourcesModal").classList.remove("show");
  $("sourcesModal").onclick = (e) => { if (e.target === $("sourcesModal")) $("sourcesModal").classList.remove("show"); };

  $("subForm").onsubmit = async (e) => {
    e.preventDefault();
    const email = ($("subEmail").value || "").trim();
    const st = $("subStatus");
    const ep = (window.BRIEF_CONFIG?.subscribeEndpoint || "").trim();
    st.style.display = "block";
    if (!ep) {
      st.className = "sub-status";
      st.innerHTML = `بما إن الموقع شغّال Static على GitHub Pages، ربط الإيميل للزوار يحتاج Endpoint خارجي (Formspree / Brevo / Cloudflare Worker).<br/>لإيميلك الشخصي أو فريقك، فعّل <strong>SMTP GitHub Secrets</strong> مباشرة — هيوصلك التقرير مرتين يوميًا مجانًا.`;
      return;
    }
    try {
      const r = await fetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email, source: "soc-morning-brief" }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      st.className = "sub-status ok";
      st.textContent = "تم تسجيل بريدك بنجاح! هيوصلك التقرير اليومي في الموعد القادم.";
      $("subEmail").value = "";
    } catch {
      st.className = "sub-status err";
      st.textContent = "تعذّر تسجيل الإيميل حاليًا — حاول مرة تانية بعد قليل.";
    }
  };

  async function init() {
    try {
      const res = await fetch(`data/brief.json?t=${Math.floor(Date.now() / 60000)}`);
      if (!res.ok) throw new Error("fetch failed");
      data = await res.json();
    } catch {
      data = { items: [], sources: [], top_ids: [], stats: {} };
    }
    renderTop10();
    renderAll();
    // If last 24h is empty (e.g. first run), show 7 days automatically
    if (state.win === "24" && filteredItems().length === 0 && (data.items || []).length > 0) {
      state.win = "168";
      renderAll();
    }
  }
  init();
})();
