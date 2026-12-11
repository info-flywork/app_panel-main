/**
 * ARCON Club + ARCONNECT paneli (apps-arcon.html).
 * Backend: ARCON sunucusu api/panel/v1/{club|arconnect} — özet, kullanıcılar, modül ayarları.
 */
(function () {
  const parts = window.location.pathname.split("/");
  const appId = Number(parts[2]);
  const slug = String(parts[3] || "").toLowerCase();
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

  const $ = (id) => document.getElementById(id);
  const pageSize = 20;
  let currentView = "overview";
  let canManage = false;
  let usersPage = 1;
  let usersPagination = null;
  let modulesCache = new Map();

  const GROUP_LABELS = { main: "Ana menü", account: "Hesap", ai_modules: "AI modülleri" };
  const PLATFORM_LABELS = { ios: "iOS", android: "Android", ios_voip: "iOS (arama)", ios_apns: "iOS (APNs)" };

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatNumber(value) {
    if (value == null || Number.isNaN(Number(value))) return "—";
    return new Intl.NumberFormat("tr-TR").format(Number(value));
  }

  function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  function apiMessage(data, fallback) {
    return data?.bodyJson?.message || data?.message || data?.bodyJson?.error || data?.error || fallback;
  }

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.remove("hidden");
    setTimeout(() => toast.classList.add("hidden"), 2600);
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function setHealth(ok, text) {
    const badge = $("healthBadge");
    badge.className = `badge ${ok ? "ok" : "fail"}`;
    badge.innerHTML = `<span class="badge-dot"></span>${escapeHtml(text)}`;
  }

  function statusBadge(active, onText, offText) {
    return `<span class="badge ${active ? "ok" : "warn"}"><span class="badge-dot"></span>${escapeHtml(
      active ? onText : offText
    )}</span>`;
  }

  async function getJson(url, options) {
    const response = await fetch(url, options);
    if (response.status === 401) {
      window.location.href = "/login.html";
      throw new Error("Oturum süresi doldu.");
    }
    return response.json();
  }

  function applyRoleUi() {
    $("viewerBanner").hidden = canManage;
    document.querySelectorAll("[data-manager-only]").forEach((element) => {
      element.hidden = !canManage;
      element.style.display = canManage ? "" : "none";
    });
  }

  function switchView(view) {
    currentView = view;
    document.querySelectorAll(".nav-link[data-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.querySelectorAll(".view-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `view-${view}`);
    });
    if (view === "users") loadUsers();
    if (view === "modules") loadModules();
  }

  // ---------- Uygulama bilgisi + health ----------

  async function loadAppMeta() {
    const data = await getJson(`/api/apps/${appId}`);
    if (!data.app) throw new Error(data.message || "Uygulama bilgisi alınamadı.");
    const app = data.app;
    const name = app.appName || brand.name;
    document.title = `${name} — Panel`;
    setText("appTitle", name);
    setText("sidebarAppName", name);
    setText("breadcrumbName", name);
    setText("sidebarLogo", brand.short);
    setText("headerAppIconFallback", brand.short);
    if (app.iconUrl) {
      $("headerAppIcon").src = app.iconUrl;
      $("headerAppIcon").hidden = false;
      $("headerAppIconFallback").hidden = true;
    }
    setText(
      "apiInfo",
      !app.apiBaseUrl
        ? "API URL tanımlı değil — Ayarlardan ekleyin"
        : app.hasPanelApiKey
          ? app.apiBaseUrl
          : `${app.apiBaseUrl} · API anahtarı eksik`
    );
    return app;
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

  const STAT_IDS = [
    "statTotalUsers",
    "statActiveUsers",
    "statActive7d",
    "statActiveToday",
    "statLoginsToday",
    "statNewToday",
    "statPushDevices",
  ];

  function renderInsightCard(title, subtitle, items) {
    const rows = Array.isArray(items) ? items : [];
    const max = Math.max(...rows.map((item) => Number(item.count || 0)), 1);
    return `<article class="card card-padded insight-card">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(subtitle)}</p>
      ${
        rows.length
          ? `<div class="insight-bar-list">${rows
              .map((item) => {
                const count = Number(item.count || 0);
                const width = Math.max(Math.round((count / max) * 100), count ? 5 : 0);
                return `<div class="insight-bar-row">
                  <span class="insight-bar-label">${escapeHtml(item.label || "—")}</span>
                  <div class="insight-bar-track"><div class="insight-bar-fill" style="width:${width}%"></div></div>
                  <span class="insight-bar-meta">${formatNumber(count)}</span>
                </div>`;
              })
              .join("")}</div>`
          : '<p class="user-cell-sub">Veri yok</p>'
      }
    </article>`;
  }

  async function loadAnalyse() {
    STAT_IDS.forEach((id) => $(id)?.classList.add("loading"));
    $("analyseError").hidden = true;
    const data = await getJson(`/api/apps/${appId}/proxy/analyse`);
    STAT_IDS.forEach((id) => $(id)?.classList.remove("loading"));
    if (!data.ok) {
      $("analyseError").hidden = false;
      $("analyseError").textContent = apiMessage(data, "Analiz verisi alınamadı.");
      $("dailyBody").innerHTML = "";
      $("insightGrid").innerHTML = "";
      return;
    }
    const body = data.bodyJson || {};
    const s = body.summary || {};
    setText("statTotalUsers", formatNumber(s.totalUsers));
    setText("statActiveUsers", formatNumber(s.activeUsers));
    setText("statActive7d", formatNumber(s.activeUsers7d));
    setText("statActiveToday", formatNumber(s.activeUsersToday));
    setText("statLoginsToday", formatNumber(s.loginsToday));
    setText("statNewToday", formatNumber(s.newUsersToday));
    setText("statPushDevices", formatNumber(s.pushDevices));

    const mv = body.minVersion;
    const minText =
      mv && (Number(mv.minBuild) > 0 || (mv.minVersion && mv.minVersion !== "0.0.0"))
        ? ` · Zorunlu güncelleme: ≥ ${mv.minVersion} (build ${mv.minBuild})`
        : "";
    setText("analyseHint", `TZ: ${body.timezone || "Europe/Istanbul"}${minText}`);

    $("insightGrid").innerHTML = [
      renderInsightCard(
        "Platform",
        "Bildirim kaydı olan cihazlar",
        (body.platforms || []).map((p) => ({ label: PLATFORM_LABELS[p.platform] || p.platform, count: p.count }))
      ),
      renderInsightCard(
        "Uygulama sürümü",
        "Cihazlarda kurulu sürümler",
        (body.versions || []).map((v) => ({ label: v.version || "Bilinmiyor", count: v.count }))
      ),
    ].join("");

    const daily = Array.isArray(body.daily) ? [...body.daily].reverse() : [];
    $("dailyBody").innerHTML = daily.length
      ? daily
          .map(
            (row) => `<tr>
              <td>${escapeHtml(String(row.date || "").slice(0, 10) || "—")}</td>
              <td><strong>${formatNumber(row.logins)}</strong></td>
              <td>${formatNumber(row.newUsers)}</td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="3" class="user-cell-sub">Henüz hareket yok</td></tr>';
  }

  // ---------- Kullanıcılar ----------

  async function loadUsers() {
    $("usersError").hidden = true;
    const params = new URLSearchParams({ page: String(usersPage), limit: String(pageSize) });
    const search = $("userSearch").value.trim();
    const status = $("userStatusFilter").value;
    if (search) params.set("search", search);
    if (status) params.set("status", status);

    const data = await getJson(`/api/apps/${appId}/proxy/users?${params}`);
    if (!data.ok) {
      $("usersError").hidden = false;
      $("usersError").textContent = apiMessage(data, "Kullanıcılar alınamadı.");
      $("usersBody").innerHTML = "";
      return;
    }
    const rows = Array.isArray(data.bodyJson?.data) ? data.bodyJson.data : [];
    usersPagination = data.bodyJson?.pagination || null;
    setText(
      "usersMeta",
      usersPagination
        ? `Sayfa ${usersPagination.page}/${Math.max(usersPagination.totalPages, 1)} · ${formatNumber(
            usersPagination.total
          )} kullanıcı uygulamaya giriş yapmış`
        : `${formatNumber(rows.length)} kullanıcı`
    );

    $("usersBody").innerHTML = rows.length
      ? rows
          .map((row) => {
            const x = row.extras || {};
            const device = x.platform
              ? `${PLATFORM_LABELS[x.platform] || x.platform}${x.appVersion ? ` · ${x.appVersion}` : ""}`
              : "—";
            return `<tr>
              <td>
                <div class="user-cell-title">${escapeHtml(row.displayName || `#${row.id}`)}</div>
                <div class="user-cell-sub">#${escapeHtml(row.id)} · ${escapeHtml(row.email || "—")}</div>
              </td>
              <td>${escapeHtml(x.role || "—")}</td>
              <td>${statusBadge(row.status === "active", `${x.activeSessions} oturum`, "Kapalı")}</td>
              <td>${escapeHtml(device)}</td>
              <td>${formatDateTime(x.lastSeenAt)}</td>
              <td>${formatDateTime(row.createdAt)}</td>
              <td><button type="button" class="btn btn-sm" data-user-id="${escapeHtml(row.id)}">Detay</button></td>
            </tr>`;
          })
          .join("")
      : '<tr><td colspan="7" class="user-cell-sub">Kullanıcı yok</td></tr>';

    $("usersBody")
      .querySelectorAll("[data-user-id]")
      .forEach((btn) => btn.addEventListener("click", () => openUser(btn.getAttribute("data-user-id"))));
    $("usersPrevBtn").disabled = !usersPagination || usersPagination.page <= 1;
    $("usersNextBtn").disabled = !usersPagination || usersPagination.page >= usersPagination.totalPages;
  }

  async function openUser(userId) {
    setText("userDialogTitle", "Kullanıcı");
    setText("userDialogSub", `#${userId}`);
    $("userDialogContent").innerHTML = '<p class="user-cell-sub">Yükleniyor...</p>';
    $("userDialog").showModal();

    const data = await getJson(`/api/apps/${appId}/proxy/users/${encodeURIComponent(userId)}`);
    if (!data.ok) {
      $("userDialogContent").innerHTML = `<div class="alert alert-error">${escapeHtml(
        apiMessage(data, "Kullanıcı alınamadı.")
      )}</div>`;
      return;
    }
    const u = data.bodyJson?.data || {};
    const x = u.extras || {};
    setText("userDialogTitle", u.displayName || `#${u.id}`);
    setText("userDialogSub", `#${u.id} · ${u.email || "—"} · ${x.role || "—"}`);

    const sessions = Array.isArray(x.sessions) ? x.sessions : [];
    const devices = Array.isArray(x.devices) ? x.devices : [];
    const sessionLabel = { active: "Açık", revoked: "Çıkış yapılmış", expired: "Süresi dolmuş" };
    $("userDialogContent").innerHTML = `
      <h3 style="margin: 12px 0 8px">Oturumlar</h3>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Cihaz</th><th>Durum</th><th>Giriş</th><th>Son kullanım</th></tr></thead>
        <tbody>${
          sessions.length
            ? sessions
                .map(
                  (s) => `<tr>
                    <td>${escapeHtml(s.deviceName || "—")}</td>
                    <td>${statusBadge(s.status === "active", sessionLabel.active, sessionLabel[s.status] || s.status)}</td>
                    <td>${formatDateTime(s.createdAt)}</td>
                    <td>${formatDateTime(s.lastUsedAt)}</td>
                  </tr>`
                )
                .join("")
            : '<tr><td colspan="4" class="user-cell-sub">Oturum yok</td></tr>'
        }</tbody>
      </table></div>
      <h3 style="margin: 16px 0 8px">Bildirim cihazları</h3>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Platform</th><th>Sürüm</th><th>Kayıt</th><th>Güncelleme</th></tr></thead>
        <tbody>${
          devices.length
            ? devices
                .map(
                  (d) => `<tr>
                    <td>${escapeHtml(PLATFORM_LABELS[d.platform] || d.platform || "—")}</td>
                    <td>${escapeHtml(d.appVersion || "—")}</td>
                    <td>${formatDateTime(d.registeredAt)}</td>
                    <td>${formatDateTime(d.updatedAt)}</td>
                  </tr>`
                )
                .join("")
            : '<tr><td colspan="4" class="user-cell-sub">Kayıtlı cihaz yok</td></tr>'
        }</tbody>
      </table></div>`;
  }

  // ---------- Modüller ----------

  async function loadModules() {
    $("modulesError").hidden = true;
    const data = await getJson(`/api/apps/${appId}/proxy/modules`);
    if (!data.ok) {
      $("modulesError").hidden = false;
      $("modulesError").textContent = apiMessage(data, "Modüller alınamadı.");
      $("modulesBody").innerHTML = "";
      return;
    }
    const rows = Array.isArray(data.bodyJson?.data) ? data.bodyJson.data : [];
    modulesCache = new Map(rows.map((m) => [m.key, m]));

    $("modulesBody").innerHTML = rows.length
      ? rows
          .map((m) => {
            const o = m.overrides || {};
            const mark = (flag) => (flag ? ' <span class="user-cell-sub">(özel)</span>' : "");
            return `<tr>
              <td>${m.sortOrder != null ? `<strong>${formatNumber(m.sortOrder)}</strong>` : '<span class="user-cell-sub">vars.</span>'}</td>
              <td>
                <div class="user-cell-title">${escapeHtml(m.title)}${mark(o.title)}</div>
                <div class="user-cell-sub">${escapeHtml(m.key)}${
                  o.title ? ` · varsayılan: ${escapeHtml(m.defaultTitle)}` : ""
                }</div>
              </td>
              <td>${escapeHtml(GROUP_LABELS[m.group] || m.group)}</td>
              <td>${escapeHtml(m.render === "native" ? "Yerli ekran" : "Web")}${mark(o.render)}</td>
              <td>${escapeHtml(m.minAppVersion || "—")}</td>
              <td>${
                canManage
                  ? `<label class="checkbox-row" style="margin:0"><input type="checkbox" data-toggle-key="${escapeHtml(
                      m.key
                    )}" ${m.enabled ? "checked" : ""} /> ${m.enabled ? "Görünür" : "Gizli"}</label>`
                  : statusBadge(m.enabled, "Görünür", "Gizli")
              }</td>
              <td>${
                canManage
                  ? `<button type="button" class="btn btn-sm" data-module-key="${escapeHtml(m.key)}">Düzenle</button>`
                  : ""
              }</td>
            </tr>`;
          })
          .join("")
      : '<tr><td colspan="7" class="user-cell-sub">Modül yok</td></tr>';

    $("modulesBody")
      .querySelectorAll("[data-module-key]")
      .forEach((btn) => btn.addEventListener("click", () => openModule(btn.getAttribute("data-module-key"))));
    $("modulesBody")
      .querySelectorAll("[data-toggle-key]")
      .forEach((input) =>
        input.addEventListener("change", async () => {
          input.disabled = true;
          const ok = await saveModule(input.getAttribute("data-toggle-key"), { enabled: input.checked });
          if (!ok) input.checked = !input.checked;
          input.disabled = false;
        })
      );
  }

  function openModule(key) {
    const m = modulesCache.get(key);
    if (!m) return;
    $("moduleKey").value = m.key;
    setText("moduleDialogTitle", m.title);
    setText(
      "moduleDialogSub",
      `${m.key} · ${GROUP_LABELS[m.group] || m.group} · varsayılan görünüm: ${
        m.defaultRender === "native" ? "yerli ekran" : "web"
      }`
    );
    $("moduleEnabled").checked = Boolean(m.enabled);
    $("moduleTitle").value = m.overrides?.title ? m.title : "";
    $("moduleTitle").placeholder = m.defaultTitle;
    $("moduleSort").value = m.sortOrder != null ? String(m.sortOrder) : "";
    $("moduleSort").placeholder = `Varsayılan (${m.defaultSort})`;
    $("moduleMinVersion").value = m.minAppVersion || "";
    $("moduleRender").value = m.overrides?.render ? m.render : "";
    $("moduleFormError").hidden = true;
    $("moduleDialog").showModal();
  }

  async function saveModule(key, payload, method = "PATCH") {
    const data = await getJson(`/api/apps/${appId}/proxy/modules/${encodeURIComponent(key)}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "PATCH" ? JSON.stringify(payload) : undefined,
    });
    if (!data.ok) {
      const message = apiMessage(data, "Kayıt başarısız.");
      if ($("moduleDialog").open) {
        $("moduleFormError").hidden = false;
        $("moduleFormError").textContent = message;
      } else {
        showToast(message);
      }
      return false;
    }
    showToast(method === "DELETE" ? "Varsayılana döndü." : "Kaydedildi.");
    await loadModules();
    return true;
  }

  async function submitModule(event) {
    event.preventDefault();
    if (!canManage) return;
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
    if (!canManage) return;
    const key = $("moduleKey").value;
    if (!window.confirm("Bu modüldeki tüm özelleştirmeler silinsin mi?")) return;
    const ok = await saveModule(key, null, "DELETE");
    if (ok) $("moduleDialog").close();
  }

  // ---------- Olaylar ----------

  function bindEvents() {
    document.querySelectorAll(".nav-link[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    $("refreshBtn").addEventListener("click", () => refreshAll());
    $("settingsBtn")?.addEventListener("click", () => {
      window.location.href = `/apps/${appId}/edit`;
    });

    $("userSearchBtn").addEventListener("click", () => {
      usersPage = 1;
      loadUsers();
    });
    $("userSearch").addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        usersPage = 1;
        loadUsers();
      }
    });
    $("userStatusFilter").addEventListener("change", () => {
      usersPage = 1;
      loadUsers();
    });
    $("userClearBtn").addEventListener("click", () => {
      $("userSearch").value = "";
      $("userStatusFilter").value = "";
      usersPage = 1;
      loadUsers();
    });
    $("usersPrevBtn").addEventListener("click", () => {
      if (usersPage > 1) {
        usersPage -= 1;
        loadUsers();
      }
    });
    $("usersNextBtn").addEventListener("click", () => {
      usersPage += 1;
      loadUsers();
    });
    $("userCloseBtn").addEventListener("click", () => $("userDialog").close());

    $("moduleForm").addEventListener("submit", submitModule);
    $("moduleCancelBtn").addEventListener("click", () => $("moduleDialog").close());
    $("moduleResetBtn").addEventListener("click", resetModule);
  }

  async function refreshAll() {
    await Promise.all([loadHealth(), loadAnalyse()]);
    if (currentView === "users") await loadUsers();
    if (currentView === "modules") await loadModules();
  }

  bindEvents();
  (async function init() {
    if (window.PanelAuth) {
      const session = await window.PanelAuth.fetchSession();
      if (!session) return;
      canManage = window.PanelAuth.isManager(session);
    } else {
      canManage = true;
    }
    applyRoleUi();
    try {
      await loadAppMeta();
      await Promise.all([loadHealth(), loadAnalyse()]);
    } catch (error) {
      setHealth(false, "Başlatılamadı");
      showToast(error.message || "Panel yüklenemedi.");
    }
  })();
})();
