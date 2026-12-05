/* Kok-Sai River Watch prototype. No backend: state lives in memory and localStorage. ALL DATA IS SIMULATED.
   Libraries (CDN): Leaflet (map), Chart.js (charts), Lucide (icons), qrcode-generator (QR labels). */
(function () {
  "use strict";

  const STORE = "krw-state-v2";
  const DEMO = "KOK-S03-20261205-W-01";
  const STATES = ["Planned", "Collected", "Sealed", "In transit", "Received", "Tested", "QA/QC passed", "Verified", "Published"];
  const CODE = { "LAB-CONFIRMED": "LAB", "SCREENING": "SCR", "PROXY SENSOR": "PRX", "ESTIMATED RISK": "EST" };
  const RANK = { "LAB-CONFIRMED": 3, "SCREENING": 2, "PROXY SENSOR": 1, "ESTIMATED RISK": 1 };
  const FILTER_MIN = { all: 0, scr: 2, lab: 3 };
  const COLOR = { high: "#C8321E", watch: "#E8B51A", normal: "#2E8B4A", ink: "#44544C", light: "#D3E2DA" };
  const RISK_TEXT = { high: "High", watch: "Watch", normal: "Normal" };

  /* ---------------- state ---------------- */
  let S;
  let R = null;
  const live = { maps: [], charts: [] };
  function fresh() { return JSON.parse(JSON.stringify(window.SEED)); }
  function load() {
    try { S = JSON.parse(localStorage.getItem(STORE)) || fresh(); } catch (e) { S = fresh(); }
    S.filter = S.filter || "all";
    S.done = S.done || {};
    S.tour = S.tour == null ? 0 : S.tour;
    S.tourOpen = S.tourOpen !== false;
    S.samples.forEach(sealChain);
    R = S.reg || null;
  }
  function save() { S.reg = R; try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* storage may be blocked */ } }
  function eventCore(e) { return JSON.stringify({ t: e.t, type: e.type, actor: e.actor, role: e.role, detail: e.detail }); }
  function sealChain(s) {
    let prev = "0".repeat(64);
    s.events.forEach((e) => { if (!e.h) e.h = window.sha256(prev + eventCore(e)); prev = e.h; });
  }
  function addEvent(s, e) {
    const prev = s.events.length ? s.events[s.events.length - 1].h : "0".repeat(64);
    e.h = window.sha256(prev + eventCore(e));
    s.events.push(e);
  }
  const station = (id) => S.stations.find((x) => x.id === id);
  const sample = (id) => S.samples.find((x) => x.id === id);

  /* ---------------- small builders ---------------- */
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ic = (name, cls = "") => `<i data-lucide="${name}" class="ico ${cls}" aria-hidden="true"></i>`;
  function pennant(risk, label, w = 24, h = 20, pole = "#14201C") {
    const code = CODE[label] || "EST";
    const c = COLOR[risk] || COLOR.normal;
    const fw = w - 3, fh = h * 0.66;
    const pts = `3,1 ${fw + 2},${fh / 2 + 1} 3,${fh + 1}`;
    let fill = `fill="${c}" stroke="${c}" stroke-width="1"`;
    if (code === "SCR" || code === "PRX") fill = `fill="url(#h-${risk})" stroke="${c}" stroke-width="1.4"`;
    if (code === "EST") fill = `fill="${risk === "light" ? "none" : "#fff"}" stroke="${c}" stroke-width="1.8" stroke-dasharray="3 2"`;
    return `<svg class="pen" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="1.5" y1="0" x2="1.5" y2="${h}" stroke="${pole}" stroke-width="1.4"/><polygon points="${pts}" ${fill}/></svg>`;
  }
  const tag = (label) => `<span class="tag ${CODE[label] || "UNV"}">${esc(label)}</span>`;
  const sim = `<span class="tag SIM">SIMULATED</span>`;
  const awaiting = `<span class="state ready"><i></i>Awaiting verification</span>`;
  const passes = (label) => (RANK[label] || 0) >= FILTER_MIN[S.filter];
  const fmtDate = (d) => { const [, m, day] = d.slice(0, 10).split("-"); return `${+day} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m - 1]}`; };
  const fmtV = (v, unit) => (unit === "mg/L" ? (+v).toFixed(3) : v);
  const tip = (text) => `<button type="button" class="tipbtn" data-tip="${esc(text)}" aria-label="${esc(text)}">${ic("info")}</button>`;
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 3400);
  }
  function filterSeg() {
    const b = (k, t, i) => `<button type="button" data-filter="${k}" aria-pressed="${S.filter === k}">${ic(i)}${t}</button>`;
    return `<div class="seg" role="group" aria-label="Show values by certainty">${b("all", "All", "layers")}${b("scr", "Screening+", "flask-conical")}${b("lab", "Lab only", "badge-check")}</div>`;
  }
  function bindFilter(root) {
    root.querySelectorAll("[data-filter]").forEach((btn) => btn.addEventListener("click", () => { S.filter = btn.dataset.filter; save(); render(true); }));
  }
  const legendKey = () => `
    <div class="key"><span>${pennant("ink", "LAB-CONFIRMED", 18, 15)}Lab</span><span>${pennant("ink", "SCREENING", 18, 15)}Screening / sensor</span><span>${pennant("ink", "ESTIMATED RISK", 18, 15)}Estimated</span></div>
    <div class="key"><span><i class="sw" style="background:${COLOR.high}"></i>High</span><span><i class="sw" style="background:${COLOR.watch}"></i>Watch</span><span><i class="sw" style="background:${COLOR.normal}"></i>Normal</span></div>`;

  /* ---------------- charts ---------------- */
  function chart(canvas, cfg) {
    if (!window.Chart || !canvas) return null;
    const c = new window.Chart(canvas, cfg);
    live.charts.push(c);
    return c;
  }
  const onsetPlugin = (index) => ({
    id: "onset",
    afterDraw(c) {
      const x = c.scales.x.getPixelForValue(index);
      const { top, bottom } = c.chartArea; const ctx = c.ctx;
      ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = "#9AA8A0"; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); ctx.restore();
    }
  });
  const thresholdPlugin = (value, horizontal) => ({
    id: "threshold",
    afterDraw(c) {
      const ctx = c.ctx; const { left, right, top, bottom } = c.chartArea;
      ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = COLOR.high; ctx.lineWidth = 1.5; ctx.beginPath();
      if (horizontal) { const x = c.scales.x.getPixelForValue(value); ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
      else { const y = c.scales.y.getPixelForValue(value); ctx.moveTo(left, y); ctx.lineTo(right, y); }
      ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = COLOR.high; ctx.font = "600 11px Segoe UI, sans-serif";
      if (horizontal) ctx.fillText("threshold", c.scales.x.getPixelForValue(value) + 4, top + 10);
      else ctx.fillText(`threshold ${value}`, left + 4, c.scales.y.getPixelForValue(value) - 5);
      ctx.restore();
    }
  });
  function arsenicSeries(stId) {
    const pts = (S.history[stId] || []).slice();
    const s = sample(DEMO);
    if (stId === "KOK-S03" && s) {
      if (s.screening) pts.push({ d: "5 Dec", v: s.screening.value, label: "SCREENING" });
      const As = s.results.find((r) => r.param === "As");
      if (As && s.state === 8) pts.push({ d: "13 Dec", v: As.value, label: "LAB-CONFIRMED" });
    }
    return pts;
  }
  function arsenicChart(canvas, stId) {
    const pts = arsenicSeries(stId);
    return chart(canvas, {
      type: "line",
      data: {
        labels: pts.map((p) => p.d),
        datasets: [{
          data: pts.map((p) => p.v), borderColor: "#17352F", borderWidth: 2, tension: 0.25,
          pointRadius: 6, pointHoverRadius: 8, pointBorderWidth: 2,
          pointStyle: pts.map((p) => (p.label === "SCREENING" ? "triangle" : "circle")),
          pointBackgroundColor: pts.map((p) => (p.label === "SCREENING" ? "#fff" : p.v > S.thresholds.As ? COLOR.high : COLOR.normal)),
          pointBorderColor: pts.map((p) => (p.v > S.thresholds.As ? COLOR.high : COLOR.normal)),
          segment: { borderDash: (ctx) => (pts[ctx.p1DataIndex].label === "SCREENING" ? [5, 4] : undefined) }
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 500 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `As ${pts[c.dataIndex].v.toFixed(3)} mg/L · ${pts[c.dataIndex].label}` } } },
        scales: { y: { min: 0, suggestedMax: 0.025, ticks: { callback: (v) => v.toFixed(3) }, grid: { color: "#E4EAE5" } }, x: { grid: { display: false } } }
      },
      plugins: [thresholdPlugin(S.thresholds.As)]
    });
  }

  /* ---------------- map ---------------- */
  function markerIcon(s, selected, size = 1) {
    const w = Math.round(30 * size), h = Math.round(40 * size);
    return window.L.divIcon({
      className: "pin" + (selected ? " sel" : "") + (passes(s.label) ? "" : " dimpin"),
      html: `${pennant(s.risk, s.label, w, h)}${size < 1 ? "" : `<span class="pin-id">${s.id}</span>`}`,
      iconSize: [w + 60, h], iconAnchor: [2, h]
    });
  }
  function makeMap(el, opts = {}) {
    if (!el) return null;
    if (!window.L) { el.innerHTML = `<div class="nomap">${ic("wifi-off")} Map needs an internet connection</div>`; return null; }
    const map = window.L.map(el, { zoomControl: !opts.small, scrollWheelZoom: !opts.small, attributionControl: true, minZoom: 8, maxZoom: 12 });
    window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "© OpenStreetMap contributors", className: "osm-tiles"
    }).addTo(map);
    const groups = {
      "Risk zones": window.L.layerGroup(), "Stations": window.L.layerGroup(), "Villages": window.L.layerGroup(),
      "Irrigation intakes": window.L.layerGroup(), "Proxy sensors": window.L.layerGroup()
    };
    S.zones.forEach((z) => {
      window.L.polyline(z.path, { color: COLOR[z.risk], weight: opts.small ? 14 : 26, opacity: passes(z.label) ? 0.28 : 0.08, lineCap: "round" })
        .bindTooltip(`Estimated risk zone · ${z.station} · ESTIMATED RISK`).addTo(groups["Risk zones"]);
    });
    S.villages.forEach((v) => window.L.marker([v.lat, v.lng], { icon: window.L.divIcon({ className: "vill", html: `<span></span>${opts.small ? "" : `<b>${esc(v.name)}</b>`}`, iconSize: [140, 16], iconAnchor: [6, 8] }) }).addTo(groups["Villages"]));
    S.intakes.forEach((k) => window.L.marker([k.lat, k.lng], { icon: window.L.divIcon({ className: "intake", html: `<span></span>${opts.small ? "" : `<b>${k.id}</b>`}`, iconSize: [60, 16], iconAnchor: [7, 8] }) }).bindTooltip(k.name).addTo(groups["Irrigation intakes"]));
    S.stations.filter((s) => s.sensor).forEach((s) => window.L.circleMarker([s.lat - 0.012, s.lng + 0.012], { radius: 6, color: "#2F5966", weight: 2, fillColor: "#fff", fillOpacity: 1 }).bindTooltip(`Proxy sensor at ${s.id}`).addTo(groups["Proxy sensors"]));
    S.stations.forEach((s) => {
      const m = window.L.marker([s.lat, s.lng], { icon: markerIcon(s, opts.selected === s.id, opts.small ? 0.8 : 1), keyboard: true, title: `${s.id} ${s.name}` })
        .bindTooltip(`<b>${s.id}</b> ${esc(s.name)}<br>${esc(s.reading)} · ${s.label}`, { direction: "top", offset: [12, -38] });
      if (opts.onPick) m.on("click", () => opts.onPick(s.id));
      m.addTo(groups["Stations"]);
    });
    Object.values(groups).forEach((g) => g.addTo(map));
    if (!opts.small) window.L.control.layers(null, groups, { collapsed: false, position: "topright" }).addTo(map);
    const pts = S.stations.map((s) => [s.lat, s.lng]);
    map.fitBounds(pts, { padding: opts.small ? [18, 18] : [40, 40] });
    if (opts.selected && !opts.small) { const s = station(opts.selected); map.setView([s.lat, s.lng], 10); }
    live.maps.push(map);
    return map;
  }

  /* ---------------- screens ---------------- */
  const SCREENS = {};

  SCREENS.dashboard = function () {
    const main = sample(DEMO);
    const open = S.alerts.find((a) => a.id === "A-120");
    let strip;
    if (!main) strip = { cls: "watch", pen: pennant("watch", "PROXY SENSOR", 30, 26), title: "SAI-S01 turbidity spike", tag: tag("PROXY SENSOR"), href: "#/alerts?a=A-118", btn: "Open alert" };
    else if (main.state === 8 && open) strip = { cls: "", pen: pennant("high", "LAB-CONFIRMED", 30, 26), title: "KOK-S03 arsenic above threshold", tag: tag("LAB-CONFIRMED"), href: "#/alerts?a=A-120", btn: "Open alert" };
    else if (main.state >= 0 && main.state < 6) strip = { cls: "", pen: pennant("high", "SCREENING", 30, 26), title: "KOK-S03 screening above threshold", tag: tag("SCREENING"), href: `#/trace?s=${DEMO}`, btn: "Track sample", sub: "Not published until the lab confirms" };
    else if (main.state >= 6 && main.state < 8) strip = { cls: "", pen: pennant("high", "SCREENING", 30, 26), title: "KOK-S03 lab result ready to verify", tag: tag("SCREENING"), href: `#/lab?s=${DEMO}`, btn: "Verify result" };
    else strip = { cls: "watch", pen: pennant("watch", "ESTIMATED RISK", 30, 26), title: "KOK-S03 result rejected, re-sample due", tag: tag("ESTIMATED RISK"), href: `#/trace?s=${DEMO}`, btn: "View record" };
    const kpis = S.kpis.map((k, i) => {
      const val = k.display ? k.display.replace(/ \w+$/, "") : k.value;
      const good = k.better === "down" ? "trending-down" : "trending-up";
      return `<div class="kpi"><div class="k">${ic(["timer", "link", "tag", "bell-ring"][i])}<span>${esc(k.name)}</span></div>
        <div class="v">${val}<small>${k.unit === "%" ? "%" : k.unit}</small><span class="chip good" title="Target ${esc(k.target)}">${ic(good)}${esc(k.target.replace(" or less", "").replace(" or more", ""))}</span></div>
        <div class="spark"><canvas id="spark-${k.id}" aria-label="${k.id} trend since May"></canvas></div></div>`;
    }).join("");
    const rows = S.stations.map((s) => {
      const ok = passes(s.label);
      return `<button type="button" class="strow ${ok ? "" : "dim"}" data-go="#/map?st=${s.id}" data-st-row="${s.id}" title="${esc(s.note)}">
        ${pennant(s.risk, s.label, 26, 22)}
        <span class="stid"><b>${s.id}</b><small>${esc(s.name)}</small></span>
        <span class="stval">${ok ? esc(s.reading.replace(" (test kit)", "")) : "Hidden by filter"}${ok ? tag(s.label) : ""}</span>
        <span class="stdate">${s.sensor ? `${ic("radio")}live` : fmtDate(s.lastSampled)}</span></button>`;
    }).join("");
    return `
      <div class="topbar"><div class="tt"><h1>Overview</h1>${sim}</div>${filterSeg()}</div>
      <a class="alert-strip ${strip.cls}" href="${strip.href}">${strip.pen}<span class="grow"><b>${strip.title}</b> ${strip.tag}${strip.sub ? `<small>${strip.sub}</small>` : ""}</span><span class="btn">${strip.btn}${ic("arrow-right")}</span></a>
      <div class="kpis">${kpis}</div>
      <div class="dash-grid">
        <section class="panel mapcard"><div class="panel-h"><h2>${ic("map")}Rivers</h2><a href="#/map" class="link">Full map${ic("arrow-up-right")}</a></div><div id="minimap" class="minimap"></div><div class="panel-f">${legendKey()}</div></section>
        <section class="panel"><div class="panel-h"><h2>${ic("flag")}Stations</h2><span class="count-chip">${S.stations.length}</span></div><div class="stlist">${rows}</div></section>
      </div>
      <section class="panel trend"><div class="panel-h"><h2>${ic("line-chart")}Arsenic at KOK-S03</h2><div class="key"><span><i class="dot solid"></i>Lab-confirmed</span><span><i class="tri"></i>Screening</span></div></div><div class="chartbox"><canvas id="trend"></canvas></div></section>`;
  };
  SCREENS.dashboard.bind = function (root) {
    bindFilter(root);
    root.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => (location.hash = b.dataset.go)));
    makeMap(root.querySelector("#minimap"), { small: true, onPick: (id) => (location.hash = "#/map?st=" + id) });
    S.kpis.forEach((k) => {
      chart(root.querySelector(`#spark-${k.id}`), {
        type: "line",
        data: { labels: S.kpiMonths, datasets: [{ data: k.series, borderColor: "#17352F", borderWidth: 2, pointRadius: 0, tension: 0.3, fill: { target: "origin", above: "rgba(46,139,74,0.10)" } }] },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } },
        plugins: [onsetPlugin(S.pilotIndex)]
      });
    });
    arsenicChart(root.querySelector("#trend"), "KOK-S03");
  };

  SCREENS.map = function (q) {
    const sel = station(q.st || S.sel || "KOK-S03") || S.stations[0];
    S.sel = sel.id;
    const latest = S.samples.filter((x) => x.station === sel.id).sort((a, b) => (a.id < b.id ? 1 : -1))[0];
    const ok = passes(sel.label);
    return `
      <div class="topbar"><div class="tt"><h1>Risk map</h1>${sim}${tip("Station positions are approximate. Station and village names are fictional.")}</div>${filterSeg()}</div>
      <div class="mapwrap">
        <section class="panel bigmapcard"><div id="bigmap" class="bigmap"></div></section>
        <aside class="panel stcard">
          <div class="stcard-h">${pennant(sel.risk, sel.label, 40, 40)}<div><h2>${sel.id}</h2><span class="muted">${esc(sel.name)} · ${sel.river}</span></div></div>
          <div class="bigval ${ok ? "" : "dim"}"><span>${esc(sel.reading.replace(" (test kit)", ""))}</span>${tag(sel.label)}</div>
          <div class="facts"><span>${ic("calendar")}${sel.sensor ? "Live sensor" : fmtDate(sel.lastSampled)}</span><span>${ic("gauge")}${RISK_TEXT[sel.risk]} risk</span></div>
          <p class="note">${esc(sel.note)}</p>
          ${sel.id === "KOK-S03" ? `<div class="chartbox small"><canvas id="stchart"></canvas></div>` : ""}
          <div class="row-btns">${latest ? `<a class="btn" href="#/trace?s=${latest.id}">${ic("link")}Sample record</a>` : ""}<a class="btn secondary" href="#/register?st=${sel.id}">${ic("plus")}New sample</a></div>
          <div class="panel-f">${legendKey()}</div>
        </aside>
      </div>`;
  };
  SCREENS.map.bind = function (root) {
    bindFilter(root);
    makeMap(root.querySelector("#bigmap"), { selected: S.sel, onPick: (id) => (location.hash = "#/map?st=" + id) });
    arsenicChart(root.querySelector("#stchart"), "KOK-S03");
  };

  /* ---- register (field app) ---- */
  function regDefaults(st) {
    return { station: st || "KOK-S03", matrix: "Water", photo: false, far: false, method: "Arsenic test kit", value: "0.020", seal: "004517", temp: "4.0", created: null, synced: false };
  }
  const demoId = () => `${R.station}-20261205-${R.matrix === "Water" ? "W" : "S"}-01`;
  function gate1() {
    const v = parseFloat(R.value);
    const dup = !R.created && S.samples.some((x) => x.id === demoId());
    return [
      { ok: !!R.station && !!R.seal && R.temp !== "", t: "Required fields", d: "Station, seal and temperature", i: "list-checks" },
      { ok: !R.far, t: R.far ? "GPS 350 m away" : "GPS 12 m from station", d: "Must be within 200 m", i: "map-pin" },
      { ok: R.photo, t: R.photo ? "Photo attached" : "Photo needed", d: "Photo of the sample point", i: "camera" },
      { ok: R.method === "None" || (R.value !== "" && v >= 0 && v <= (R.matrix === "Water" ? 1 : 1000)), t: "Screening value plausible", d: R.matrix === "Water" ? "0 to 1 mg/L" : "0 to 1000 mg/kg", i: "flask-conical" },
      { ok: /^\d{6}$/.test(R.seal), t: "Seal has 6 digits", d: "Tamper-evident seal number", i: "lock" },
      { ok: !dup, t: dup ? "Duplicate ID" : "ID is unique", d: "Checked against existing samples", i: "fingerprint" }
    ];
  }
  const gatesHTML = (g) => g.map((x) => `<div class="gchip ${x.ok ? "ok" : "bad"}" title="${esc(x.d)}">${ic(x.ok ? "check" : "x")}${ic(x.i)}<span>${esc(x.t)}</span></div>`).join("");
  function qrSVG(text) {
    if (!window.qrcode) return `<div class="nomap small">QR needs internet</div>`;
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: 3, margin: 1, scalable: true });
  }
  function idAnatomy(id) {
    const [river, st, date, matrix, seq] = id.split("-");
    const part = (v, l) => `<div class="idpart"><b>${v}</b><span>${l}</span></div>`;
    return `<div class="anatomy">${part(river, "River")}${part(st, "Station")}${part(date, "Date")}${part(matrix, "Water / Sediment")}${part(seq, "Sequence")}</div>`;
  }
  SCREENS.register = function (q) {
    if (!R || (q.st && q.st !== R.station && !R.created)) R = regDefaults(q.st);
    const g = gate1();
    const all = g.every((x) => x.ok || /ID/.test(x.t));
    const opts = S.stations.map((s) => `<option value="${s.id}" ${s.id === R.station ? "selected" : ""}>${s.id} · ${esc(s.name)}</option>`).join("");
    const unit = R.matrix === "Water" ? "mg/L" : "mg/kg";
    const methods = (R.matrix === "Water" ? ["Arsenic test kit", "None"] : ["Portable XRF (dried sediment)", "None"]).map((m) => `<option ${m === R.method ? "selected" : ""}>${m}</option>`).join("");
    const created = R.created ? sample(R.created) : null;
    let phone;
    if (created) {
      const nextBtn = !R.synced ? `<button class="btn big" type="button" id="sync">${ic("refresh-cw")}Sync now</button>`
        : created.id === DEMO && created.state < 6 ? `<a class="btn big" href="#/trace?s=${created.id}">${ic("truck")}Track to the lab</a>`
        : `<a class="btn big" href="#/trace?s=${created.id}">${ic("link")}Open record</a>`;
      phone = `
        <div class="netstate ${R.synced ? "on" : ""}">${ic(R.synced ? "cloud-upload" : "cloud-off")}${R.synced ? "Synced" : "Saved offline"}</div>
        <div class="qrbig">${qrSVG(created.id)}</div>
        <div class="idline">${created.id}</div>
        <div class="mini-facts"><span>${ic("lock")}${esc(created.seal)}</span><span>${ic("thermometer")}${esc(created.temp)} °C</span>${created.screening ? `<span>${ic("flask-conical")}${fmtV(created.screening.value, created.screening.unit)} ${created.screening.unit}</span>` : ""}</div>
        ${created.screening ? tag("SCREENING") : ""}
        ${nextBtn}
        <button class="btn ghost" type="button" id="another">${ic("plus")}Another sample</button>`;
    } else {
      phone = `
        <div class="netstate">${ic("signal-low")}Weak signal · offline mode</div>
        <label class="field">Station<select id="f-station">${opts}</select></label>
        <div class="seg full" role="group" aria-label="Matrix"><button type="button" data-matrix="Water" aria-pressed="${R.matrix === "Water"}">${ic("droplets")}Water</button><button type="button" data-matrix="Sediment" aria-pressed="${R.matrix === "Sediment"}">${ic("mountain")}Sediment</button></div>
        <div class="autochips"><span>${ic("clock")}5 Dec 09:12</span><span>${ic("map-pin")}${R.far ? "350" : "12"} m</span><span>${ic("smartphone")}FD-07</span></div>
        <button type="button" class="photo ${R.photo ? "taken" : ""}" id="photo">${ic(R.photo ? "image" : "camera")}<span>${R.photo ? "Photo taken" : "Take photo"}</span></button>
        <div class="two"><label class="field">Test<select id="f-method">${methods}</select></label>${R.method === "None" ? "" : `<label class="field">Result (${unit})<input id="f-value" inputmode="decimal" value="${esc(R.value)}"></label>`}</div>
        <div class="two"><label class="field">Seal no.<input id="f-seal" inputmode="numeric" maxlength="6" value="${esc(R.seal)}"></label><label class="field">Cooler °C<input id="f-temp" inputmode="decimal" value="${esc(R.temp)}"></label></div>
        <button class="btn big" type="button" id="save" ${all ? "" : "disabled"}>${ic("qr-code")}Save &amp; print label</button>`;
    }
    return `
      <div class="topbar"><div class="tt"><h1>Register sample</h1>${sim}</div></div>
      <div class="reg-grid">
        <div class="phone" aria-label="Field app on a phone"><div class="screen">
          <div class="status"><span>09:12</span><span>${ic("signal-low")}62%</span></div>
          <div class="apph">${ic("droplet")}<b>River Watch</b></div>
          <div class="body" id="phonebody">${phone}</div></div></div>
        <div class="stack">
          <section class="panel"><div class="panel-h"><h2>${ic("shield-check")}Gate 1 checks</h2>${tip("Checked on the phone before saving, so it also works offline.")}</div>
            <div class="panel-b"><div class="gchips" id="gates">${gatesHTML(g)}</div>
            <label class="check small" style="margin-top:14px"><input type="checkbox" id="far" ${R.far ? "checked" : ""}> Demo: GPS 350 m away</label></div></section>
          <section class="panel"><div class="panel-h"><h2>${ic("fingerprint")}Sample ID</h2>${tip("QC samples add -D (duplicate) or -B (blank). Each label is paired with the cooler seal number.")}</div>
            <div class="panel-b">${idAnatomy(created ? created.id : demoId())}</div></section>
        </div>
      </div>`;
  };
  SCREENS.register.bind = function (root) {
    const rerender = () => { save(); render(true); };
    const on = (id, ev, fn) => { const el = root.querySelector("#" + id); if (el) el.addEventListener(ev, fn); };
    on("f-station", "change", (e) => { R.station = e.target.value; rerender(); });
    root.querySelectorAll("[data-matrix]").forEach((b) => b.addEventListener("click", () => { R.matrix = b.dataset.matrix; R.method = R.matrix === "Water" ? "Arsenic test kit" : "Portable XRF (dried sediment)"; R.value = R.matrix === "Water" ? "0.020" : "14"; rerender(); }));
    on("photo", "click", () => { R.photo = !R.photo; rerender(); });
    on("f-method", "change", (e) => { R.method = e.target.value; rerender(); });
    const refresh = () => {
      const g = gate1(); const all = g.every((x) => x.ok || /ID/.test(x.t));
      root.querySelector("#gates").innerHTML = gatesHTML(g); icons();
      const sv = root.querySelector("#save"); if (sv) sv.disabled = !all;
      save();
    };
    ["value", "seal", "temp"].forEach((k) => on("f-" + k, "input", (e) => { R[k] = e.target.value.trim(); refresh(); }));
    on("far", "change", (e) => { R.far = e.target.checked; rerender(); });
    on("save", "click", saveSample);
    on("sync", "click", syncSample);
    on("another", "click", () => { R = regDefaults(R.station); rerender(); });
  };
  function saveSample() {
    let id = demoId();
    let n = 1; while (sample(id)) { n++; id = id.replace(/-\d\d$/, "-" + String(n).padStart(2, "0")); }
    const scr = R.method === "None" ? null : { param: "As", value: parseFloat(R.value), unit: R.matrix === "Water" ? "mg/L" : "mg/kg", method: R.method };
    const s = { id, station: R.station, matrix: R.matrix, state: 2, collector: "Pim (field officer)", screening: scr, results: [], qaqc: [], lab: "Not yet assigned", instrument: "", seal: R.seal, temp: R.temp, events: [] };
    addEvent(s, { t: "2026-12-05 09:12", type: "Collected", actor: "Pim", role: "Field officer", detail: `GPS 12 m from station, photo attached, pH 7.1${scr ? `, ${scr.method === "Arsenic test kit" ? "test kit As" : scr.method} ${fmtV(scr.value, scr.unit)} ${scr.unit} (SCREENING)` : ""}` });
    addEvent(s, { t: "2026-12-05 09:20", type: "Sealed", actor: "Pim", role: "Field officer", detail: `Seal ${R.seal}, cooler ${R.temp} °C` });
    S.samples.push(s); R.created = id; R.synced = false;
    save(); render(true); toast("Saved offline. Sync when signal returns.");
  }
  function syncSample() {
    R.synced = true;
    const cs = sample(R.created), st = station(cs.station);
    st.lastSampled = "2026-12-05";
    if (cs.screening) {
      const high = cs.screening.unit === "mg/L" && cs.screening.value > S.thresholds.As;
      st.label = "SCREENING"; st.risk = high ? "high" : "watch";
      st.reading = `Arsenic ${fmtV(cs.screening.value, cs.screening.unit)} ${cs.screening.unit} (test kit)`;
      st.note = high ? "Screening above threshold. Lab confirmation requested." : "Screening below threshold. Lab test requested.";
      if (high && !S.alerts.find((a) => a.id === "A-119")) S.alerts.unshift({ id: "A-119", time: "2026-12-05 09:13", station: st.id, label: "SCREENING", risk: "high",
        title: `Screening high at ${st.id}`, summary: `Test kit arsenic ${fmtV(cs.screening.value, "mg/L")} mg/L. Lab confirmation requested. Not published as a concentration.`,
        recipients: [{ who: "Environmental agency", via: "Dashboard", status: "Read", i: "building-2" }, { who: "QA officer", via: "Dashboard", status: "Read", i: "user-check" }], publicShown: false });
    }
    save(); render(true); toast("Synced. Dashboard and map updated.");
  }
  function advanceDemo(cs) {
    const d = S.demoSample;
    d.events.slice(2).forEach((e) => addEvent(cs, Object.assign({}, e)));
    Object.assign(cs, { results: d.results, qaqc: d.qaqc, lab: d.lab, instrument: d.instrument, state: 6 });
    station(cs.station).note = "Screening above threshold. Lab result waiting for verification.";
    save(); toast("Courier, lab receipt and results added. Ready to verify.");
  }

  /* ---- lab ---- */
  function stateBadge(s) {
    if (s.state < 0) return `<span class="state flag"><i></i>Flagged</span>`;
    const cls = s.state === 8 ? "pub" : s.state === 6 ? "ready" : "";
    return `<span class="state ${cls}"><i></i>${s.state === 6 ? "Ready to verify" : STATES[s.state]}</span>`;
  }
  function verifySample(cur) {
    addEvent(cur, { t: "2026-12-13 10:02", type: "Verified", actor: "Wichai", role: "QA officer (agency)", detail: "Signed with MFA, consistent with station history" });
    addEvent(cur, { t: "2026-12-13 10:02", type: "Published", actor: "Platform", role: "Platform", detail: "Released as LAB-CONFIRMED" });
    cur.state = 8;
    const st = station(cur.station);
    const As = cur.results.find((x) => x.param === "As");
    const over = cur.results.some((x) => x.value !== null && x.value > S.thresholds[x.param]);
    st.label = "LAB-CONFIRMED"; st.reading = `Arsenic ${As.value.toFixed(3)} mg/L`; st.risk = over ? "high" : "normal";
    st.note = over ? "Above threshold. Alert sent. Re-sample within 7 days." : "Below threshold for all parameters.";
    if (over && !S.alerts.find((a) => a.id === "A-120")) {
      S.alerts.unshift({ id: "A-120", time: "2026-12-13 10:03", station: st.id, label: "LAB-CONFIRMED", risk: "high",
        title: `Arsenic above threshold at ${st.id}`, summary: `Lab-confirmed arsenic ${As.value.toFixed(3)} mg/L (demo threshold ${S.thresholds.As} mg/L). Published 10:02 after QA verification.`,
        recipients: [{ who: "Provincial health office", via: "Dashboard + email", status: "Read", i: "hospital" }, { who: "Ban Pha Kham SAO", via: "LINE", status: "Read", i: "landmark" }, { who: "Irrigation office", via: "Email", status: "Delivered", i: "sprout" }, { who: "142 households", via: "LINE + SMS", status: "87 opened", i: "users" }],
        publicShown: true });
    }
    save(); render();
    toast(over ? "Published as LAB-CONFIRMED. Alert sent to 4 groups." : "Published as LAB-CONFIRMED.");
  }
  SCREENS.lab = function (q) {
    const list = S.samples.slice().sort((a, b) => (a.state === 6 ? -1 : b.state === 6 ? 1 : a.id < b.id ? 1 : -1));
    const cur = sample(q.s || S.labSel) || list.find((x) => x.state === 6) || list[0];
    S.labSel = cur.id;
    const st = station(cur.station);
    const items = list.map((s) => `<button type="button" class="qitem ${s.id === cur.id ? "on" : ""}" data-go="#/lab?s=${s.id}"><span><b>${s.id}</b><small>${s.matrix}</small></span>${stateBadge(s)}</button>`).join("");
    const verified = cur.state === 8;
    let detail;
    if (cur.state < 0) {
      detail = `<div class="panel-b empty">${ic("flag-off", "big")}<p><b>Flagged.</b> ${esc(cur.flag || "")}</p><a class="btn secondary" href="#/trace?s=${cur.id}">${ic("link")}Custody record</a></div>`;
    } else if (!cur.results.length) {
      detail = `<div class="panel-b empty">${ic("hourglass", "big")}<p>No lab results yet · <b>${STATES[cur.state]}</b></p>${cur.screening ? `<p>${tag("SCREENING")} ${fmtV(cur.screening.value, cur.screening.unit)} ${cur.screening.unit}</p>` : ""}<a class="btn secondary" href="#/trace?s=${cur.id}">${ic("link")}Custody record</a></div>`;
    } else {
      const res = cur.results.map((r) => {
        const th = S.thresholds[r.param];
        const over = r.value !== null && r.value > th;
        const pct = r.value === null ? 2 : Math.min(100, (r.value / th) * 50);
        return `<tr><td><b>${r.param}</b> <span class="muted">${r.name}</span></td><td class="num ${over ? "over" : ""}">${r.value === null ? `&lt; ${r.lod}` : r.value.toFixed(r.value < 0.1 ? 3 : 2)}</td>
          <td class="barcell"><span class="bar"><i style="width:${pct}%;background:${over ? COLOR.high : COLOR.normal}"></i><em></em></span></td><td>${verified ? tag("LAB-CONFIRMED") : awaiting}</td></tr>`;
      }).join("");
      const qa = cur.qaqc.map((c) => `<span class="gchip ${c.ok ? "ok" : "bad"}" title="${esc(c.value)}">${ic(c.ok ? "check" : "x")}<span>${esc(c.check)}</span></span>`).join("");
      const ver = cur.events.find((e) => e.type === "Verified");
      detail = `<div class="panel-b">
        <div class="cmpchart"><canvas id="cmp"></canvas></div>
        <table class="restable"><thead><tr><th>Parameter</th><th>mg/L</th><th>vs threshold ${tip("The bar reaches the middle line at the demo threshold. Thresholds are illustrative.")}</th><th>Label</th></tr></thead><tbody>${res}</tbody></table>
        <div class="qa">${ic("shield-check")}<b>QA/QC</b>${qa}</div>
        <div class="actions">
          ${verified ? `<span class="okmark">${ic("badge-check")}Verified by ${esc(ver.actor)} · ${fmtDate(ver.t)} ${ver.t.slice(11)} · MFA</span><span class="spacer"></span><a class="btn secondary" href="#/trace?s=${cur.id}">${ic("link")}Trust record</a>`
          : `<button class="btn big" type="button" id="verify" ${cur.state === 6 ? "" : "disabled"}>${ic("badge-check")}Verify &amp; publish</button><span class="spacer"></span><button class="btn danger" type="button" id="reject" ${cur.state >= 4 ? "" : "disabled"}>${ic("x-circle")}Reject</button>`}
        </div></div>`;
    }
    return `
      <div class="topbar"><div class="tt"><h1>Lab results</h1>${sim}</div><span class="whoami">${ic("user-check")}Wichai · QA officer</span></div>
      <div class="lab-grid">
        <section class="panel"><div class="panel-h"><h2>${ic("inbox")}Queue</h2><span class="count-chip">${S.samples.filter((s) => s.state === 6).length} ready</span></div><div class="qlist">${items}</div></section>
        <section class="panel"><div class="panel-h"><div><h2>${cur.id}</h2><span class="muted">${st ? esc(st.name) : ""} · ${cur.matrix}</span></div>${stateBadge(cur)}</div>${detail}</section>
      </div>
      <dialog id="mfa" aria-labelledby="mfa-h"><form method="dialog">
        <div class="d-h">${ic("key-round", "big")}<h2 id="mfa-h">Confirm with MFA</h2><p class="muted">Publishes ${cur.id} as ${tag("LAB-CONFIRMED")}</p></div>
        <div class="d-b"><input id="mfa-code" class="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••" aria-label="Six-digit code"><p class="small muted">Demo: any 6 digits</p><p class="small badmark" id="mfa-err" hidden>Enter six digits.</p></div>
        <div class="d-f"><button class="btn secondary" value="cancel" type="submit">Cancel</button><button class="btn" id="mfa-ok" type="button">Verify &amp; publish</button></div></form></dialog>
      <dialog id="rej" aria-labelledby="rej-h"><form method="dialog">
        <div class="d-h"><h2 id="rej-h">Reject result</h2><p class="muted">Kept in quarantine. A re-sample is requested.</p></div>
        <div class="d-b"><label class="field">Reason<textarea id="rej-why" rows="3"></textarea></label><p class="small badmark" id="rej-err" hidden>Write a reason.</p></div>
        <div class="d-f"><button class="btn secondary" value="cancel" type="submit">Cancel</button><button class="btn danger" id="rej-ok" type="button">Reject</button></div></form></dialog>`;
  };
  SCREENS.lab.bind = function (root) {
    root.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => (location.hash = b.dataset.go)));
    const cur = sample(S.labSel);
    const As = cur.results.find((r) => r.param === "As");
    if (As && cur.screening) {
      const verified = cur.state === 8;
      chart(root.querySelector("#cmp"), {
        type: "bar",
        data: { labels: ["Screening (test kit)", `Lab (${cur.instrument})`], datasets: [{ data: [cur.screening.value, As.value], backgroundColor: ["rgba(200,50,30,0.25)", verified ? COLOR.high : "rgba(200,50,30,0.55)"], borderColor: COLOR.high, borderWidth: 1.5, borderRadius: 4, barThickness: 22 }] },
        options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, animation: { duration: 500 },
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `As ${c.raw.toFixed(3)} mg/L` } } },
          scales: { x: { min: 0, suggestedMax: 0.025, ticks: { callback: (v) => v.toFixed(3) }, grid: { color: "#E4EAE5" } }, y: { grid: { display: false } } } },
        plugins: [thresholdPlugin(S.thresholds.As, true)]
      });
    }
    const v = root.querySelector("#verify"), r = root.querySelector("#reject");
    if (v) v.addEventListener("click", () => root.querySelector("#mfa").showModal());
    if (r) r.addEventListener("click", () => root.querySelector("#rej").showModal());
    const ok = root.querySelector("#mfa-ok");
    if (ok) ok.addEventListener("click", () => {
      const code = root.querySelector("#mfa-code").value.trim();
      if (!/^\d{6}$/.test(code)) { root.querySelector("#mfa-err").hidden = false; return; }
      root.querySelector("#mfa").close();
      verifySample(cur);
    });
    const rok = root.querySelector("#rej-ok");
    if (rok) rok.addEventListener("click", () => {
      const why = root.querySelector("#rej-why").value.trim();
      if (!why) { root.querySelector("#rej-err").hidden = false; return; }
      root.querySelector("#rej").close();
      addEvent(cur, { t: "2026-12-13 10:05", type: "Flagged", actor: "Wichai", role: "QA officer (agency)", detail: `Rejected: ${why}. Re-sample requested.` });
      cur.state = -1; cur.flag = `Rejected: ${why}. Re-sample requested.`;
      const st = station(cur.station); st.label = "ESTIMATED RISK"; st.risk = "watch"; st.note = "Result rejected. Re-sample requested."; st.reading = "Estimated until re-sampled";
      save(); render(); toast("Rejected. Record kept in quarantine.");
    });
  };

  /* ---- traceability ---- */
  const EV_ICON = { Collected: "flask-conical", Sealed: "lock", "Handed over": "truck", Received: "package-check", "Results submitted": "file-check-2", Tested: "microscope", "QA/QC passed": "shield-check", Verified: "badge-check", Published: "megaphone", Flagged: "flag" };
  function chainCheck(s) {
    let prev = "0".repeat(64);
    return s.events.map((e) => { const exp = window.sha256(prev + eventCore(e)); const ok = exp === e.h; prev = e.h; return ok; });
  }
  function poleSVG(risk, label, stop) {
    const H = 330, top = 34, bot = H - 16, step = (bot - top) / 8;
    let out = `<svg width="196" height="${H}" viewBox="0 0 196 ${H}" role="img" aria-label="Flag at stage ${stop < 0 ? "flagged" : STATES[stop]}"><line x1="30" y1="6" x2="30" y2="${H - 4}" stroke="#14201C" stroke-width="3"/><circle cx="30" cy="6" r="4" fill="#14201C"/>`;
    STATES.forEach((n, i) => { const y = bot - i * step; out += `<line x1="24" y1="${y}" x2="36" y2="${y}" stroke="#9AA8A0" stroke-width="1.2"/><text x="104" y="${y + 4}" font-size="11.5" fill="${i <= stop ? "#14201C" : "#8A978F"}" font-weight="${i === stop ? 700 : 400}">${n}</text>`; });
    const c = COLOR[risk];
    const code = CODE[label];
    const fill = stop < 0 ? `fill="#fff" stroke="#C8321E" stroke-width="2"` : code === "LAB" ? `fill="${c}"` : code === "EST" ? `fill="#fff" stroke="${c}" stroke-width="2" stroke-dasharray="4 3"` : `fill="url(#h-${risk})" stroke="${c}" stroke-width="1.6"`;
    out += `<g id="flag" data-bot="${bot}" data-step="${step}" style="transform:translateY(${bot}px);transition:transform .32s cubic-bezier(.16,1,.3,1)"><polygon points="31,-24 94,-8 31,8" ${fill}/></g>`;
    return out + "</svg>";
  }
  function baseline(s) {
    const stop = s.state;
    const failAt = stop < 0 ? s.events.length - 1 : -1;
    return `<div class="baseline"><div class="track">${STATES.map((n, i) => {
      let cls = "";
      if (stop < 0) cls = i < failAt ? "done" : i === failAt ? "fail" : "";
      else cls = i < stop || stop === 8 ? "done" : i === stop ? "now" : "";
      return `<div class="stop ${cls}"><span class="dot"></span><span>${i === failAt && stop < 0 ? "Flagged" : n}</span></div>`;
    }).join("")}</div></div>`;
  }
  SCREENS.trace = function (q) {
    const cur = sample(q.s || S.traceSel) || sample(DEMO) || sample("SAI-S04-20261128-W-01") || S.samples[0];
    S.traceSel = cur.id;
    const st = station(cur.station);
    const pub = !!S.publicView;
    const checks = S.lastCheck && S.lastCheck.id === cur.id ? chainCheck(cur) : null;
    const broken = checks ? checks.indexOf(false) : -1;
    const label = cur.state === 8 ? "LAB-CONFIRMED" : cur.state < 0 ? "ESTIMATED RISK" : cur.screening ? "SCREENING" : "ESTIMATED RISK";
    const risk = cur.state === 8 ? (cur.results.some((x) => x.value !== null && x.value > S.thresholds[x.param]) ? "high" : "normal") : st.risk;
    const opts = S.samples.map((s) => `<option value="${s.id}" ${s.id === cur.id ? "selected" : ""}>${s.id}</option>`).join("");
    const who = (e) => (pub && /Field officer|courier|analyst|QA officer/i.test(e.role) ? esc(e.role) : `${esc(e.actor)} · ${esc(e.role)}`);
    const tl = cur.events.map((e, i) => `<li class="${checks && !checks[i] ? "broken" : ""}">
        <span class="tl-ic">${ic(EV_ICON[e.type] || "circle")}</span>
        <div class="tl-b"><div class="tl-h"><b>${esc(e.type)}</b><span class="muted">${fmtDate(e.t)} ${e.t.slice(11)}</span></div>
        <div class="tl-who">${who(e)}</div><div class="tl-d">${esc(pub ? e.detail.replace(/Pim|Somchai|Anan|Dr Kanya|Wichai/g, "staff") : e.detail)}</div></div>
        <span class="hashchip ${checks ? (checks[i] ? "ok" : "bad") : ""}" title="SHA-256 ${e.h}">${checks ? ic(checks[i] ? "check" : "x") : ic("hash")}${e.h.slice(0, 10)}</span></li>`).join("");
    const ver = cur.events.find((e) => e.type === "Verified");
    const tampered = cur.events.some((e) => e.orig);
    const banner = checks ? (broken < 0 ? `<div class="banner ok">${ic("shield-check")}Chain intact · ${checks.length}/${checks.length} hashes match</div>` : `<div class="banner bad">${ic("shield-alert")}Chain broken at event ${broken + 1}</div>`) : "";
    const trust = [
      ["fingerprint", "Authenticity", true, "Registered device FD-07"],
      ["target", "Accuracy", cur.qaqc.length > 0, cur.qaqc.length ? `QA/QC ${cur.qaqc.filter((c) => c.ok).length}/${cur.qaqc.length}` : "No QA/QC yet"],
      ["link-2", "Integrity", checks ? broken < 0 : null, checks ? (broken < 0 ? "Hash chain intact" : "Broken") : "Not checked"],
      ["git-branch", "Provenance", true, `${cur.station} → lab`],
      ["user-check", "Accountability", !!ver, ver ? `Verified by ${pub ? "QA officer" : ver.actor}` : "Not verified yet"],
      ["eye", "Transparency", true, `Shown as ${label}`],
      ["eye-off", "Privacy", true, pub ? "Names hidden" : "Names: agency only"]
    ].map(([i, n, ok, d]) => `<div class="ttile ${ok === true ? "ok" : ok === false ? "warn" : ""}" title="${esc(d)}">${ic(i)}<b>${n}</b><span>${esc(d)}</span></div>`).join("");
    return `
      <div class="topbar"><div class="tt"><h1 class="sr">Traceability</h1><label class="selwrap">${ic("search")}<select id="t-sel" aria-label="Sample">${opts}</select></label></div>
        <label class="toggle"><input type="checkbox" id="pubview" ${pub ? "checked" : ""}><span></span>Public view</label></div>
      <div class="trace-head">
        <div class="polebox">${poleSVG(risk, label, cur.state)}</div>
        <section class="panel"><div class="panel-b">
          <div class="sampleid">${cur.id}</div>
          <div class="idmeta">${pennant(risk, label, 26, 22)}${tag(label)}<span class="muted">${esc(st.name)} · ${cur.matrix}</span></div>
          ${baseline(cur)}
          ${cur.id === DEMO && cur.state >= 2 && cur.state < 6 ? `<button class="btn big" type="button" id="t-advance">${ic("truck")}Demo: courier, lab receipt, results</button>` : ""}
          <div class="ttiles">${trust}</div>
        </div></section>
      </div>
      <section class="panel"><div class="panel-h"><h2>${ic("list-ordered")}Custody ledger</h2>
          <div class="row-btns">${tampered ? `<button class="btn secondary small" type="button" id="restore">${ic("rotate-ccw")}Restore</button>` : `<button class="btn ghost small" type="button" id="tamper" ${cur.events.length > 1 ? "" : "disabled"}>${ic("bug")}Demo: tamper event 2</button>`}<button class="btn small" type="button" id="check">${ic("shield-check")}Check integrity</button></div></div>
        ${banner}
        <ol class="timeline">${tl}</ol></section>`;
  };
  SCREENS.trace.bind = function (root) {
    const cur = sample(S.traceSel);
    const flag = root.querySelector("#flag");
    if (flag) {
      const bot = +flag.dataset.bot, step = +flag.dataset.step, target = cur.state < 0 ? cur.events.length - 1 : cur.state;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let i = reduce ? target : 0;
      const go = () => { flag.style.transform = `translateY(${bot - i * step}px)`; if (i < target) { i++; setTimeout(go, 220); } };
      requestAnimationFrame(() => setTimeout(go, 100));
    }
    root.querySelector("#t-sel").addEventListener("change", (e) => { location.hash = "#/trace?s=" + e.target.value; });
    root.querySelector("#pubview").addEventListener("change", (e) => { S.publicView = e.target.checked; save(); render(true); });
    root.querySelector("#check").addEventListener("click", () => { S.lastCheck = { id: cur.id }; save(); render(true); });
    const ta = root.querySelector("#t-advance");
    if (ta) ta.addEventListener("click", () => { advanceDemo(cur); render(true); });
    const t = root.querySelector("#tamper");
    if (t) t.addEventListener("click", () => {
      const e = cur.events[1]; e.orig = e.detail;
      e.detail = e.detail.includes("°C") ? e.detail.replace(/[\d.]+ °C/, "2.0 °C") : e.detail + " (edited)";
      S.lastCheck = null; save(); render(true); toast("Event 2 edited in storage. Now check integrity.");
    });
    const r = root.querySelector("#restore");
    if (r) r.addEventListener("click", () => { cur.events.forEach((e) => { if (e.orig) { e.detail = e.orig; delete e.orig; } }); S.lastCheck = { id: cur.id }; save(); render(true); toast("Restored from the ledger copy."); });
  };

  /* ---- alerts ---- */
  const ACTIONS = {
    "high-LAB": [
      ["hospital", "Health office", ["Drinking-water advisory for 2 villages", "Test ~20 household wells"]],
      ["landmark", "Local government", ["Post Thai notice and LINE message", "Provide drinking water"]],
      ["sprout", "Agriculture", ["Stop intake KI-2 for raw vegetables"]],
      ["building-2", "Environmental agency", ["Re-sample KOK-S03 within 7 days", "Extra sampling KOK-S02, KOK-S04", "Share with upstream partner"]]
    ],
    "high-SCR": [["building-2", "Environmental agency", ["Lab confirmation requested", "Do not publish a concentration yet"]]],
    "watch-PRX": [["users", "Field team", ["Extra sampling SAI-S01, SAI-S02 within 48 h"]], ["building-2", "Environmental agency", ["Check upstream rainfall and works"]]]
  };
  function villagePhone(a) {
    const confirmed = a && a.publicShown;
    const pending = !confirmed && sample(DEMO);
    const th = confirmed
      ? { cls: "high", head: "เฝ้าระวังสูง", sub: "ยืนยันผลโดยห้องปฏิบัติการ", label: "LAB-CONFIRMED", risk: "high", todo: [["ban", "งดดื่มน้ำจากแม่น้ำกก"], ["sprout", "งดใช้น้ำจุด KI-2 รดผักกินสด"], ["cup-soda", "ใช้น้ำดื่มที่ อบต. จัดให้"]] }
      : pending
        ? { cls: "watch", head: "รอผลยืนยัน", sub: "ยังไม่มีผลจากห้องปฏิบัติการ", label: "ESTIMATED RISK", risk: "watch", todo: [["check", "ใช้น้ำได้ตามปกติ"], ["megaphone", "ติดตามประกาศผู้ใหญ่บ้าน"]] }
        : { cls: "normal", head: "ปกติ", sub: "ผลล่าสุดต่ำกว่าค่าเฝ้าระวัง", label: "LAB-CONFIRMED", risk: "normal", todo: [["check", "ใช้น้ำได้ตามปกติ"]] };
    return `<div class="phone village" aria-label="Public village page in Thai"><div class="screen thai">
      <div class="status"><span>10:05</span><span>4G</span></div>
      <div class="apph">${ic("home")}<b>บ้านผาคำ</b><span class="sim-th">ข้อมูลจำลอง</span></div>
      <div class="body">
        <div class="status-big ${th.cls}">${pennant(th.risk, th.label, 64, 76)}<div><b>${th.head}</b><span>${th.sub}</span>${tag(th.label)}</div></div>
        <div class="todo-th">${th.todo.map(([i, x]) => `<div>${ic(i)}<span>${x}</span></div>`).join("")}</div>
        <div class="next-th">${ic("calendar-clock")}<span>ตรวจครั้งถัดไป <b>19 ธ.ค. 2569</b></span></div>
        <button class="btn secondary" type="button">${ic("message-circle-warning")}แจ้งสิ่งผิดปกติ</button>
      </div></div></div>`;
  }
  SCREENS.alerts = function (q) {
    const list = S.alerts.slice().sort((a, b) => (a.time < b.time ? 1 : -1));
    const cur = S.alerts.find((a) => a.id === (q.a || S.alertSel)) || list[0];
    S.alertSel = cur.id;
    const acts = ACTIONS[`${cur.risk}-${CODE[cur.label]}`] || [];
    const items = list.map((a) => `<button type="button" class="alertitem" aria-current="${a.id === cur.id}" data-a="${a.id}">${pennant(a.risk, a.label, 26, 22)}<span><b>${esc(a.title)}</b><small>${fmtDate(a.time)} ${a.time.slice(11)}</small></span>${tag(a.label)}</button>`).join("");
    const todo = acts.map(([i, role, xs]) => `<div class="actgroup"><div class="role">${ic(i)}${esc(role)}</div>${xs.map((x, k) => { const key = `${cur.id}-${role}-${k}`; return `<label class="check"><input type="checkbox" data-done="${esc(key)}" ${S.done[key] ? "checked" : ""}><span>${esc(x)}</span></label>`; }).join("")}</div>`).join("");
    const recips = cur.recipients.map((r) => `<div class="rchip">${ic(r.i || "user")}<span><b>${esc(r.who)}</b><small>${esc(r.via)}</small></span><em class="${/Read|opened/.test(r.status) ? "ok" : ""}">${esc(r.status)}</em></div>`).join("");
    const notice = cur.publicShown ? "ประกาศ: ผลตรวจยืนยันจากห้องปฏิบัติการพบสารหนูในแม่น้ำกกบริเวณบ้านผาคำสูงกว่าค่าเฝ้าระวัง ขอให้งดดื่มน้ำจากแม่น้ำและงดใช้รดผักที่กินสดจนกว่าจะมีประกาศใหม่ จะตรวจซ้ำภายใน 7 วัน (ข้อมูลจำลอง)" : "";
    const reports = S.reports.map((r) => `<div class="report">${ic(r.photo ? "image" : "message-square")}<div><b>${esc(r.text)}</b><small>${fmtDate(r.time)} · ${esc(r.where)}</small>${r.status === "unverified" ? `<span class="tag UNV">UNVERIFIED</span> <button class="btn ghost small" type="button" data-check="${r.id}">${ic("user-plus")}Assign check</button>` : `<small class="okmark">${ic("check")}${esc(r.status)}</small>`}</div></div>`).join("");
    return `
      <div class="topbar"><div class="tt"><h1>Alerts</h1>${sim}</div></div>
      <div class="alerts-grid">
        <div class="stack">
          <section class="panel"><div class="panel-h"><h2>${ic("bell")}Alerts</h2><span class="count-chip">${list.length}</span></div><div class="alertlist">${items}</div></section>
          <section class="panel"><div class="panel-h"><h2>${ic("message-square")}Resident reports</h2></div><div class="panel-b reports">${reports}</div></section>
        </div>
        <section class="panel"><div class="panel-h"><div class="vt">${pennant(cur.risk, cur.label, 30, 26)}<h2>${esc(cur.title)}</h2></div>${tag(cur.label)}</div>
          <div class="panel-b stack">
            <p class="lead">${esc(cur.summary)}</p>
            <div><h3>${ic("send")}Sent to</h3><div class="rchips">${recips}</div></div>
            <div><h3>${ic("list-todo")}Suggested actions</h3><div class="acts">${todo || '<p class="muted">None</p>'}</div></div>
            ${notice ? `<details class="notice"><summary>${ic("file-text")}Thai notice for the village</summary><p class="thai">${notice}</p><button class="btn secondary small" type="button" id="copy">${ic("copy")}Copy</button></details>` : `<p class="muted small">${ic("lock")} Internal only. Not shown to residents.</p>`}
          </div></section>
        <div>${villagePhone(S.alerts.find((a) => a.id === "A-120"))}<p class="phonecap">${ic("smartphone")}What residents see</p></div>
      </div>`;
  };
  SCREENS.alerts.bind = function (root) {
    root.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => { location.hash = "#/alerts?a=" + b.dataset.a; }));
    root.querySelectorAll("[data-done]").forEach((c) => c.addEventListener("change", () => { S.done[c.dataset.done] = c.checked; save(); }));
    root.querySelectorAll("[data-check]").forEach((b) => b.addEventListener("click", () => {
      const r = S.reports.find((x) => x.id === b.dataset.check); r.status = "check assigned to Somchai"; save(); render(true); toast("Field check assigned.");
    }));
    const c = root.querySelector("#copy");
    if (c) c.addEventListener("click", () => { const t = root.querySelector(".notice p").textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Notice copied."), () => toast("Select the text to copy it.")); });
  };

  /* ---------------- guided demo ---------------- */
  const TOUR = [
    { route: "#/dashboard", title: "KOK-S03 looks normal", text: "Its last lab result is below the threshold.", target: '[data-st-row="KOK-S03"]', done: () => false },
    { route: "#/register?st=KOK-S03", title: "Register a sample", text: "Take a photo, then save.", target: "#photo, #save", act: () => { if (!sample(DEMO)) { R = R || regDefaults("KOK-S03"); R.photo = true; saveSample(); } }, done: () => !!sample(DEMO) },
    { route: "#/register", title: "Sync from the field", text: "Signal is back. Sync the record.", target: "#sync", act: () => { if (R && R.created && !R.synced) syncSample(); }, done: () => !!(R && R.synced) },
    { route: "#/map?st=KOK-S03", title: "Screening only", text: "Hatched red flag: high, not yet confirmed.", target: ".pin.sel", done: () => false },
    { route: `#/trace?s=${DEMO}`, title: "Courier and lab", text: "Add custody steps and lab results.", target: "#t-advance", act: () => { const s = sample(DEMO); if (s && s.state < 6) { advanceDemo(s); render(true); } }, done: () => { const s = sample(DEMO); return !!s && s.state >= 6; } },
    { route: `#/lab?s=${DEMO}`, title: "Verify the result", text: "QA officer signs with a 6-digit code.", target: "#verify", act: () => { const s = sample(DEMO); if (s && s.state === 6) verifySample(s); }, done: () => { const s = sample(DEMO); return !!s && s.state === 8; } },
    { route: "#/alerts?a=A-120", title: "Alert sent", text: "Agencies act. Residents see it in Thai.", target: ".phone.village", done: () => false },
    { route: `#/trace?s=${DEMO}`, title: "Check integrity", text: "Recompute every hash in the ledger.", target: "#check", act: () => { S.lastCheck = { id: DEMO }; save(); render(true); }, done: () => !!(S.lastCheck && S.lastCheck.id === DEMO) }
  ];
  function renderTour() {
    const bar = document.getElementById("tour");
    document.querySelectorAll(".tour-target").forEach((el) => el.classList.remove("tour-target"));
    if (!S.tourOpen) { bar.hidden = true; document.body.classList.remove("has-tour"); return; }
    bar.hidden = false; document.body.classList.add("has-tour");
    const i = Math.min(S.tour, TOUR.length - 1), st = TOUR[i];
    const dots = TOUR.map((t, k) => `<button type="button" class="tdot ${k < i ? "past" : k === i ? "cur" : ""}" data-step="${k}" aria-label="Step ${k + 1}: ${esc(t.title)}"></button>`).join("");
    const doneNow = st.done();
    bar.innerHTML = `<div class="tour-l"><span class="tour-n">${i + 1}<small>/${TOUR.length}</small></span><div><b>${esc(st.title)}</b><span>${esc(st.text)}</span></div></div>
      <div class="tdots">${dots}</div>
      <div class="tour-r">
        <button type="button" class="btn ghost small" id="tback" ${i === 0 ? "disabled" : ""} aria-label="Previous step">${ic("chevron-left")}</button>
        ${st.act && !doneNow ? `<button type="button" class="btn secondary small" id="tdo">${ic("wand-2")}Do it</button>` : ""}
        <button type="button" class="btn small" id="tnext">${i === TOUR.length - 1 ? "Finish" : "Next"}${ic("chevron-right")}</button>
        <button type="button" class="btn ghost small" id="tclose" aria-label="Hide guide">${ic("x")}</button></div>`;
    const here = location.hash.split("?")[0] === st.route.split("?")[0];
    if (here && !doneNow) document.querySelectorAll(st.target).forEach((el) => el.classList.add("tour-target"));
    const go = (k) => { S.tour = Math.max(0, Math.min(TOUR.length - 1, k)); save(); if (location.hash === TOUR[S.tour].route) render(true); else location.hash = TOUR[S.tour].route; };
    bar.querySelector("#tback").onclick = () => go(i - 1);
    bar.querySelector("#tnext").onclick = () => { if (i === TOUR.length - 1) { S.tourOpen = false; save(); render(true); toast("Demo complete."); } else go(i + 1); };
    bar.querySelector("#tclose").onclick = () => { S.tourOpen = false; save(); render(true); };
    const d = bar.querySelector("#tdo"); if (d) d.onclick = () => { if (!here) location.hash = st.route; setTimeout(() => { st.act(); renderTour(); }, here ? 0 : 150); };
    bar.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => go(+b.dataset.step)));
    icons(bar);
  }

  /* ---------------- router ---------------- */
  const NAV = [
    ["dashboard", "Overview", "layout-dashboard"], ["map", "Risk map", "map"], ["register", "Register", "smartphone"],
    ["lab", "Lab results", "flask-conical"], ["trace", "Traceability", "link"], ["alerts", "Alerts", "bell"]
  ];
  function parse() {
    const h = location.hash.replace(/^#\/?/, "");
    const [name, qs] = h.split("?");
    const q = {}; (qs || "").split("&").filter(Boolean).forEach((p) => { const [k, v] = p.split("="); q[k] = decodeURIComponent(v || ""); });
    return { name: SCREENS[name] ? name : "dashboard", q };
  }
  function icons(root) { if (window.lucide) window.lucide.createIcons({ attrs: { "stroke-width": 1.8 }, nameAttr: "data-lucide", root: root || document }); }
  function renderNav(active) {
    const ready = S.samples.filter((s) => s.state === 6).length;
    const highAlerts = S.alerts.filter((a) => a.risk === "high").length;
    document.getElementById("nav").innerHTML = NAV.map(([k, t, i]) => {
      const count = k === "lab" && ready ? `<span class="count">${ready}</span>` : k === "alerts" && highAlerts ? `<span class="count">${highAlerts}</span>` : "";
      return `<a href="#/${k}" ${k === active ? 'aria-current="page"' : ""}>${ic(i)}<span>${t}</span>${count}</a>`;
    }).join("");
    document.getElementById("railLegend").innerHTML = `
      <div class="row">${pennant("light", "LAB-CONFIRMED", 18, 15, "#D3E2DA")}Lab-confirmed</div>
      <div class="row">${pennant("light", "SCREENING", 18, 15, "#D3E2DA")}Screening / sensor</div>
      <div class="row">${pennant("light", "ESTIMATED RISK", 18, 15, "#D3E2DA")}Estimated</div>
      <div class="row ckey"><span><i style="background:${COLOR.high}"></i>High</span><span><i style="background:${COLOR.watch}"></i>Watch</span><span><i style="background:${COLOR.normal}"></i>Normal</span></div>
      <div class="sim"><b>SIMULATED DATA</b></div>
      <div class="railbtns">${S.tourOpen ? "" : `<button class="reset" type="button" id="tourOpen">${ic("play")}Demo guide</button>`}<button class="reset" type="button" id="reset">${ic("rotate-ccw")}Reset</button></div>`;
    document.getElementById("reset").onclick = () => { localStorage.removeItem(STORE); R = null; load(); S.tour = 0; S.tourOpen = true; if (location.hash === "#/dashboard") render(); else location.hash = "#/dashboard"; toast("Demo reset."); };
    const to = document.getElementById("tourOpen"); if (to) to.onclick = () => { S.tourOpen = true; save(); render(true); };
  }
  function cleanup() {
    live.maps.forEach((m) => m.remove()); live.maps = [];
    live.charts.forEach((c) => c.destroy()); live.charts = [];
  }
  function render(keepScroll) {
    const { name, q } = parse();
    const view = document.getElementById("view");
    const y = window.scrollY;
    cleanup();
    view.innerHTML = SCREENS[name](q);
    renderNav(name);
    icons();
    if (SCREENS[name].bind) SCREENS[name].bind(view);
    document.title = `${NAV.find((n) => n[0] === name)[1]} · Kok–Sai River Watch`;
    save();
    renderTour();
    if (keepScroll) window.scrollTo(0, y);
  }
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  load();
  render();
})();
