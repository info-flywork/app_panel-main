/**
 * ARCON Club + ARCONNECT paneli (apps-arcon.html).
 * Backend: ARCON sunucusu api/panel/v1/{club|arconnect}; panel /api/apps/:id/arcon/* üzerinden geçer.
 * Ekranlar: Özet, Kullanıcılar (+ profil), Bildirimler, ARCONNECT, To-Do, Destek, MAG, Modüller, Uygulama ayarları.
 */
(function () {
  // /apps/:id/:slug — başka bir panelin içinden önekli yolla da açılabilir (ör. /uygulama-paneli/apps/58/arconclub)
  const route = window.location.pathname.match(/\/apps\/(\d+)\/([^/?#]+)/) || [];
  const appId = Number(route[1]);
  const slug = String(route[2] || "").toLowerCase();
  if (!Number.isInteger(appId) || appId < 1) {
    document.body.innerHTML =
      '<main class="page-content"><div class="alert alert-error">Geçersiz uygulama.</div></main>';
    return;
  }

  const BRAND = {
    arconclub: { name: "ARCON Club", short: "AC" },
    arconnect: { name: "ARCONNECT", short: "AN" },
  };
  const brand = BRAND[slug] || { name: "ARCON", short: "AR" };
  document.body.classList.add(`theme-${BRAND[slug] ? slug : "arconclub"}`);

  const C = window.ArconCharts;
  const $ = (id) => document.getElementById(id);
  const API = `/api/apps/${appId}/arcon`;
  const pageSize = 20;
  const ACCENT = getComputedStyle(document.body).getPropertyValue("--accent").trim() || "#4f46e5";
  const COLORS = { a: ACCENT, b: "#0ea5e9", c: "#f59e0b", d: "#94a3b8", e: "#ef4444", f: "#10b981" };

  const state = {
    view: "overview",
    canManage: false,
    app: null,
    loaded: new Set(),
    usersPage: 1,
    hdPage: 1,
    roles: [],
    modules: new Map(),
    pushUsers: new Map(),
    openUserId: null,
    ticketId: null,
  };

  const GROUP_LABELS = { main: "Ana menü", account: "Hesap", ai_modules: "AI modülleri" };
  const PLATFORM_LABELS = { ios: "iOS", android: "Android", ios_voip: "iOS (arama)", ios_apns: "iOS (APNs)" };
  const TICKET_STATUS = { open: ["Açık", "warn"], in_progress: ["Devam ediyor", "accent"], closed: ["Kapalı", ""] };
  const PRIORITY = { high: ["Yüksek", "danger"], medium: ["Orta", "warn"], low: ["Düşük", ""] };
  const TODO_STATUS = { todo: ["Yapılacak", "warn"], review: ["İncelemede", "accent"], done: ["Bitti", "ok"] };
  const CHANNEL_TYPES = { group: "Grup", dm: "Birebir", department: "Departman", project: "Proje" };

  // ---------- Yardımcılar ----------

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  const num = (v) => (v == null || Number.isNaN(Number(v)) ? "—" : new Intl.NumberFormat("tr-TR").format(Number(v)));
  function dt(value, withTime = true) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat("tr-TR", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(d);
  }
  function ago(value) {
    if (!value) return "—";
    const d = new Date(value);
    const s = Math.round((Date.now() - d.getTime()) / 1000);
    if (Number.isNaN(s)) return "—";
    if (s < 60) return "az önce";
    if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
    if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} gün önce`;
    return dt(value, false);
  }
  function duration(sec) {
    if (sec == null) return "—";
    const s = Math.max(0, Math.round(sec));
    if (s < 60) return `${s} sn`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} dk ${s % 60 ? `${s % 60} sn` : ""}`.trim();
    return `${Math.floor(m / 60)} sa ${m % 60} dk`;
  }
  function minutes(m) {
    if (!m) return "—";
    return m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`;
  }
  const pill = (text, tone = "") => `<span class="ap-pill${tone ? ` ap-pill--${tone}` : ""}">${esc(text)}</span>`;
  const initials = (name) =>
    String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || "")
      .join("")
      .toLocaleUpperCase("tr-TR") || "?";
  const setText = (id, v) => {
    const el = $(id);
    if (el) el.textContent = v;
  };
  const apiMessage = (data, fallback) =>
    data?.bodyJson?.message || data?.message || data?.bodyJson?.error || data?.error || fallback;

  function toast(message) {
    const t = $("toast");
    t.textContent = message;
    t.classList.remove("hidden");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.add("hidden"), 2800);
  }

  function setHealth(ok, text) {
    const badge = $("healthBadge");
    badge.className = `badge ${ok ? "ok" : "fail"}`;
    badge.innerHTML = `<span class="badge-dot"></span>${esc(text)}`;
  }

  async function getJson(url, options) {
    const response = await fetch(url, options);
    if (response.status === 401) {
      window.location.href = "/login.html";
      throw new Error("Oturum süresi doldu.");
    }
    return response.json();
  }

  /** ARCON panel API çağrısı; hata olursa {error} döner, veri olursa bodyJson. */
  async function arcon(path, { method = "GET", body } = {}) {
    try {
      const data = await getJson(`${API}/${path}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!data.ok) return { error: apiMessage(data, "İstek başarısız.") };
      return data.bodyJson || {};
    } catch (e) {
      return { error: e.message || "Bağlantı hatası." };
    }
  }

  function kpi({ label, value, sub, main, spark }) {
    return `<div class="ap-kpi${main ? " ap-kpi--main" : ""}">
      <div class="ap-kpi-label">${esc(label)}</div>
      <div class="ap-kpi-value">${value}</div>
      ${sub ? `<div class="ap-kpi-sub">${sub}</div>` : ""}
      ${spark || ""}
    </div>`;
  }

  function sparkline(values, color) {
    const v = values.map((x) => Number(x) || 0);
    if (v.length < 2 || !v.some(Boolean)) return "";
    const max = Math.max(...v, 1);
    const pts = v.map((x, i) => `${(i / (v.length - 1)) * 70},${22 - (x / max) * 20}`).join(" ");
    return `<svg class="ap-kpi-spark" width="70" height="24"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  }

  function delta(cur, prev) {
    if (!prev && !cur) return "";
    if (!prev) return '<span class="ap-delta up">yeni</span>';
    const p = Math.round(((cur - prev) / prev) * 100);
    if (p === 0) return '<span class="ap-delta">±0%</span>';
    return `<span class="ap-delta ${p > 0 ? "up" : "down"}">${p > 0 ? "▲" : "▼"} ${Math.abs(p)}%</span>`;
  }

  const sum = (rows, key, from = 0, to = rows.length) => rows.slice(from, to).reduce((a, r) => a + (Number(r[key]) || 0), 0);

  function errorBox(id, message) {
    const el = $(id);
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || "";
  }

  function unavailable(containerId, body) {
    if (body && body.available === false) {
      $(containerId).innerHTML = `<div class="alert alert-info">${esc(body.message || "Bu modülün verisi yok.")}</div>`;
      return true;
    }
    return false;
  }

  function applyRoleUi() {
    $("viewerBanner").hidden = state.canManage;
    document.querySelectorAll("[data-manager-only]").forEach((element) => {
      element.hidden = !state.canManage;
      element.style.display = state.canManage ? "" : "none";
    });
  }

  // ---------- Gezinme ----------

  const LOADERS = {
    overview: loadOverview,
    users: loadUsers,
    push: loadPush,
    talk: loadTalk,
    todo: loadTodo,
    helpdesk: loadHelpdesk,
    mag: loadMag,
    modules: loadModules,
    settings: loadSettings,
  };

  function switchView(view, { force = false } = {}) {
    if (!LOADERS[view]) view = "overview";
    state.view = view;
    document.querySelectorAll(".nav-link[data-view]").forEach((btn) => btn.classList.toggle("active", btn.dataset.view === view));
    document.querySelectorAll(".view-panel").forEach((panel) => panel.classList.toggle("active", panel.id === `view-${view}`));
    if (window.location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
    C.hideTip();
    if (force || !state.loaded.has(view)) {
      state.loaded.add(view);
      LOADERS[view]();
    }
  }

  // ---------- Uygulama bilgisi ----------

  async function loadAppMeta() {
    const data = await getJson(`/api/apps/${appId}`);
    if (!data.app) throw new Error(data.message || "Uygulama bilgisi alınamadı.");
    const app = data.app;
    state.app = app;
    const name = app.appName || brand.name;
    document.title = `${name} — Panel`;
    ["appTitle", "sidebarAppName", "breadcrumbName", "phoneApp"].forEach((id) => setText(id, name));
    setText("sidebarLogo", brand.short);
    setText("headerAppIconFallback", brand.short);
    const icon = app.iconUrl || `/assets/app-icons/${slug}.png`;
    $("headerAppIcon").src = icon;
    $("headerAppIcon").hidden = false;
    $("headerAppIconFallback").hidden = true;
    $("headerAppIcon").onerror = () => {
      $("headerAppIcon").hidden = true;
      $("headerAppIconFallback").hidden = false;
    };
    $("phoneIcon").src = icon;
    setText(
      "apiInfo",
      !app.apiBaseUrl
        ? "API URL tanımlı değil — Bağlantı ayarlarından ekleyin"
        : app.hasPanelApiKey
          ? app.apiBaseUrl
          : `${app.apiBaseUrl} · API anahtarı eksik`
    );
  }

  async function loadHealth() {
    try {
      const data = await getJson(`/api/apps/${appId}/proxy/health`);
      setHealth(Boolean(data.ok), data.ok ? "API bağlı" : "API erişilemiyor");
    } catch {
      setHealth(false, "API erişilemiyor");
    }
  }

  // ---------- Özet ----------

  async function loadOverview() {
    $("kpiGrid").innerHTML = Array.from({ length: 6 }, () => '<div class="ap-kpi loading"><div class="ap-kpi-label">&nbsp;</div><div class="ap-kpi-value">0</div></div>').join("");
    const body = await arcon("analyse");
    if (body.error) {
      errorBox("analyseError", body.error);
      $("kpiGrid").innerHTML = "";
      return;
    }
    errorBox("analyseError", "");
    const s = body.summary || {};
    const daily = body.daily || [];
    const hasActivity = Boolean(body.activityTrackingSince);
    const dau = daily.map((d) => d.activeUsers);

    $("kpiGrid").innerHTML = [
      kpi({
        main: true,
        label: "Uygulamayı kullanan",
        value: num(s.totalUsers),
        sub: `ARCON'daki ${num(s.orgUsers)} kişinin %${num(s.adoption)}'i`,
      }),
      kpi({
        label: "Bugün aktif",
        value: num(s.activeUsersToday),
        sub: `7 gün: ${num(s.activeUsers7d)} · 30 gün: ${num(s.activeUsers30d)}`,
        spark: sparkline(dau.slice(-14), ACCENT),
      }),
      kpi({
        label: "Yapışkanlık (DAU/MAU)",
        value: `%${num(s.stickiness)}`,
        sub: "Aylık kullanıcıların her gün gelme oranı",
      }),
      kpi({
        label: "Giriş (30 gün)",
        value: num(s.logins30d),
        sub: `Bugün ${num(s.loginsToday)} · ${delta(sum(daily, "logins", 15), sum(daily, "logins", 0, 15))} son 15 gün`,
        spark: sparkline(daily.map((d) => d.logins).slice(-14), COLORS.b),
      }),
      kpi({ label: "Yeni kullanıcı (30 gün)", value: num(s.newUsers30d), sub: `Bugün ${num(s.newUsersToday)}` }),
      kpi({ label: "Açık oturum", value: num(s.activeUsers), sub: "Oturumu kapanmamış kişi" }),
      kpi({ label: "Bildirim alabilen", value: num(s.pushUsers), sub: `${num(s.pushDevices)} cihaz` }),
      kpi({
        label: "Başarısız giriş (7 gün)",
        value: num(s.failedLogins7d),
        sub: s.phoneUsers ? `${num(s.phoneUsers)} kişi telefonla giriş yapıyor` : "Tüm ARCON girişleri",
      }),
    ].join("");

    const mv = body.minVersion;
    const minText =
      mv && (Number(mv.minBuild) > 0 || (mv.minVersion && mv.minVersion !== "0.0.0"))
        ? ` · Zorunlu güncelleme: ≥ ${mv.minVersion} (build ${mv.minBuild})`
        : "";
    setText(
      "analyseHint",
      `${hasActivity ? `Günlük aktiflik ${dt(body.activityTrackingSince, false)} tarihinden beri ölçülüyor` : "Günlük aktiflik bu sürümle ölçülmeye başlar; o zamana kadar giriş verisi gösterilir"}${minText}`
    );

    const dailySeries = [
      { key: "activeUsers", label: "Aktif kullanıcı", color: COLORS.a },
      { key: "logins", label: "Giriş", color: COLORS.b },
      { key: "newUsers", label: "Yeni kullanıcı", color: COLORS.c },
    ];
    if (sum(daily, "failedLogins")) dailySeries.push({ key: "failedLogins", label: "Başarısız giriş", color: COLORS.e, dashed: true });
    C.legend($("dailyLegend"), dailySeries);
    C.line($("dailyChart"), daily, dailySeries);

    const weekly = body.weekly || [];
    const weeklySeries = [
      { key: "activeUsers", label: "Aktif", color: COLORS.a },
      { key: "newUsers", label: "Yeni", color: COLORS.c },
    ];
    C.legend($("weeklyLegend"), weeklySeries);
    C.bars($("weeklyChart"), weekly, weeklySeries, { height: 180, label: (r) => C.shortDate(r.week) });

    setText(
      "heatHint",
      body.heatmapSource === "activity" ? "Uygulamayı açanlar · son 4 hafta" : "Girişler · son 90 gün (aktiflik verisi biriktikçe değişir)"
    );
    C.heatmap($("heatmap"), body.heatmap, { unit: body.heatmapSource === "activity" ? "kişi-saat" : "giriş" });

    const dist = (title, sub, items) => `<section class="card card-padded"><div class="card-header"><div><h2>${esc(title)}</h2><p>${esc(
      sub
    )}</p></div></div>${C.hbars(items)}</section>`;
    $("distGrid").innerHTML = [
      dist("Platform", "Kişi sayısı", (body.platforms || []).map((p) => ({ label: PLATFORM_LABELS[p.platform] || p.platform, value: p.count }))),
      dist("Uygulama sürümü", "Cihazlarda kurulu", (body.versions || []).map((v) => ({ label: v.version || "Bilinmiyor", value: v.count }))),
      dist("Rol", "Kullanıcıların ARCON rolü", (body.roles || []).map((r) => ({ label: r.role || "—", value: r.count }))),
    ].join("");
    $("distGrid").classList.add("ap-section");

    const mods = body.topModules || [];
    const maxV = Math.max(1, ...mods.map((m) => m.visits));
    $("topModulesBody").innerHTML = mods.length
      ? mods
          .map(
            (m) => `<tr>
              <td><div class="user-cell-title">${esc(m.name)}</div></td>
              <td><strong>${num(m.visits)}</strong></td>
              <td>${num(m.users)}</td>
              <td>${minutes(m.minutes)}</td>
              <td style="width:30%"><span class="ac-hbar-track" style="display:block"><span style="width:${Math.round(
                (m.visits / maxV) * 100
              )}%"></span></span></td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="5" class="user-cell-sub">Son 30 günde modül kullanımı yok</td></tr>';
  }

  // ---------- Kullanıcılar ----------

  async function ensureRoles() {
    if (state.roles.length) return state.roles;
    const body = await arcon("roles");
    state.roles = Array.isArray(body.data) ? body.data : [];
    const opts = state.roles
      .filter((r) => r.users > 0)
      .map((r) => `<option value="${r.id}">${esc(r.name)} (${num(r.appUsers)})</option>`)
      .join("");
    $("userRoleFilter").innerHTML = `<option value="">Tüm roller</option>${opts}`;
    $("pushRole").innerHTML = state.roles
      .filter((r) => r.appUsers > 0)
      .map((r) => `<option value="${r.id}">${esc(r.name)} · ${num(r.appUsers)} kişi</option>`)
      .join("");
    return state.roles;
  }

  async function loadUsers() {
    ensureRoles();
    errorBox("usersError", "");
    const params = new URLSearchParams({ page: String(state.usersPage), limit: String(pageSize) });
    const map = { search: "userSearch", status: "userStatusFilter", role: "userRoleFilter", platform: "userPlatformFilter", sort: "userSort" };
    for (const [k, id] of Object.entries(map)) {
      const v = $(id).value.trim();
      if (v) params.set(k, v);
    }
    const body = await arcon(`users?${params}`);
    if (body.error) {
      errorBox("usersError", body.error);
      $("usersBody").innerHTML = "";
      return;
    }
    const rows = body.data || [];
    const pg = body.pagination || { page: 1, totalPages: 1, total: rows.length };
    setText("usersMeta", `${num(pg.total)} kişi · sayfa ${pg.page}/${Math.max(pg.totalPages, 1)}`);
    $("usersBody").innerHTML = rows.length
      ? rows
          .map((row) => {
            const x = row.extras || {};
            const device = x.platform ? `${PLATFORM_LABELS[x.platform] || x.platform}${x.appVersion ? ` · v${x.appVersion}` : ""}` : "—";
            const days = x.activeDays30d;
            return `<tr class="ap-click" data-user-id="${esc(row.id)}">
              <td><div class="ap-user"><span class="ap-avatar">${esc(initials(row.displayName))}</span><div style="min-width:0">
                <div class="user-cell-title">${esc(row.displayName || `#${row.id}`)}</div>
                <div class="user-cell-sub">${esc(row.email || `#${row.id}`)}</div></div></div></td>
              <td>${esc(x.role || "—")}</td>
              <td>${row.status === "active" ? pill(`${x.activeSessions} oturum`, "ok") : pill("Kapalı")}</td>
              <td>${esc(device)}</td>
              <td>${days == null ? '<span class="ap-muted">—</span>' : `<strong>${num(days)}</strong> <span class="ap-muted">gün</span>`}</td>
              <td title="${esc(dt(x.lastSeenAt))}">${ago(x.lastSeenAt)}</td>
              <td>${dt(row.createdAt, false)}</td>
            </tr>`;
          })
          .join("")
      : '<tr><td colspan="7" class="user-cell-sub">Kullanıcı bulunamadı</td></tr>';
    $("usersBody").querySelectorAll("[data-user-id]").forEach((tr) => tr.addEventListener("click", () => openUser(tr.dataset.userId)));
    $("usersPrevBtn").disabled = pg.page <= 1;
    $("usersNextBtn").disabled = pg.page >= pg.totalPages;
  }

  async function openUser(userId) {
    state.openUserId = userId;
    setText("userDialogTitle", "Yükleniyor...");
    setText("userDialogSub", `#${userId}`);
    setText("userAvatar", "…");
    $("userDialogContent").innerHTML = '<p class="user-cell-sub">Yükleniyor...</p>';
    if (!$("userDialog").open) $("userDialog").showModal();

    const body = await arcon(`users/${encodeURIComponent(userId)}`);
    if (body.error) {
      $("userDialogContent").innerHTML = `<div class="alert alert-error">${esc(body.error)}</div>`;
      return;
    }
    const u = body.data || {};
    const x = u.extras || {};
    state.openUserName = u.displayName;
    setText("userDialogTitle", u.displayName || `#${u.id}`);
    setText("userDialogSub", `${u.email || "E-posta yok"} · #${u.id}`);
    setText("userAvatar", initials(u.displayName));
    $("userRevokeAllBtn").disabled = !x.activeSessions;

    const c = x.counts || {};
    const sessions = x.sessions || [];
    const devices = x.devices || [];
    const days = x.activeDays || [];
    const activeDayCount = days.filter((d) => d.hours > 0).length;
    const maxH = Math.max(1, ...days.map((d) => d.hours));
    const sessionLabel = { active: ["Açık", "ok"], revoked: ["Kapatıldı", ""], expired: ["Süresi doldu", ""] };

    $("userDialogContent").innerHTML = `
      <div class="ap-facts">
        <div><span>Rol</span>${esc(x.role || "—")}</div>
        <div><span>Telefon</span>${x.phone ? `${esc(x.phone.masked)}${x.phone.verifiedAt ? " ✓" : ""}` : "—"}</div>
        <div><span>Uygulamaya ilk giriş</span>${dt(u.createdAt)}</div>
        <div><span>Son giriş</span>${dt(u.lastLoginAt)}</div>
        <div><span>ARCON hesabı</span>${dt(x.accountCreatedAt, false)}</div>
        <div><span>Dil</span>${esc(x.lang === "en" ? "English" : x.lang === "tr" ? "Türkçe" : x.lang || "—")}</div>
      </div>
      <div class="ap-mini-kpis">
        <div><b>${num(activeDayCount)}</b><span>aktif gün (30 g)</span></div>
        <div><b>${num(c.talkMessages30d)}</b><span>Talk mesajı (30 g)</span></div>
        <div><b>${num(c.talkCalls30d)}</b><span>arama (30 g)</span></div>
        <div><b>${num(c.todoOpen)}</b><span>açık görev · ${num(c.todoDone)} biten</span></div>
        <div><b>${num(c.ticketsTotal)}</b><span>destek talebi · ${num(c.ticketsOpen)} açık</span></div>
        <div><b>${num(c.failedLogins30d)}</b><span>başarısız giriş (30 g)</span></div>
      </div>
      ${
        days.length
          ? `<div class="ap-box"><h3>Son 30 gün kullanım</h3><div class="ap-days">${days
              .map(
                (d) =>
                  `<span title="${esc(dt(d.date, false))}: ${d.hours ? `${d.hours} saat diliminde açık` : "kullanmadı"}" style="${
                    d.hours ? `background:color-mix(in srgb, var(--accent) ${Math.round(30 + 70 * (d.hours / maxH))}%, #fff)` : ""
                  }"></span>`
              )
              .join("")}</div></div>`
          : ""
      }
      <div class="ap-box"><h3>En çok kullandığı modüller · 30 gün</h3>${C.hbars(
        (x.modules || []).map((m) => ({ label: m.name, value: m.visits, display: `${num(m.visits)} · ${minutes(m.minutes)}` }))
      )}</div>
      <div class="ap-box"><h3>Oturumlar</h3>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Cihaz</th><th>Durum</th><th>Giriş</th><th>Son kullanım</th><th></th></tr></thead>
          <tbody>${
            sessions.length
              ? sessions
                  .map((s) => {
                    const [label, tone] = sessionLabel[s.status] || [s.status, ""];
                    return `<tr>
                      <td>${esc(s.deviceName || "—")}</td>
                      <td>${pill(label, tone)}</td>
                      <td>${dt(s.createdAt)}</td>
                      <td>${ago(s.lastUsedAt)}</td>
                      <td>${
                        s.status === "active" && state.canManage
                          ? `<button type="button" class="btn btn-sm btn-ghost" data-revoke="${esc(s.id)}">Kapat</button>`
                          : ""
                      }</td>
                    </tr>`;
                  })
                  .join("")
              : '<tr><td colspan="5" class="user-cell-sub">Oturum yok</td></tr>'
          }</tbody>
        </table></div>
      </div>
      <div class="ap-box"><h3>Bildirim cihazları</h3>${
        devices.length
          ? devices
              .map(
                (d) =>
                  `<div class="ap-facts" style="margin:6px 0"><div><span>Platform</span>${esc(
                    PLATFORM_LABELS[d.platform] || d.platform
                  )}${d.appVersion ? ` · v${esc(d.appVersion)}` : ""}</div><div><span>Son güncelleme</span>${dt(d.updatedAt)}</div></div>`
              )
              .join("")
          : '<p class="user-cell-sub">Kayıtlı cihaz yok — bildirim alamaz.</p>'
      }</div>`;

    $("userDialogContent")
      .querySelectorAll("[data-revoke]")
      .forEach((btn) => btn.addEventListener("click", () => revokeSessions(btn.dataset.revoke)));
  }

  async function revokeSessions(sessionId) {
    if (!state.canManage || !state.openUserId) return;
    const all = !sessionId;
    if (!window.confirm(all ? "Bu kişinin bu uygulamadaki tüm oturumları kapatılsın mı? Tekrar giriş yapması gerekecek." : "Bu oturum kapatılsın mı?"))
      return;
    const body = await arcon(`users/${encodeURIComponent(state.openUserId)}/revoke`, {
      method: "POST",
      body: all ? {} : { sessionId: Number(sessionId) },
    });
    if (body.error) return toast(body.error);
    toast(`${num(body.revoked)} oturum kapatıldı.`);
    await openUser(state.openUserId);
    state.loaded.delete("users");
  }

  // ---------- Bildirimler ----------

  async function loadPush() {
    ensureRoles();
    const body = await arcon("push");
    if (body.error) {
      $("pushStatus").className = "alert alert-error";
      $("pushStatus").hidden = false;
      $("pushStatus").textContent = body.error;
      return;
    }
    const st = $("pushStatus");
    if (!body.enabled) {
      st.className = "alert alert-error";
      st.hidden = false;
      st.textContent =
        slug === "arconclub"
          ? "Bu uygulamada push kapalı: sunucuda FCM yapılandırılmamış. Önizleme ve hedef sayımı çalışır, gönderim yapılamaz."
          : "Sunucuda push yapılandırılmamış (FCM / APNs). Önizleme ve hedef sayımı çalışır, gönderim yapılamaz.";
    } else {
      st.hidden = true;
    }
    setText("pushReach", `${num(body.reachableUsers)} kişiye, ${num(body.reachableDevices)} cihaza ulaşılabilir`);
    const rows = body.data || [];
    $("pushLogBody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `<tr>
              <td>${dt(r.createdAt)}</td>
              <td><div class="user-cell-title">${esc(r.title)}</div><div class="user-cell-sub">${esc(r.body)}</div></td>
              <td>${esc(r.targetLabel || r.target)}</td>
              <td><strong>${num(r.recipients)}</strong> kişi</td>
              <td>${num(r.sent)}${r.failed ? ` · ${pill(`${r.failed} hata`, "danger")}` : ""}</td>
              <td>${esc(r.sentBy || "—")}</td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="6" class="user-cell-sub">Henüz panelden bildirim gönderilmedi</td></tr>';
    previewPush();
    refreshPushCount();
  }

  function pushPayload() {
    const target = $("pushTarget").value;
    const p = { target, title: $("pushTitle").value.trim(), body: $("pushBody").value.trim() };
    if (target === "role") p.roleId = Number($("pushRole").value);
    if (target === "users") p.userIds = [...state.pushUsers.keys()].map(Number);
    return p;
  }

  function previewPush() {
    setText("phoneTitle", $("pushTitle").value.trim() || "Başlık");
    setText("phoneBody", $("pushBody").value.trim() || "Bildirim metni burada görünür.");
    setText("pushTitleCount", `${$("pushTitle").value.length}/80`);
    setText("pushBodyCount", `${$("pushBody").value.length}/300`);
    const now = new Date();
    setText("phoneTime", `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
  }

  let pushCountSeq = 0;
  async function refreshPushCount() {
    const p = pushPayload();
    $("pushRoleWrap").hidden = p.target !== "role";
    $("pushUsersWrap").hidden = p.target !== "users";
    if (p.target === "users" && !p.userIds.length) {
      setText("pushPreviewCount", "Kişi seçin");
      return;
    }
    if (p.target === "role" && !p.roleId) {
      setText("pushPreviewCount", "Rol seçin");
      return;
    }
    const seq = ++pushCountSeq;
    setText("pushPreviewCount", "Hesaplanıyor...");
    const body = await arcon("push", { method: "POST", body: { ...p, dryRun: true } });
    if (seq !== pushCountSeq) return;
    if (body.error) return setText("pushPreviewCount", body.error);
    state.pushPreview = body;
    setText(
      "pushPreviewCount",
      `${body.targetLabel}: ${num(body.users)} kişi · ${num(body.recipients)} kişiye ${num(body.devices)} cihazda ulaşır`
    );
  }

  function renderPushChips() {
    $("pushChips").innerHTML = [...state.pushUsers.entries()]
      .map(([id, name]) => `<button type="button" class="ap-pill ap-pill--accent" data-chip="${esc(id)}">${esc(name)} ✕</button>`)
      .join("");
    $("pushChips")
      .querySelectorAll("[data-chip]")
      .forEach((b) =>
        b.addEventListener("click", () => {
          state.pushUsers.delete(b.dataset.chip);
          renderPushChips();
          refreshPushCount();
        })
      );
  }

  let searchTimer;
  function searchPushUsers() {
    clearTimeout(searchTimer);
    const q = $("pushUserSearch").value.trim();
    if (q.length < 2) {
      $("pushUserResults").hidden = true;
      return;
    }
    searchTimer = setTimeout(async () => {
      const body = await arcon(`users?limit=8&search=${encodeURIComponent(q)}`);
      const rows = body.data || [];
      $("pushUserResults").hidden = false;
      $("pushUserResults").innerHTML = rows.length
        ? rows
            .map(
              (r) =>
                `<button type="button" data-id="${esc(r.id)}" data-name="${esc(r.displayName)}">${esc(r.displayName)} <span class="ap-muted">${esc(
                  r.email || ""
                )}</span></button>`
            )
            .join("")
        : '<div class="user-cell-sub" style="padding:8px 12px">Sonuç yok</div>';
      $("pushUserResults")
        .querySelectorAll("[data-id]")
        .forEach((b) =>
          b.addEventListener("click", () => {
            state.pushUsers.set(b.dataset.id, b.dataset.name);
            $("pushUserSearch").value = "";
            $("pushUserResults").hidden = true;
            renderPushChips();
            refreshPushCount();
          })
        );
    }, 250);
  }

  async function sendPush(event) {
    event.preventDefault();
    if (!state.canManage) return;
    const p = pushPayload();
    errorBox("pushError", "");
    if (!p.title || !p.body) return errorBox("pushError", "Başlık ve metin zorunlu.");
    const pv = state.pushPreview;
    const who = pv ? `${pv.targetLabel} — ${num(pv.recipients)} kişi, ${num(pv.devices)} cihaz` : "seçilen hedef";
    if (!window.confirm(`Bildirim gönderilsin mi?\n\n${who}\n\n“${p.title}”\n${p.body}\n\nGönderilen bildirim geri alınamaz.`)) return;
    $("pushSendBtn").disabled = true;
    $("pushSendBtn").textContent = "Gönderiliyor...";
    const body = await arcon("push", { method: "POST", body: p });
    $("pushSendBtn").disabled = false;
    $("pushSendBtn").textContent = "Gönder";
    if (body.error) return errorBox("pushError", body.error);
    toast(`Gönderildi: ${num(body.recipients)} kişi · ${num(body.sent)} cihaz${body.failed ? ` · ${body.failed} hata` : ""}`);
    $("pushTitle").value = "";
    $("pushBody").value = "";
    previewPush();
    loadPush();
  }

  function pushToOpenUser() {
    if (!state.openUserId) return;
    state.pushUsers = new Map([[String(state.openUserId), state.openUserName || `#${state.openUserId}`]]);
    $("userDialog").close();
    $("pushTarget").value = "users";
    renderPushChips();
    switchView("push");
    refreshPushCount();
    $("pushTitle").focus();
  }

  // ---------- ARCONNECT / Talk ----------

  async function loadTalk() {
    const body = await arcon("talk");
    if (body.error) {
      $("talkKpis").innerHTML = `<div class="alert alert-error">${esc(body.error)}</div>`;
      return;
    }
    if (unavailable("talkKpis", body)) return;
    const s = body.summary || {};
    const daily = body.daily || [];
    $("talkKpis").innerHTML = [
      kpi({ main: true, label: "Şu an çevrimiçi", value: num(s.onlineNow), sub: `Son 24 saatte ${num(s.online24h)} kişi` }),
      kpi({
        label: "Mesaj (30 gün)",
        value: num(s.messages30d),
        sub: `Bugün ${num(s.messagesToday)} · 7 gün ${num(s.messages7d)}`,
        spark: sparkline(daily.map((d) => d.messages).slice(-14), ACCENT),
      }),
      kpi({ label: "Yazan kişi (30 gün)", value: num(s.senders30d), sub: `${num(s.members)} kişi en az bir sohbette` }),
      kpi({ label: "Sohbet", value: num(s.channels), sub: `${num(s.groups)} grup · ${num(s.directChats)} birebir` }),
      kpi({
        label: "Arama (30 gün)",
        value: num(s.calls30d),
        sub: `${num(s.videoCalls30d)} görüntülü · toplam ${minutes(s.callMinutes30d)}${s.liveCalls ? ` · ${s.liveCalls} canlı` : ""}`,
      }),
      kpi({ label: "Ort. arama süresi", value: duration(s.avgCallSeconds), sub: `${num(s.attachments30d)} dosya paylaşıldı (30 g)` }),
    ].join("");

    const series = [
      { key: "messages", label: "Mesaj", color: COLORS.a },
      { key: "senders", label: "Yazan kişi", color: COLORS.b },
      { key: "calls", label: "Arama", color: COLORS.c },
    ];
    C.legend($("talkLegend"), series);
    C.line($("talkChart"), daily, series);
    C.heatmap($("talkHeatmap"), body.heatmap, { unit: "mesaj" });
    $("talkSenders").innerHTML = C.hbars((body.topSenders || []).map((r) => ({ label: r.name, value: r.messages30d })));

    const ch = body.topChannels || [];
    $("talkChannelsBody").innerHTML = ch.length
      ? ch
          .map(
            (r) => `<tr>
              <td><div class="user-cell-title">${esc(r.name)}</div><div class="user-cell-sub">${esc(CHANNEL_TYPES[r.type] || r.type)}</div></td>
              <td>${num(r.members)}</td>
              <td><strong>${num(r.messages30d)}</strong></td>
              <td>${ago(r.lastMessageAt)}</td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="4" class="user-cell-sub">Son 30 günde mesaj yok</td></tr>';

    const calls = body.recentCalls || [];
    const callStatus = { ringing: ["Çalıyor", "warn"], live: ["Canlı", "ok"], ended: ["Bitti", ""] };
    $("talkCallsBody").innerHTML = calls.length
      ? calls
          .map((r) => {
            const [label, tone] = callStatus[r.status] || [r.status, ""];
            return `<tr>
              <td>${dt(r.startedAt)}</td>
              <td>${r.video ? pill("Görüntülü", "accent") : pill("Sesli")} ${r.status !== "ended" ? pill(label, tone) : ""}</td>
              <td>${esc(r.channel)}</td>
              <td>${esc(r.startedBy || "—")}</td>
              <td>${num(r.participants)} / ${num(r.invited)}</td>
              <td>${r.durationSeconds == null ? "—" : duration(r.durationSeconds)}</td>
            </tr>`;
          })
          .join("")
      : '<tr><td colspan="6" class="user-cell-sub">Arama yok</td></tr>';
  }

  // ---------- To-Do ----------

  async function loadTodo() {
    const body = await arcon("todo");
    if (body.error) {
      $("todoKpis").innerHTML = `<div class="alert alert-error">${esc(body.error)}</div>`;
      return;
    }
    if (unavailable("todoKpis", body)) return;
    const s = body.summary || {};
    const rate = s.total ? Math.round((s.done / s.total) * 100) : 0;
    $("todoKpis").innerHTML = [
      kpi({ main: true, label: "Açık görev", value: num(s.open), sub: `Toplam ${num(s.total)} · %${rate} tamamlandı` }),
      kpi({ label: "Gecikmiş", value: num(s.overdue), sub: "Teslim tarihi geçmiş, bitmemiş" }),
      kpi({ label: "Bu hafta teslim", value: num(s.dueThisWeek), sub: "Önümüzdeki 7 gün" }),
      kpi({ label: "Açılan (30 gün)", value: num(s.created30d), sub: `Biten: ${num(s.completed30d)}` }),
      kpi({ label: "To-Do kullanan", value: num(s.users), sub: "Görev oluşturan kişi" }),
    ].join("");
    const series = [
      { key: "created", label: "Açılan", color: COLORS.a },
      { key: "completed", label: "Tamamlanan", color: COLORS.f },
    ];
    C.legend($("todoLegend"), series);
    C.bars($("todoChart"), body.daily || [], series, { height: 180 });
    $("todoAssignees").innerHTML = C.hbars(
      (body.assignees || []).map((a) => ({
        label: a.name,
        value: a.open,
        display: `${num(a.open)}${a.overdue ? ` (${num(a.overdue)} gecikmiş)` : ""}`,
        color: a.overdue ? COLORS.e : undefined,
      }))
    );
    const tasks = body.tasks || [];
    const today = new Date().toISOString().slice(0, 10);
    $("todoTasksBody").innerHTML = tasks.length
      ? tasks
          .map((t) => {
            const [label, tone] = TODO_STATUS[t.status] || [t.status, ""];
            const late = t.status !== "done" && t.dueDate && t.dueDate < today;
            const pr = PRIORITY[t.priority];
            return `<tr>
              <td><div class="user-cell-title">${esc(t.title)}</div><div class="user-cell-sub">${pr ? pr[0] + " öncelik" : ""}${
                t.tag ? ` · ${esc(t.tag)}` : ""
              }</div></td>
              <td>${pill(label, tone)}</td>
              <td>${esc(t.assignee || "—")}</td>
              <td>${t.dueDate ? (late ? pill(dt(t.dueDate, false), "danger") : dt(t.dueDate, false)) : "—"}</td>
              <td>${esc(t.createdBy || "—")}</td>
            </tr>`;
          })
          .join("")
      : '<tr><td colspan="5" class="user-cell-sub">Ekip görevi yok</td></tr>';
  }

  // ---------- Destek ----------

  async function loadHelpdesk() {
    const params = new URLSearchParams({ page: String(state.hdPage), limit: String(pageSize) });
    const st = $("hdStatus").value;
    const q = $("hdSearch").value.trim();
    if (st) params.set("status", st);
    if (q) params.set("search", q);
    const body = await arcon(`helpdesk?${params}`);
    if (body.error) {
      $("hdKpis").innerHTML = `<div class="alert alert-error">${esc(body.error)}</div>`;
      return;
    }
    if (unavailable("hdKpis", body)) return;
    const s = body.summary || {};
    const b = s.byStatus || {};
    $("hdKpis").innerHTML = [
      kpi({ main: true, label: "Açık talep", value: num((b.open || 0) + (b.in_progress || 0)), sub: `${num(b.open || 0)} yeni · ${num(b.in_progress || 0)} devam ediyor` }),
      kpi({ label: "Kapalı", value: num(b.closed || 0), sub: `Toplam ${num(s.total)}` }),
      kpi({ label: "Açılan (30 gün)", value: num(s.opened30d) }),
      kpi({
        label: "Ort. ilk yanıt",
        value: s.avgFirstResponseMinutes == null ? "—" : minutes(s.avgFirstResponseMinutes),
        sub: "Son 90 gün",
      }),
    ].join("");
    C.bars($("hdChart"), body.daily || [], [{ key: "opened", label: "Açılan talep", color: COLORS.a }], { height: 180 });
    $("hdCategories").innerHTML = C.hbars((body.categories || []).map((c) => ({ label: c.category, value: c.count })));

    const rows = body.data || [];
    const pg = body.pagination || { page: 1, totalPages: 1, total: rows.length };
    setText("hdMeta", `${num(pg.total)} talep · sayfa ${pg.page}/${Math.max(pg.totalPages, 1)}`);
    $("hdBody").innerHTML = rows.length
      ? rows
          .map((t) => {
            const [sl, stone] = TICKET_STATUS[t.status] || [t.status, ""];
            const [pl, ptone] = PRIORITY[t.priority] || [t.priority, ""];
            return `<tr class="ap-click" data-ticket="${esc(t.id)}">
              <td class="ap-muted">#${esc(t.id)}</td>
              <td><div class="user-cell-title">${esc(t.subject)}</div><div class="user-cell-sub">${esc(t.category || "")}</div></td>
              <td>${esc(t.owner || "—")}</td>
              <td>${pill(sl, stone)}</td>
              <td>${pill(pl, ptone)}</td>
              <td>${num(t.messages)}</td>
              <td title="${esc(dt(t.lastActivityAt))}">${ago(t.lastActivityAt)}</td>
            </tr>`;
          })
          .join("")
      : '<tr><td colspan="7" class="user-cell-sub">Talep yok</td></tr>';
    $("hdBody").querySelectorAll("[data-ticket]").forEach((tr) => tr.addEventListener("click", () => openTicket(tr.dataset.ticket)));
    $("hdPrevBtn").disabled = pg.page <= 1;
    $("hdNextBtn").disabled = pg.page >= pg.totalPages;
  }

  async function openTicket(id) {
    state.ticketId = id;
    setText("ticketTitle", `Talep #${id}`);
    setText("ticketSub", "");
    $("ticketContent").innerHTML = '<p class="user-cell-sub">Yükleniyor...</p>';
    if (!$("ticketDialog").open) $("ticketDialog").showModal();
    const body = await arcon(`helpdesk/${encodeURIComponent(id)}`);
    if (body.error) {
      $("ticketContent").innerHTML = `<div class="alert alert-error">${esc(body.error)}</div>`;
      return;
    }
    const t = body.data || {};
    setText("ticketTitle", `#${t.id} · ${t.subject}`);
    const [pl] = PRIORITY[t.priority] || [t.priority];
    setText("ticketSub", `${t.owner || "—"} · ${t.category || "Kategori yok"} · ${pl} öncelik · ${dt(t.createdAt)}`);
    $("ticketStatus").value = t.status;
    const msgs = t.messages || [];
    const norm = (v) => String(v || "").replace(/\s+/g, " ").trim();
    const showDesc = t.description && !msgs.some((m) => norm(m.message) === norm(t.description));
    $("ticketContent").innerHTML = `<div class="ap-thread">
      ${showDesc ? `<div class="ap-msg"><small>${esc(t.owner || "Talep sahibi")} · ${dt(t.createdAt)}</small>${esc(t.description)}</div>` : ""}
      ${msgs
        .map(
          (m) =>
            `<div class="ap-msg${m.isOwner ? "" : " ap-msg--staff"}"><small>${esc(m.author || "—")} · ${dt(m.createdAt)}</small>${esc(m.message)}</div>`
        )
        .join("")}
      ${!t.description && !msgs.length ? '<p class="user-cell-sub">Mesaj yok</p>' : ""}
    </div>
    <p class="field-hint">Yanıt webdeki Destek ekranından yazılır. Buradan durum değişikliği kişiye e-posta göndermez.</p>`;
  }

  async function saveTicketStatus() {
    if (!state.canManage || !state.ticketId) return;
    const body = await arcon(`helpdesk/${encodeURIComponent(state.ticketId)}`, { method: "PATCH", body: { status: $("ticketStatus").value } });
    if (body.error) return toast(body.error);
    toast("Durum güncellendi.");
    $("ticketDialog").close();
    loadHelpdesk();
  }

  // ---------- MAG ----------

  async function loadMag() {
    const body = await arcon("mag");
    if (body.error) {
      $("magKpis").innerHTML = `<div class="alert alert-error">${esc(body.error)}</div>`;
      return;
    }
    if (unavailable("magKpis", body)) return;
    const s = body.summary || {};
    const posts = body.data || [];
    const reads = posts.reduce((a, p) => a + p.reads, 0);
    const likes = posts.reduce((a, p) => a + p.likes, 0);
    $("magKpis").innerHTML = [
      kpi({ main: true, label: "Yayındaki haber", value: num(s.published), sub: `${num(s.scheduled)} planlı · toplam ${num(s.posts)}` }),
      kpi({ label: "Görüntülenme", value: num(s.views), sub: "Tüm zamanlar" }),
      kpi({ label: "Okuyan (30 gün)", value: num(s.readers30d), sub: `ARCON'daki ${num(s.orgUsers)} kişiden` }),
      kpi({ label: "Okunma", value: num(reads), sub: `Son ${posts.length} haberde` }),
      kpi({ label: "Beğeni", value: num(likes), sub: `Son ${posts.length} haberde` }),
    ].join("");
    C.bars($("magChart"), body.daily || [], [{ key: "reads", label: "Okunma", color: COLORS.a }], { height: 180 });
    $("magCategories").innerHTML = C.hbars(
      (body.byCategory || []).map((c) => ({ label: c.category || "Diğer", value: c.count, display: `${num(c.count)} haber · ${num(c.reads)} okuma` }))
    );
    $("magBody").innerHTML = posts.length
      ? posts
          .map(
            (p) => `<tr>
              <td><div class="mag-title">${p.coverUrl ? `<img src="${esc(p.coverUrl)}" alt="" loading="lazy" />` : '<img alt="" />'}<div>
                <div class="user-cell-title">${esc(p.title)}</div>
                <div class="user-cell-sub">${esc(p.author || "")}${p.featured ? " · ⭐ Öne çıkan" : ""}${p.mandatory ? " · Zorunlu" : ""}</div></div></div></td>
              <td>${esc(p.category || "—")}</td>
              <td>${p.status === "published" ? dt(p.publishedAt, false) : pill("Taslak / planlı", "warn")}</td>
              <td>${num(p.views)}</td>
              <td><strong>${num(p.reads)}</strong></td>
              <td>${p.readRate == null ? "—" : `%${num(p.readRate)}`}</td>
              <td>${num(p.likes)}</td>
              <td>${num(p.saves)}</td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="8" class="user-cell-sub">Haber yok</td></tr>';
  }

  // ---------- Modüller ----------

  async function loadModules() {
    errorBox("modulesError", "");
    const body = await arcon("modules");
    if (body.error) {
      errorBox("modulesError", body.error);
      $("modulesBody").innerHTML = "";
      return;
    }
    const rows = body.data || [];
    state.modules = new Map(rows.map((m) => [m.key, m]));
    $("modulesBody").innerHTML = rows.length
      ? rows
          .map((m) => {
            const o = m.overrides || {};
            const mark = (flag) => (flag ? ` ${pill("özel", "accent")}` : "");
            return `<tr>
              <td>${m.sortOrder != null ? `<strong>${num(m.sortOrder)}</strong>` : '<span class="user-cell-sub">vars.</span>'}</td>
              <td>
                <div class="user-cell-title">${esc(m.title)}${mark(o.title)}</div>
                <div class="user-cell-sub">${esc(m.key)}${o.title ? ` · varsayılan: ${esc(m.defaultTitle)}` : ""}</div>
              </td>
              <td>${esc(GROUP_LABELS[m.group] || m.group)}</td>
              <td>${esc(m.render === "native" ? "Yerli ekran" : "Web")}${mark(o.render)}</td>
              <td>${esc(m.minAppVersion || "—")}</td>
              <td>${
                state.canManage
                  ? `<label class="checkbox-row" style="margin:0"><input type="checkbox" data-toggle-key="${esc(m.key)}" ${
                      m.enabled ? "checked" : ""
                    } /> ${m.enabled ? "Görünür" : "Gizli"}</label>`
                  : m.enabled
                    ? pill("Görünür", "ok")
                    : pill("Gizli")
              }</td>
              <td>${state.canManage ? `<button type="button" class="btn btn-sm" data-module-key="${esc(m.key)}">Düzenle</button>` : ""}</td>
            </tr>`;
          })
          .join("")
      : '<tr><td colspan="7" class="user-cell-sub">Modül yok</td></tr>';
    $("modulesBody").querySelectorAll("[data-module-key]").forEach((btn) => btn.addEventListener("click", () => openModule(btn.dataset.moduleKey)));
    $("modulesBody")
      .querySelectorAll("[data-toggle-key]")
      .forEach((input) =>
        input.addEventListener("change", async () => {
          input.disabled = true;
          const ok = await saveModule(input.dataset.toggleKey, { enabled: input.checked });
          if (!ok) input.checked = !input.checked;
          input.disabled = false;
        })
      );
  }

  function openModule(key) {
    const m = state.modules.get(key);
    if (!m) return;
    $("moduleKey").value = m.key;
    setText("moduleDialogTitle", m.title);
    setText("moduleDialogSub", `${m.key} · ${GROUP_LABELS[m.group] || m.group} · varsayılan görünüm: ${m.defaultRender === "native" ? "yerli ekran" : "web"}`);
    $("moduleEnabled").checked = Boolean(m.enabled);
    $("moduleTitle").value = m.overrides?.title ? m.title : "";
    $("moduleTitle").placeholder = m.defaultTitle;
    $("moduleSort").value = m.sortOrder != null ? String(m.sortOrder) : "";
    $("moduleSort").placeholder = `Varsayılan (${m.defaultSort})`;
    $("moduleMinVersion").value = m.minAppVersion || "";
    $("moduleRender").value = m.overrides?.render ? m.render : "";
    errorBox("moduleFormError", "");
    $("moduleDialog").showModal();
  }

  async function saveModule(key, payload, method = "PATCH") {
    const body = await arcon(`modules/${encodeURIComponent(key)}`, { method, body: method === "PATCH" ? payload : undefined });
    if (body.error) {
      if ($("moduleDialog").open) errorBox("moduleFormError", body.error);
      else toast(body.error);
      return false;
    }
    toast(method === "DELETE" ? "Varsayılana döndü." : "Kaydedildi.");
    await loadModules();
    return true;
  }

  async function submitModule(event) {
    event.preventDefault();
    if (!state.canManage) return;
    const sortRaw = $("moduleSort").value.trim();
    const ok = await saveModule($("moduleKey").value, {
      enabled: $("moduleEnabled").checked,
      title: $("moduleTitle").value.trim(),
      sortOrder: sortRaw === "" ? null : Number(sortRaw),
      minAppVersion: $("moduleMinVersion").value.trim(),
      render: $("moduleRender").value || null,
    });
    if (ok) $("moduleDialog").close();
  }

  async function resetModule() {
    if (!state.canManage) return;
    if (!window.confirm("Bu modüldeki tüm özelleştirmeler silinsin mi?")) return;
    const ok = await saveModule($("moduleKey").value, null, "DELETE");
    if (ok) $("moduleDialog").close();
  }

  // ---------- Uygulama ayarları ----------

  async function loadSettings() {
    const [ver, ext] = await Promise.all([arcon("version"), arcon("external-apps")]);
    if (ver.error) {
      errorBox("versionError", ver.error);
    } else {
      const v = ver.data || {};
      $("verMin").value = v.minVersion || "";
      $("verBuild").value = v.minBuild ?? 0;
      $("verForce").checked = Boolean(v.force);
      $("verMessage").value = v.message || "";
      $("verIos").value = v.iosStoreUrl || "";
      $("verAndroid").value = v.androidStoreUrl || "";
      const active = Number(v.minBuild) > 0 || (v.minVersion && v.minVersion !== "0.0.0");
      $("versionMeta").innerHTML = `${active ? pill("Aktif", "warn") : pill("Kapalı")} ${
        v.updatedAt ? `· son değişiklik ${esc(dt(v.updatedAt))}` : ""
      }`;
    }
    const list = ext.data || [];
    if (ext.error || !list.length) {
      $("extSection").hidden = !ext.error;
      $("extList").innerHTML = ext.error ? `<div class="alert alert-error">${esc(ext.error)}</div>` : "";
      return;
    }
    $("extSection").hidden = false;
    const field = (key, label, value, ph = "") =>
      `<div class="field"><label>${esc(label)}</label><input class="input" data-ext-field="${key}" value="${esc(value)}" placeholder="${esc(ph)}" ${
        state.canManage ? "" : "disabled"
      } /></div>`;
    $("extList").innerHTML = list
      .map(
        (a) => `<form class="ap-ext" data-ext="${esc(a.key)}">
          <div class="ap-ext-head">
            <strong style="flex:1">${esc(a.name)}</strong>
            <label class="checkbox-row" style="margin:0"><input type="checkbox" data-ext-field="enabled" ${a.enabled ? "checked" : ""} ${
              state.canManage ? "" : "disabled"
            } /> Ayrı uygulamada aç</label>
          </div>
          <div class="form-grid-2">
            ${field("name", "Görünen ad", a.name)}
            ${field("iosAppId", "App Store ID", a.iosAppId, "6829730899")}
            ${field("iosScheme", "iOS şema", a.iosScheme, "arconnect://")}
            ${field("iosBundleId", "iOS bundle", a.iosBundleId)}
            ${field("androidScheme", "Android şema", a.androidScheme)}
            ${field("androidPackage", "Android paket", a.androidPackage)}
          </div>
          ${field("iosStoreUrl", "App Store bağlantısı (boşsa ID'den)", a.iosStoreUrl, "https://apps.apple.com/app/id...")}
          ${field("androidStoreUrl", "Google Play bağlantısı (boşsa paketten)", a.androidStoreUrl, "https://play.google.com/store/apps/details?id=...")}
          <div class="dialog-actions" style="justify-content:flex-end">
            <span class="field-hint" style="flex:1">Son değişiklik: ${esc(dt(a.updatedAt))}</span>
            ${state.canManage ? '<button type="submit" class="btn btn-primary btn-sm">Kaydet</button>' : ""}
          </div>
        </form>`
      )
      .join("");
    $("extList")
      .querySelectorAll("form[data-ext]")
      .forEach((form) =>
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const payload = {};
          form.querySelectorAll("[data-ext-field]").forEach((input) => {
            payload[input.dataset.extField] = input.type === "checkbox" ? input.checked : input.value.trim();
          });
          const body = await arcon(`external-apps/${encodeURIComponent(form.dataset.ext)}`, { method: "PUT", body: payload });
          if (body.error) return toast(body.error);
          toast("Kaydedildi.");
          loadSettings();
        })
      );
  }

  async function saveVersion(event) {
    event.preventDefault();
    if (!state.canManage) return;
    errorBox("versionError", "");
    const payload = {
      minVersion: $("verMin").value.trim() || "0.0.0",
      minBuild: Number($("verBuild").value || 0),
      force: $("verForce").checked,
      message: $("verMessage").value.trim(),
      iosStoreUrl: $("verIos").value.trim(),
      androidStoreUrl: $("verAndroid").value.trim(),
    };
    if (payload.minBuild > 0 && !window.confirm(`Build ${payload.minBuild} altındaki tüm ${brand.name} kullanıcıları güncelleme ekranına kilitlenecek. Emin misin?`))
      return;
    const body = await arcon("version", { method: "PUT", body: payload });
    if (body.error) return errorBox("versionError", body.error);
    toast("Güncelleme ayarı kaydedildi.");
    loadSettings();
  }

  // ---------- Olaylar ----------

  function bindEvents() {
    document.querySelectorAll(".nav-link[data-view]").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.view)));
    $("refreshBtn").addEventListener("click", () => {
      loadHealth();
      state.loaded.clear();
      state.roles = [];
      switchView(state.view, { force: true });
    });
    $("settingsBtn")?.addEventListener("click", () => {
      window.location.href = `/apps/${appId}/edit`;
    });

    const reloadUsers = () => {
      state.usersPage = 1;
      loadUsers();
    };
    let userTimer;
    $("userSearch").addEventListener("input", () => {
      clearTimeout(userTimer);
      userTimer = setTimeout(reloadUsers, 300);
    });
    ["userStatusFilter", "userRoleFilter", "userPlatformFilter", "userSort"].forEach((id) => $(id).addEventListener("change", reloadUsers));
    $("userClearBtn").addEventListener("click", () => {
      ["userSearch", "userStatusFilter", "userRoleFilter", "userPlatformFilter", "userSort"].forEach((id) => ($(id).value = ""));
      reloadUsers();
    });
    $("usersPrevBtn").addEventListener("click", () => {
      state.usersPage = Math.max(1, state.usersPage - 1);
      loadUsers();
    });
    $("usersNextBtn").addEventListener("click", () => {
      state.usersPage += 1;
      loadUsers();
    });
    $("userCloseBtn").addEventListener("click", () => $("userDialog").close());
    $("userDialog").addEventListener("click", (e) => {
      if (e.target === $("userDialog")) $("userDialog").close();
    });
    $("userRevokeAllBtn").addEventListener("click", () => revokeSessions(null));
    $("userPushBtn").addEventListener("click", pushToOpenUser);

    $("pushTarget").addEventListener("change", refreshPushCount);
    $("pushRole").addEventListener("change", refreshPushCount);
    $("pushTitle").addEventListener("input", previewPush);
    $("pushBody").addEventListener("input", previewPush);
    $("pushUserSearch").addEventListener("input", searchPushUsers);
    $("pushForm").addEventListener("submit", sendPush);

    let hdTimer;
    const reloadHd = () => {
      state.hdPage = 1;
      loadHelpdesk();
    };
    $("hdSearch").addEventListener("input", () => {
      clearTimeout(hdTimer);
      hdTimer = setTimeout(reloadHd, 300);
    });
    $("hdStatus").addEventListener("change", reloadHd);
    $("hdPrevBtn").addEventListener("click", () => {
      state.hdPage = Math.max(1, state.hdPage - 1);
      loadHelpdesk();
    });
    $("hdNextBtn").addEventListener("click", () => {
      state.hdPage += 1;
      loadHelpdesk();
    });
    $("ticketCloseBtn").addEventListener("click", () => $("ticketDialog").close());
    $("ticketSaveBtn").addEventListener("click", saveTicketStatus);

    $("moduleForm").addEventListener("submit", submitModule);
    $("moduleCancelBtn").addEventListener("click", () => $("moduleDialog").close());
    $("moduleResetBtn").addEventListener("click", resetModule);
    $("versionForm").addEventListener("submit", saveVersion);

    window.addEventListener("hashchange", () => {
      const v = window.location.hash.slice(1);
      if (v && v !== state.view) switchView(v);
    });

    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (["overview", "talk", "todo", "helpdesk", "mag"].includes(state.view)) LOADERS[state.view]();
      }, 250);
    });
  }

  bindEvents();
  (async function init() {
    if (window.PanelAuth) {
      const session = await window.PanelAuth.fetchSession();
      if (!session) return;
      state.canManage = window.PanelAuth.isManager(session);
    } else {
      state.canManage = true;
    }
    applyRoleUi();
    try {
      await loadAppMeta();
      loadHealth();
      switchView(window.location.hash.slice(1) || "overview", { force: true });
    } catch (error) {
      setHealth(false, "Başlatılamadı");
      toast(error.message || "Panel yüklenemedi.");
    }
  })();
})();
