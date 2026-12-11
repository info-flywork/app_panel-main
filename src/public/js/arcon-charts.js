/**
 * ARCON paneli için küçük SVG grafik yardımcıları (bağımlılık yok).
 *   ArconCharts.line(el, rows, series, opts)   → çizgi / alan grafiği, üzerine gelince değerler
 *   ArconCharts.bars(el, rows, series, opts)   → gruplu sütun grafiği
 *   ArconCharts.heatmap(el, cells, opts)       → haftanın günü × saat yoğunluk haritası
 *   ArconCharts.hbars(items, opts)             → yatay çubuk listesi (HTML döner)
 *   ArconCharts.legend(el, series)
 * series: [{ key, label, color }]
 */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
  const fmt = (v) => new Intl.NumberFormat("tr-TR").format(Number(v) || 0);
  const esc = (v) =>
    String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  let tip;
  function tooltip() {
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "ac-tip";
      tip.hidden = true;
      document.body.appendChild(tip);
    }
    return tip;
  }
  function showTip(html, x, y) {
    const t = tooltip();
    t.innerHTML = html;
    t.hidden = false;
    const w = t.offsetWidth;
    const h = t.offsetHeight;
    const left = Math.min(window.innerWidth - w - 8, Math.max(8, x + 14));
    const top = y - h - 12 < 8 ? y + 16 : y - h - 12;
    t.style.left = `${left + window.scrollX}px`;
    t.style.top = `${top + window.scrollY}px`;
  }
  function hideTip() {
    if (tip) tip.hidden = true;
  }

  function el(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }

  function niceMax(v) {
    if (v <= 4) return 4;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
    return 10 * p;
  }

  function shortDate(s) {
    const d = new Date(`${String(s).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return String(s);
    return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(d);
  }

  function frame(container, rows, series, opts) {
    container.innerHTML = "";
    const width = Math.max(container.clientWidth || 600, 280);
    const height = opts.height || 220;
    const pad = { t: 12, r: 12, b: 26, l: 36 };
    const max = niceMax(Math.max(1, ...rows.flatMap((r) => series.map((s) => Number(r[s.key]) || 0))));
    const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, width: "100%", height, class: "ac-svg" }, container);
    const iw = width - pad.l - pad.r;
    const ih = height - pad.t - pad.b;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ih - (ih * i) / 4;
      el("line", { x1: pad.l, x2: width - pad.r, y1: y, y2: y, class: "ac-grid" }, svg);
      el("text", { x: pad.l - 6, y: y + 4, "text-anchor": "end", class: "ac-axis" }, svg).textContent = fmt(
        Math.round((max * i) / 4)
      );
    }
    const label = opts.label || ((r) => shortDate(r.date));
    const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(iw / 64))));
    return { svg, width, height, pad, iw, ih, max, label, every };
  }

  function tipHtml(row, series, label) {
    return `<strong>${esc(label(row))}</strong>${series
      .map(
        (s) =>
          `<div><i style="background:${s.color}"></i>${esc(s.label)}<b>${fmt(row[s.key])}</b></div>`
      )
      .join("")}`;
  }

  function empty(container, rows, series) {
    const total = rows.reduce((a, r) => a + series.reduce((b, s) => b + (Number(r[s.key]) || 0), 0), 0);
    if (!rows.length || total === 0) {
      container.innerHTML = '<div class="ac-empty">Bu dönemde veri yok</div>';
      return true;
    }
    return false;
  }

  function line(container, rows, series, opts = {}) {
    if (!container) return;
    if (empty(container, rows, series)) return;
    const f = frame(container, rows, series, opts);
    const step = rows.length > 1 ? f.iw / (rows.length - 1) : 0;
    const x = (i) => f.pad.l + i * step;
    const y = (v) => f.pad.t + f.ih - (f.ih * (Number(v) || 0)) / f.max;
    rows.forEach((r, i) => {
      if (i % f.every === 0 || i === rows.length - 1) {
        el("text", { x: x(i), y: f.height - 6, "text-anchor": "middle", class: "ac-axis" }, f.svg).textContent =
          f.label(r);
      }
    });
    series.forEach((s, si) => {
      const pts = rows.map((r, i) => `${x(i)},${y(r[s.key])}`).join(" ");
      if (si === 0 && opts.area !== false) {
        el(
          "polygon",
          {
            points: `${f.pad.l},${f.pad.t + f.ih} ${pts} ${x(rows.length - 1)},${f.pad.t + f.ih}`,
            fill: s.color,
            class: "ac-area",
          },
          f.svg
        );
      }
      el("polyline", { points: pts, stroke: s.color, class: `ac-line${s.dashed ? " ac-dashed" : ""}` }, f.svg);
    });
    const cursor = el("line", { y1: f.pad.t, y2: f.pad.t + f.ih, class: "ac-cursor", visibility: "hidden" }, f.svg);
    const dots = series.map((s) => el("circle", { r: 4, fill: s.color, class: "ac-dot", visibility: "hidden" }, f.svg));
    const hit = el("rect", { x: f.pad.l, y: f.pad.t, width: f.iw, height: f.ih, fill: "transparent" }, f.svg);
    hit.addEventListener("mousemove", (ev) => {
      const box = f.svg.getBoundingClientRect();
      const px = ((ev.clientX - box.left) / box.width) * f.width;
      const i = Math.max(0, Math.min(rows.length - 1, Math.round((px - f.pad.l) / (step || 1))));
      cursor.setAttribute("x1", x(i));
      cursor.setAttribute("x2", x(i));
      cursor.setAttribute("visibility", "visible");
      dots.forEach((d, di) => {
        d.setAttribute("cx", x(i));
        d.setAttribute("cy", y(rows[i][series[di].key]));
        d.setAttribute("visibility", "visible");
      });
      showTip(tipHtml(rows[i], series, f.label), ev.clientX, ev.clientY);
    });
    hit.addEventListener("mouseleave", () => {
      cursor.setAttribute("visibility", "hidden");
      dots.forEach((d) => d.setAttribute("visibility", "hidden"));
      hideTip();
    });
  }

  function bars(container, rows, series, opts = {}) {
    if (!container) return;
    if (empty(container, rows, series)) return;
    const f = frame(container, rows, series, opts);
    const slot = f.iw / rows.length;
    const gap = Math.min(10, slot * 0.25);
    const bw = Math.max(2, (slot - gap) / series.length);
    rows.forEach((r, i) => {
      const x0 = f.pad.l + i * slot + gap / 2;
      series.forEach((s, si) => {
        const v = Number(r[s.key]) || 0;
        const h = (f.ih * v) / f.max;
        el(
          "rect",
          { x: x0 + si * bw, y: f.pad.t + f.ih - h, width: Math.max(1, bw - 1), height: Math.max(0, h), rx: 2, fill: s.color },
          f.svg
        );
      });
      if (i % f.every === 0 || i === rows.length - 1) {
        el("text", { x: x0 + (slot - gap) / 2, y: f.height - 6, "text-anchor": "middle", class: "ac-axis" }, f.svg)
          .textContent = f.label(r);
      }
      const hit = el("rect", { x: f.pad.l + i * slot, y: f.pad.t, width: slot, height: f.ih, fill: "transparent", class: "ac-hit" }, f.svg);
      hit.addEventListener("mousemove", (ev) => showTip(tipHtml(r, series, f.label), ev.clientX, ev.clientY));
      hit.addEventListener("mouseleave", hideTip);
    });
  }

  function heatmap(container, cells, opts = {}) {
    if (!container) return;
    const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
    (cells || []).forEach((c) => {
      if (c.weekday >= 0 && c.weekday < 7 && c.hour >= 0 && c.hour < 24) grid[c.weekday][c.hour] += Number(c.count) || 0;
    });
    const max = Math.max(0, ...grid.flat());
    if (!max) {
      container.innerHTML = '<div class="ac-empty">Bu dönemde veri yok</div>';
      return;
    }
    const unit = opts.unit || "";
    let html = '<div class="ac-heat"><span></span>';
    for (let h = 0; h < 24; h++) html += `<span class="ac-heat-h">${h % 3 === 0 ? h : ""}</span>`;
    grid.forEach((row, d) => {
      html += `<span class="ac-heat-d">${DAYS[d]}</span>`;
      row.forEach((v, h) => {
        const a = v ? 0.12 + 0.88 * (v / max) : 0;
        html += `<span class="ac-heat-c" style="--a:${a.toFixed(3)}" data-tip="${DAYS[d]} ${String(h).padStart(
          2,
          "0"
        )}:00 · ${fmt(v)}${unit ? ` ${esc(unit)}` : ""}"></span>`;
      });
    });
    html += "</div>";
    container.innerHTML = html;
    container.querySelectorAll("[data-tip]").forEach((c) => {
      c.addEventListener("mousemove", (ev) => showTip(esc(c.dataset.tip), ev.clientX, ev.clientY));
      c.addEventListener("mouseleave", hideTip);
    });
  }

  function hbars(items, opts = {}) {
    const rows = (items || []).filter((i) => i);
    if (!rows.length) return '<div class="ac-empty ac-empty--sm">Veri yok</div>';
    const max = Math.max(1, ...rows.map((i) => Number(i.value) || 0));
    return `<div class="ac-hbars">${rows
      .map((i) => {
        const v = Number(i.value) || 0;
        const w = v ? Math.max(3, Math.round((v / max) * 100)) : 0;
        return `<div class="ac-hbar">
          <span class="ac-hbar-label" title="${esc(i.label)}">${esc(i.label)}</span>
          <span class="ac-hbar-track"><span style="width:${w}%${i.color ? `;background:${i.color}` : ""}"></span></span>
          <span class="ac-hbar-val">${esc(i.display ?? fmt(v))}${opts.suffix ? esc(opts.suffix) : ""}</span>
        </div>`;
      })
      .join("")}</div>`;
  }

  function legend(container, series) {
    if (!container) return;
    container.innerHTML = series
      .map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`)
      .join("");
  }

  window.ArconCharts = { line, bars, heatmap, hbars, legend, shortDate, hideTip };
})();
