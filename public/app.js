const POLL_INTERVAL = 2000;

const CATEGORY_LABELS = {
  1: 'טילים / רקטות', 2: 'איום לא שגרתי', 3: 'רעידת אדמה',
  4: 'צונאמי', 5: 'חדירת כלי טיס', 6: 'חומרים מסוכנים',
  10: 'התרעה', 13: 'התרעה',
};

// ===================== Map Setup =====================
const map = L.map('map', {
  center: [31.5, 35.0], zoom: 8, zoomControl: true, attributionControl: true,
});
L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
  maxZoom: 18,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);
map.attributionControl.setPrefix('');

// ===================== State =====================
let allAlerts = [];
let seenAlertKeys = new Set();
let isFirstLoad = true;
let currentTab = 'live';

// Live tab state
const liveMarkers = new Map();
const livePolygons = [];
let filterMinutes = 30;

// History tab state
let selectedHours = new Set([0]);
const histMarkers = new Map();

// Reports tab state
let predictions = [];
const reportMarkers = [];

// ===================== Tab Switching =====================
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    if (tab === currentTab) return;
    currentTab = tab;
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById(`tab-${tab}`).classList.add('active');

    clearAllLayers();
    document.body.classList.toggle('reports-mode', tab === 'reports');
    if (tab === 'reports') map.invalidateSize();
    if (tab === 'live') renderLive();
    else if (tab === 'history') renderHistory();
    else if (tab === 'reports') loadReports();
  });
});

function clearAllLayers() {
  for (const [, e] of liveMarkers) { map.removeLayer(e.marker); map.removeLayer(e.circle); }
  liveMarkers.clear();
  for (const p of livePolygons) map.removeLayer(p);
  livePolygons.length = 0;
  for (const [, e] of histMarkers) { map.removeLayer(e.marker); map.removeLayer(e.circle); }
  histMarkers.clear();
  for (const m of reportMarkers) map.removeLayer(m);
  reportMarkers.length = 0;
}

// ===================== Clock =====================
function updateClock() {
  document.getElementById('clock').textContent = new Date().toLocaleTimeString('he-IL', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}
setInterval(updateClock, 1000);
updateClock();

// ===================== Helpers =====================
function formatAgo(ms) {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec} שנ'`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} דק'`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} שע'` : `${h} שע' ${m} דק'`;
}

function formatMinutesLabel(min) {
  if (min < 60) return `${min} דקות`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} שעות` : `${h} שע' ${m} דק'`;
}

function getHourBucket(time) {
  const now = new Date();
  const nowHourStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours()).getTime();
  const alertDate = new Date(time);
  const alertHourStart = new Date(alertDate.getFullYear(), alertDate.getMonth(), alertDate.getDate(), alertDate.getHours()).getTime();
  const bucket = Math.round((nowHourStart - alertHourStart) / 3_600_000);
  return Math.min(Math.max(bucket, 0), 11);
}

function getHourRangeLabel(i) {
  const ch = new Date().getHours();
  const start = ((ch - i) % 24 + 24) % 24;
  const end = ((ch - i + 1) % 24 + 24) % 24;
  return `${String(start).padStart(2, '0')}:00–${String(end).padStart(2, '0')}:00`;
}

function getHourShortLabel(i) {
  const ch = new Date().getHours();
  const h = ((ch - i) % 24 + 24) % 24;
  return `${String(h).padStart(2, '0')}:00`;
}

const FRESH_THRESHOLD = 5 * 60_000;
const COLOR_RED = '#d32f2f';
const COLOR_GREEN = '#4caf50';

function createAlertMarker(coords, color, opacity, isFresh) {
  const cls = isFresh ? 'alert-marker' : 'alert-marker alert-marker-fading';
  const html = isFresh
    ? `<div class="alert-marker-ring" style="border-color:${color}55"></div>
       <div class="alert-marker-inner" style="background:${color};box-shadow:0 0 20px ${color}99;opacity:${opacity}"></div>`
    : `<div class="alert-marker-inner" style="background:${color};box-shadow:0 0 8px ${color}66;border-color:${color}99;opacity:${opacity}"></div>`;
  return L.marker(coords, {
    icon: L.divIcon({ className: cls, html, iconSize: [0, 0], iconAnchor: [0, 0] }),
  });
}

function flyToArea(areaName) {
  const coords = getAreaCoords(areaName);
  if (coords) map.flyTo(coords, 12, { duration: 1 });
}

function flyToRegion(regionName) {
  const def = getRegionDef(regionName);
  if (def) map.flyTo(def.center, 10, { duration: 1 });
}

// =====================================================================
//  TAB 1: LIVE  (slider + individual cards)
// =====================================================================
const slider = document.getElementById('time-slider');
const sliderLabel = document.getElementById('slider-value');

let renderTimer = null;
function onSliderChange() {
  filterMinutes = parseInt(slider.value);
  sliderLabel.textContent = formatMinutesLabel(filterMinutes);
  if (currentTab === 'live') {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(renderLive, 120);
  }
}
slider.addEventListener('input', onSliderChange);
onSliderChange();

function getLiveAlerts() {
  const cutoff = Date.now() - filterMinutes * 60_000;
  return allAlerts.filter(a => a.time >= cutoff);
}

function clearLiveLayer() {
  for (const [, e] of liveMarkers) { map.removeLayer(e.marker); map.removeLayer(e.circle); }
  liveMarkers.clear();
  for (const p of livePolygons) map.removeLayer(p);
  livePolygons.length = 0;
}

function renderLive() {
  clearLiveLayer();
  if (currentTab !== 'live') return;

  const visible = getLiveAlerts();
  const now = Date.now();
  const maxAge = filterMinutes * 60_000;

  // Build region polygons from filtered data only
  const regionMap = {};
  for (const alert of visible) {
    const region = getAlertRegion(alert.area);
    if (!regionMap[region]) regionMap[region] = { count: 0, areas: new Set(), coords: [] };
    regionMap[region].count++;
    regionMap[region].areas.add(alert.area);
  }
  for (const data of Object.values(regionMap)) {
    const seen = new Set();
    for (const areaName of data.areas) {
      const c = getAreaCoords(areaName);
      if (!c) continue;
      const key = `${c[0].toFixed(4)},${c[1].toFixed(4)}`;
      if (!seen.has(key)) { seen.add(key); data.coords.push(c); }
    }
  }
  const maxRegionCount = Math.max(...Object.values(regionMap).map(d => d.count), 1);

  for (const [regionName, data] of Object.entries(regionMap)) {
    const countFrac = data.count / maxRegionCount;
    const fillOpacity = Math.max(0.06, countFrac * 0.4);
    const polyStyle = {
      color: '#e6b800', weight: 2, opacity: Math.max(0.3, countFrac * 0.8),
      fillColor: '#e6b800', fillOpacity,
    };

    if (data.coords.length >= 3) {
      const hull = convexHull(data.coords);
      const padded = padHull(hull, 0.02);
      const latLngs = padded.map(p => L.latLng(p[0], p[1]));
      const poly = L.polygon(latLngs, polyStyle).addTo(map);
      poly.bindPopup(`<div class="popup-title" style="color:#b8960a">${regionName}</div>
        <div class="popup-detail">${data.count} התרעות | ${data.areas.size} אזורים</div>`);
      livePolygons.push(poly);
    } else if (data.coords.length > 0) {
      const circ = L.circle(data.coords[0], { ...polyStyle, radius: 4000 }).addTo(map);
      livePolygons.push(circ);
    }
  }

  // Individual markers on top of polygons
  for (const alert of visible) {
    const coords = getAreaCoords(alert.area);
    if (!coords) continue;
    const age = now - alert.time;
    const isFresh = age <= FRESH_THRESHOLD;
    const color = isFresh ? COLOR_RED : COLOR_GREEN;
    const ageFrac = Math.min(age / maxAge, 1);
    const opacity = isFresh ? 1 : Math.max(0.05, 1 - ageFrac);

    const marker = createAlertMarker(coords, color, opacity, isFresh);
    marker.addTo(map);
    marker.bindPopup(`
      <div class="popup-title">${alert.area}</div>
      <div class="popup-detail">${alert.title || CATEGORY_LABELS[alert.cat] || 'התרעה'}</div>
      <div class="popup-detail">${new Date(alert.time).toLocaleTimeString('he-IL')} (לפני ${formatAgo(age)})</div>
    `);
    const cOp = isFresh ? 0.12 : Math.max(0.02, 0.12 * (1 - ageFrac));
    const circle = L.circle(coords, {
      radius: 3000, color, fillColor: color, fillOpacity: cOp,
      weight: 1, opacity: isFresh ? 0.4 : Math.max(0.03, 0.3 * (1 - ageFrac)),
    }).addTo(map);
    liveMarkers.set(`${alert.area}|${alert.time}`, { marker, circle });
  }

  updateLivePanel(visible);
}

function updateLivePanel(visible) {
  const countEl = document.getElementById('live-count');
  const listEl = document.getElementById('alert-list');
  const statsEl = document.getElementById('live-filter-stats');

  countEl.textContent = visible.length;
  countEl.className = visible.length > 0 ? 'badge' : 'badge zero';
  const uniqueAreas = new Set(visible.map(a => a.area)).size;
  statsEl.textContent = `${visible.length} התרעות • ${uniqueAreas} אזורים`;

  if (visible.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><div class="icon">✅</div><p>אין התרעות בטווח הנבחר<br/>המערכת מאזינה</p></div>';
    return;
  }

  const now = Date.now();
  const maxAge = filterMinutes * 60_000;
  listEl.innerHTML = visible.map(h => {
    const age = now - h.time;
    const isFresh = age <= FRESH_THRESHOLD;
    const ageFrac = Math.min(age / maxAge, 1);
    const cardOp = isFresh ? 1 : Math.max(0.15, 1 - ageFrac * 0.85);
    const timeStr = new Date(h.time).toLocaleTimeString('he-IL');
    const catLabel = CATEGORY_LABELS[h.cat] || 'התרעה';
    const escaped = h.area.replace(/'/g, "\\'");
    const areaColor = isFresh ? '#ff6b6b' : '#44cc77';
    return `
      <div class="alert-card${isFresh ? '' : ' fading'}" style="opacity:${cardOp}" onclick="flyToArea('${escaped}')">
        <div class="alert-area" style="color:${areaColor}">${h.area}</div>
        <div class="alert-meta">
          <span class="alert-cat">${catLabel}</span>
          <span class="alert-time">${timeStr} (${formatAgo(age)})</span>
        </div>
      </div>`;
  }).join('');
}

// =====================================================================
//  TAB 2: HISTORY REGION  (hour checkboxes + region grouping)
// =====================================================================
function buildHourCheckboxes() {
  const container = document.getElementById('hour-checkboxes');
  container.innerHTML = Array.from({ length: 12 }, (_, i) => {
    const label = getHourRangeLabel(i);
    return `<label class="hour-check"><input type="checkbox" value="${i}" ${i === 0 ? 'checked' : ''} />
     <span class="hour-label">${label}</span><span class="hour-count" id="hcount-${i}">0</span></label>`;
  }).join('');
  container.addEventListener('change', onHourFilterChange);
}

function onHourFilterChange() {
  selectedHours.clear();
  document.querySelectorAll('#hour-checkboxes input:checked').forEach(cb => selectedHours.add(parseInt(cb.value)));
  if (currentTab === 'history') renderHistory();
}

document.getElementById('hour-select-all').addEventListener('click', () => {
  document.querySelectorAll('#hour-checkboxes input').forEach(cb => cb.checked = true);
  onHourFilterChange();
});
document.getElementById('hour-clear-all').addEventListener('click', () => {
  document.querySelectorAll('#hour-checkboxes input').forEach(cb => cb.checked = false);
  onHourFilterChange();
});

buildHourCheckboxes();

function updateHourCounts() {
  const counts = new Array(12).fill(0);
  for (const a of allAlerts) { const b = getHourBucket(a.time); if (b < 12) counts[b]++; }
  for (let i = 0; i < 12; i++) {
    const el = document.getElementById(`hcount-${i}`);
    if (el) el.textContent = counts[i].toLocaleString();
  }
}

function getHistoryAlerts() {
  if (selectedHours.size === 0) return [];
  return allAlerts.filter(a => selectedHours.has(getHourBucket(a.time)));
}

function convexHull(points) {
  if (points.length < 3) return points.slice();
  points = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of points) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  const upper = [];
  for (let i = points.length - 1; i >= 0; i--) { const p = points[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}

function padHull(hull, padDeg) {
  if (hull.length < 3) return hull;
  let cx = 0, cy = 0;
  for (const p of hull) { cx += p[0]; cy += p[1]; }
  cx /= hull.length; cy /= hull.length;
  return hull.map(p => {
    const dx = p[0] - cx, dy = p[1] - cy;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    return [p[0] + (dx / len) * padDeg, p[1] + (dy / len) * padDeg];
  });
}

function renderHistory() {
  for (const [, e] of histMarkers) {
    map.removeLayer(e.marker);
    if (e.polygon) map.removeLayer(e.polygon);
    if (e.circle) map.removeLayer(e.circle);
  }
  histMarkers.clear();
  if (currentTab !== 'history') return;

  const visible = getHistoryAlerts();

  const regionMap = {};
  for (const a of visible) {
    const region = getAlertRegion(a.area);
    if (!regionMap[region]) regionMap[region] = { count: 0, areas: new Set(), latest: 0, coords: [] };
    regionMap[region].count++;
    regionMap[region].areas.add(a.area);
    if (a.time > regionMap[region].latest) regionMap[region].latest = a.time;
  }

  // collect unique coordinates per region
  for (const data of Object.values(regionMap)) {
    const seen = new Set();
    for (const areaName of data.areas) {
      const c = getAreaCoords(areaName);
      if (!c) continue;
      const key = `${c[0].toFixed(4)},${c[1].toFixed(4)}`;
      if (!seen.has(key)) { seen.add(key); data.coords.push(c); }
    }
  }

  const maxCount = Math.max(...Object.values(regionMap).map(d => d.count), 1);
  const POLY_COLOR = '#e6b800';

  for (const [regionName, data] of Object.entries(regionMap)) {
    const def = getRegionDef(regionName);
    const countFrac = data.count / maxCount;
    const fillOpacity = Math.max(0.08, countFrac * 0.45);
    let polygon = null;

    const polyStyle = {
      color: POLY_COLOR, weight: 2.5, opacity: Math.max(0.4, countFrac),
      fillColor: POLY_COLOR, fillOpacity: fillOpacity,
    };

    if (data.coords.length >= 3) {
      const hull = convexHull(data.coords);
      const padded = padHull(hull, 0.025);
      const latLngs = padded.map(p => L.latLng(p[0], p[1]));
      polygon = L.polygon(latLngs, polyStyle).addTo(map);
    } else if (data.coords.length > 0) {
      polygon = L.circle(data.coords[0], { ...polyStyle, radius: 5000 }).addTo(map);
    }

    let center = def.center;
    if (data.coords.length > 0) {
      let lat = 0, lng = 0;
      for (const c of data.coords) { lat += c[0]; lng += c[1]; }
      center = [lat / data.coords.length, lng / data.coords.length];
    }

    const marker = L.marker(center, {
      icon: L.divIcon({
        className: 'region-label',
        html: `<span class="region-label-text">${data.count}</span>`,
        iconSize: [0, 0], iconAnchor: [0, 0],
      }),
    }).addTo(map);

    const popup = `
      <div class="popup-title" style="color:#b8960a">${regionName}</div>
      <div class="popup-detail">${data.count} התרעות | ${data.areas.size} אזורים</div>
      <div class="popup-detail">אחרון: ${new Date(data.latest).toLocaleTimeString('he-IL')}</div>
    `;
    marker.bindPopup(popup);
    if (polygon) polygon.bindPopup(popup);
    histMarkers.set(regionName, { marker, polygon, circle: null });
  }

  updateRegionSummary(visible, regionMap);
}

function updateRegionSummary(visible, regionMap) {
  const el = document.getElementById('region-summary');
  const countEl = document.getElementById('history-count');
  const statsEl = document.getElementById('hist-filter-stats');

  countEl.textContent = visible.length.toLocaleString();
  countEl.className = visible.length > 0 ? 'badge' : 'badge zero';
  const regions = Object.keys(regionMap);
  statsEl.textContent = `${visible.length.toLocaleString()} התרעות • ${regions.length} אזורים`;

  if (visible.length === 0) {
    el.innerHTML = '<div class="empty-state"><div class="icon">✅</div><p>אין התרעות בשעות הנבחרות</p></div>';
    return;
  }

  const sorted = Object.entries(regionMap).sort((a, b) => b[1].count - a[1].count);
  const maxSummary = sorted[0][1].count;

  el.innerHTML = `
    <div class="summary-header"><span>🏙️ ${sorted.length} אזורים | ${visible.length.toLocaleString()} התרעות</span></div>
    <div class="summary-list">
      ${sorted.map(([name, data]) => {
        const pct = Math.round((data.count / maxSummary) * 100);
        const opacity = Math.max(0.3, data.count / maxSummary);
        const escaped = name.replace(/'/g, "\\'");
        return `
          <div class="summary-row" onclick="flyToRegion('${escaped}')">
            <span class="summary-dot" style="background:#e6b800;opacity:${opacity}"></span>
            <span class="summary-area">${name}</span>
            <div class="summary-bar-bg"><div class="summary-bar-fill" style="width:${pct}%;background:#e6b800;opacity:${opacity}"></div></div>
            <span class="summary-count" style="color:#b8960a">${data.count}</span>
          </div>`;
      }).join('')}
    </div>`;
}

// =====================================================================
//  TAB 3: REPORTS  (stats, matrix, predictions)
// =====================================================================
async function loadReports() {
  renderReportKpis();
  renderHourlyChart();
  renderTopRegions();
  renderAreaHourMatrix();
  renderPlaceHourMatrix();
  await loadPredictions();
}

function renderReportKpis() {
  const el = document.getElementById('report-kpis');
  const now = Date.now();
  const h1 = allAlerts.filter(a => now - a.time < 3_600_000).length;
  const h12 = allAlerts.length;
  const uniqueAreas = new Set(allAlerts.map(a => a.area)).size;
  const uniqueRegions = new Set(allAlerts.map(a => getAlertRegion(a.area))).size;

  el.innerHTML = `
    <div class="kpi"><div class="kpi-val">${h1.toLocaleString()}</div><div class="kpi-label">שעה אחרונה</div></div>
    <div class="kpi"><div class="kpi-val">${h12.toLocaleString()}</div><div class="kpi-label">12 שעות</div></div>
    <div class="kpi"><div class="kpi-val">${uniqueAreas}</div><div class="kpi-label">אזורים</div></div>
    <div class="kpi"><div class="kpi-val">${uniqueRegions}</div><div class="kpi-label">מחוזות</div></div>`;
}

function renderHourlyChart() {
  const el = document.getElementById('report-hourly-chart');
  const counts = new Array(12).fill(0);
  for (const a of allAlerts) { const b = getHourBucket(a.time); if (b < 12) counts[b]++; }
  const maxC = Math.max(...counts, 1);

  const W = 520, H = 140, padL = 40, padR = 10, padT = 20, padB = 32;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const step = plotW / 11;

  const points = counts.map((c, i) => {
    const x = padL + i * step;
    const y = padT + plotH - (c / maxC) * plotH;
    return { x, y, c, i };
  });

  const polyline = points.map(p => `${p.x},${p.y}`).join(' ');
  const area = `${padL},${padT + plotH} ${polyline} ${padL + 11 * step},${padT + plotH}`;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(f => {
    const y = padT + plotH - f * plotH;
    const val = Math.round(f * maxC);
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#eee" stroke-width="1"/>
            <text x="${padL - 4}" y="${y + 3}" text-anchor="end" fill="#bbb" font-size="8">${val}</text>`;
  }).join('');

  const labels = points.map(p =>
    `<text x="${p.x}" y="${H - 4}" text-anchor="middle" fill="#888" font-size="7.5" transform="rotate(-45 ${p.x} ${H - 8})">${getHourShortLabel(p.i)}</text>`
  ).join('');

  const dots = points.map(p =>
    `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="${p.i === 0 ? '#d32f2f' : '#ef5350'}" stroke="#fff" stroke-width="1.5"/>
     <text x="${p.x}" y="${p.y - 7}" text-anchor="middle" fill="#d32f2f" font-size="8" font-weight="600">${p.c}</text>`
  ).join('');

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="line-chart-svg">
      ${gridLines}
      <polygon points="${area}" fill="rgba(211,47,47,0.08)"/>
      <polyline points="${polyline}" fill="none" stroke="#d32f2f" stroke-width="2" stroke-linejoin="round"/>
      ${dots}
      ${labels}
    </svg>`;
}

function renderTopRegions() {
  const el = document.getElementById('report-top-regions');
  const regionCounts = {};
  for (const a of allAlerts) {
    const r = getAlertRegion(a.area);
    regionCounts[r] = (regionCounts[r] || 0) + 1;
  }
  const sorted = Object.entries(regionCounts).sort((a, b) => b[1] - a[1]);
  const maxC = sorted.length ? sorted[0][1] : 1;

  el.innerHTML = sorted.map(([name, count]) => {
    const def = getRegionDef(name);
    const pct = Math.round((count / maxC) * 100);
    return `
      <div class="summary-row" onclick="flyToRegion('${name.replace(/'/g, "\\'")}')">
        <span class="summary-dot" style="background:${def.color}"></span>
        <span class="summary-area">${name}</span>
        <div class="summary-bar-bg"><div class="summary-bar-fill" style="width:${pct}%;background:${def.color}"></div></div>
        <span class="summary-count" style="color:${def.color}">${count}</span>
      </div>`;
  }).join('');
}


function renderAreaHourMatrix() {
  const table = document.getElementById('report-matrix');
  // Get top 20 regions by count
  const regionCounts = {};
  for (const a of allAlerts) {
    const r = getAlertRegion(a.area);
    regionCounts[r] = (regionCounts[r] || 0) + 1;
  }
  const topRegions = Object.entries(regionCounts).sort((a, b) => b[1] - a[1]).slice(0, 20).map(e => e[0]);

  // Build matrix data [region][hour] = count
  const matrix = {};
  for (const r of topRegions) matrix[r] = new Array(12).fill(0);
  for (const a of allAlerts) {
    const r = getAlertRegion(a.area);
    if (!matrix[r]) continue;
    const b = getHourBucket(a.time);
    if (b < 12) matrix[r][b]++;
  }

  // Find max for heatmap
  let maxVal = 1;
  for (const r of topRegions) for (const v of matrix[r]) if (v > maxVal) maxVal = v;

  let html = '<thead><tr><th></th>';
  for (let i = 0; i < 12; i++) html += `<th>${getHourShortLabel(i)}</th>`;
  html += '<th>Σ</th></tr></thead><tbody>';

  for (const r of topRegions) {
    const def = getRegionDef(r);
    const total = matrix[r].reduce((s, v) => s + v, 0);
    html += `<tr><td class="matrix-region" style="color:${def.color}">${r}</td>`;
    for (let i = 0; i < 12; i++) {
      const v = matrix[r][i];
      const intensity = v / maxVal;
      const bg = v === 0 ? 'transparent' : `rgba(211,47,47,${Math.max(0.08, intensity * 0.7)})`;
      html += `<td class="matrix-cell" style="background:${bg}">${v || ''}</td>`;
    }
    html += `<td class="matrix-total">${total}</td></tr>`;
  }
  html += '</tbody>';
  table.innerHTML = html;
}

function renderPlaceHourMatrix() {
  const table = document.getElementById('report-place-matrix');
  const areaCounts = {};
  for (const a of allAlerts) areaCounts[a.area] = (areaCounts[a.area] || 0) + 1;
  const topAreas = Object.entries(areaCounts).sort((a, b) => b[1] - a[1]).slice(0, 40).map(e => e[0]);

  const matrix = {};
  for (const area of topAreas) matrix[area] = new Array(12).fill(0);
  for (const a of allAlerts) {
    if (!matrix[a.area]) continue;
    const b = getHourBucket(a.time);
    if (b < 12) matrix[a.area][b]++;
  }

  let maxVal = 1;
  for (const area of topAreas) for (const v of matrix[area]) if (v > maxVal) maxVal = v;

  let html = '<thead><tr><th></th>';
  for (let i = 0; i < 12; i++) html += `<th>${getHourShortLabel(i)}</th>`;
  html += '<th>Σ</th></tr></thead><tbody>';

  for (const area of topAreas) {
    const total = matrix[area].reduce((s, v) => s + v, 0);
    const escaped = area.replace(/'/g, "\\'");
    html += `<tr><td class="matrix-place" onclick="flyToArea('${escaped}')">${area}</td>`;
    for (let i = 0; i < 12; i++) {
      const v = matrix[area][i];
      const intensity = v / maxVal;
      const bg = v === 0 ? 'transparent' : `rgba(211,47,47,${Math.max(0.08, intensity * 0.7)})`;
      html += `<td class="matrix-cell" style="background:${bg}">${v || ''}</td>`;
    }
    html += `<td class="matrix-total">${total}</td></tr>`;
  }
  html += '</tbody>';
  table.innerHTML = html;
}

async function loadPredictions() {
  const el = document.getElementById('report-predictions');
  el.innerHTML = '<div class="empty-state"><p>טוען תחזית...</p></div>';
  try {
    const [predRes, statsRes] = await Promise.all([
      fetch('/api/predictions'), fetch('/api/local-stats'),
    ]);
    predictions = await predRes.json();
    const stats = await statsRes.json();
    document.getElementById('report-db-stats').textContent =
      `מאגר: ${stats.totalAlerts.toLocaleString()} | מ-${stats.oldestDate || '—'} עד ${stats.newestDate || '—'}`;
    renderPredictionList();
  } catch (err) {
    el.innerHTML = '<div class="empty-state"><p>שגיאה בטעינת תחזית</p></div>';
  }
}

function renderPredictionList() {
  const el = document.getElementById('report-predictions');
  if (!predictions.length) { el.innerHTML = '<div class="empty-state"><p>אין מספיק נתונים</p></div>'; return; }
  const maxScore = predictions[0].score;
  el.innerHTML = predictions.slice(0, 30).map((p, i) => {
    const pct = Math.round((p.score / maxScore) * 100);
    const barColor = pct >= 70 ? '#d32f2f' : pct >= 40 ? '#ff8800' : '#ffcc00';
    const escaped = p.area.replace(/'/g, "\\'");
    return `
      <div class="predict-card" onclick="flyToArea('${escaped}')">
        <div class="predict-rank">#${i + 1}</div>
        <div class="predict-body">
          <div class="predict-area">${p.area}</div>
          <div class="predict-bar-bg"><div class="predict-bar-fill" style="width:${pct}%;background:${barColor}"></div></div>
          <div class="predict-meta">
            <span>סה"כ: ${p.totalAlerts}</span>
            <span>2 שע': ${p.recentAlerts}</span>
            <span>ציון: ${p.score}</span>
          </div>
        </div>
      </div>`;
  }).join('');
}

function renderPredictionMap() {
  for (const m of reportMarkers) map.removeLayer(m);
  reportMarkers.length = 0;
  if (!predictions.length) return;
  const maxScore = predictions[0].score;
  for (const p of predictions.slice(0, 50)) {
    const coords = getAreaCoords(p.area);
    if (!coords) continue;
    const pct = p.score / maxScore;
    const circle = L.circle(coords, {
      radius: 2000 + pct * 6000, color: '#ff8800', fillColor: '#ff8800',
      fillOpacity: Math.max(0.08, pct * 0.35), weight: pct > 0.5 ? 2 : 1,
      opacity: Math.max(0.15, pct * 0.6),
    }).addTo(map);
    circle.bindPopup(`<div class="popup-title">${p.area}</div><div class="popup-detail">ציון: ${p.score} | סה"כ: ${p.totalAlerts}</div>`);
    reportMarkers.push(circle);
  }
}

document.getElementById('refresh-reports').addEventListener('click', () => {
  if (currentTab === 'reports') loadReports();
});

// ===================== Live Polling =====================
async function fetchAlerts() {
  try {
    const res = await fetch('/api/alerts');
    const alerts = await res.json();
    processLiveAlerts(alerts);
  } catch (_) {}
}

function processLiveAlerts(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) return;
  const now = Date.now();
  let hasNew = false;
  const newAreas = [];
  for (const alert of alerts) {
    const area = alert.area;
    if (!area) continue;
    if (allAlerts.some(a => a.area === area && Math.abs(a.time - now) < 30_000)) continue;
    seenAlertKeys.add(`${area}|${now}`);
    allAlerts.unshift({ area, cat: parseInt(alert.cat) || 1, title: alert.title || '', time: now });
    newAreas.push(area);
    hasNew = true;
  }
  if (hasNew) {
    if (!isFirstLoad) playAlertSound();
    showBanner(newAreas);
    updateHourCounts();
    if (currentTab === 'live') renderLive();
    else if (currentTab === 'history') renderHistory();
  }
  isFirstLoad = false;
}

function showBanner(areaNames) {
  const statusEl = document.getElementById('status-indicator');
  statusEl.className = 'status alert-active';
  statusEl.querySelector('.status-text').textContent = 'התרעה פעילה!';
  const bannerEl = document.getElementById('alert-banner');
  document.getElementById('banner-text').textContent = areaNames.join(' • ');
  bannerEl.classList.remove('hidden');
  setTimeout(() => {
    bannerEl.classList.add('hidden');
    if (getLiveAlerts().length === 0) {
      statusEl.className = 'status listening';
      statusEl.querySelector('.status-text').textContent = 'מאזין...';
    }
  }, 15000);
}

// ===================== History Loading =====================
async function loadHistory() {
  try {
    const res = await fetch('/api/history?minutes=720');
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return;
    for (const item of data) {
      const area = item.area;
      if (!area) continue;
      let time;
      if (item.alertDate) {
        time = new Date(item.alertDate.replace(' ', 'T')).getTime();
        if (isNaN(time)) time = Date.now();
      } else { time = Date.now(); }
      const key = `${area}|${time}`;
      if (seenAlertKeys.has(key)) continue;
      seenAlertKeys.add(key);
      allAlerts.push({ area, cat: parseInt(item.cat) || 1, title: item.title || '', time });
    }
    allAlerts.sort((a, b) => b.time - a.time);
    updateHourCounts();
    if (currentTab === 'live') renderLive();

    const toast = document.getElementById('history-status');
    toast.textContent = allAlerts.length > 0
      ? `נטענו ${allAlerts.length.toLocaleString()} התרעות מ-12 שעות אחרונות`
      : 'אין התרעות ב-12 שעות האחרונות';
    toast.style.display = 'block';
    setTimeout(() => { toast.style.display = 'none'; }, 5000);
  } catch (err) { console.error('History load error:', err); }
}

// ===================== Sound =====================
function playAlertSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.5);
  } catch (_) {}
}

// ===================== Test Mode =====================
function injectTestAlert() {
  const areas = ['תל אביב - מרכז העיר','אשקלון','שדרות','באר שבע','חיפה - כרמל ועיר תחתית','קריית שמונה','נהריה','אשדוד','נתיבות','אופקים'];
  processLiveAlerts([{ area: areas[Math.floor(Math.random() * areas.length)], cat: 1, title: 'ירי רקטות וטילים' }]);
}
document.addEventListener('keydown', (e) => { if (e.key === 't' || e.key === 'T') injectTestAlert(); });

// ===================== No-Fly Zone Layer =====================
const nfzLayerGroup = L.layerGroup();
function buildNfzLayer() {
  nfzLayerGroup.clearLayers();
  for (const zone of NO_FLY_ZONES) {
    const style = NFZ_TYPE_STYLES[zone.type] || NFZ_TYPE_STYLES.airport;
    const circle = L.circle([zone.lat, zone.lng], {
      radius: zone.radius, color: style.color, fillColor: style.fillColor,
      fillOpacity: 0.15, weight: 1.5, opacity: 0.5, dashArray: '6 4',
    });
    circle.bindPopup(`
      <div class="popup-title" style="color:${style.color}">${zone.name}</div>
      <div class="popup-detail">סוג: ${style.label} | רדיוס: ${(zone.radius / 1000).toFixed(1)} ק"מ</div>
    `);
    nfzLayerGroup.addLayer(circle);
  }
}
buildNfzLayer();
document.getElementById('toggle-nofly').addEventListener('change', (e) => {
  const details = document.getElementById('nofly-legend-details');
  if (e.target.checked) { nfzLayerGroup.addTo(map); details.classList.remove('hidden'); }
  else { map.removeLayer(nfzLayerGroup); details.classList.add('hidden'); }
});

// ===================== Auto-refresh =====================
setInterval(() => {
  if (currentTab === 'live') renderLive();
  else if (currentTab === 'history') renderHistory();
}, 30_000);

// ===================== Start =====================
(async function init() {
  await loadHistory();
  isFirstLoad = false;
  fetchAlerts();
  setInterval(fetchAlerts, POLL_INTERVAL);
})();

console.log('%c🚨 Pikud HaOref Alert Map', 'font-size: 20px; font-weight: bold; color: #d32f2f;');
console.log('%cT = inject test alert', 'font-size: 12px; color: #888;');
