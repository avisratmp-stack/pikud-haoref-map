const express = require('express');
const fetch = require('node-fetch');
const https = require('https');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3400;

const agent = new https.Agent({ rejectUnauthorized: false });

const OREF_ALERTS_URL = 'https://www.oref.org.il/WarningMessages/alert/alerts.json';
const OREF_HISTORY_URL = 'https://www.oref.org.il/warningMessages/alert/History/AlertsHistory.json';
const LOCAL_DB_PATH = path.join(__dirname, 'data', 'history.json');

const OREF_HEADERS = {
  'X-Requested-With': 'XMLHttpRequest',
  'Referer': 'https://www.oref.org.il/',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'application/json, text/plain, */*',
};

// ===================== Local JSON DB =====================
let localHistory = [];  // { area, cat, title, alertDate }

function loadLocalDb() {
  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
      localHistory = JSON.parse(raw);
      console.log(`  Loaded ${localHistory.length} alerts from local DB`);
      pruneOldAlerts();
    }
  } catch (err) {
    console.error('Error loading local DB:', err.message);
    localHistory = [];
  }
}

function saveLocalDb() {
  try {
    fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(localHistory), 'utf8');
  } catch (err) {
    console.error('Error saving local DB:', err.message);
  }
}

function pruneOldAlerts() {
  const cutoff = new Date(Date.now() - 12 * 60 * 60_000).toISOString().replace('T', ' ').substring(0, 19);
  const before = localHistory.length;
  localHistory = localHistory.filter(a => a.alertDate >= cutoff);
  const removed = before - localHistory.length;
  if (removed > 0) console.log(`  Pruned ${removed} alerts older than 12h (${localHistory.length} remain)`);
}

function appendToLocalDb(alerts) {
  if (!alerts.length) return;

  const existingKeys = new Set(localHistory.map(a => `${a.area}|${a.alertDate}`));
  let added = 0;

  for (const a of alerts) {
    const key = `${a.area}|${a.alertDate}`;
    if (!existingKeys.has(key)) {
      localHistory.push(a);
      existingKeys.add(key);
      added++;
    }
  }

  if (added > 0) {
    pruneOldAlerts();
    localHistory.sort((a, b) => b.alertDate.localeCompare(a.alertDate));
    saveLocalDb();
    console.log(`  +${added} alerts saved (total: ${localHistory.length})`);
  }
}

// ===================== Background poller =====================
async function backgroundPoll() {
  try {
    const response = await fetch(OREF_ALERTS_URL, {
      headers: OREF_HEADERS, timeout: 5000, agent,
    });
    const text = await response.text();
    const clean = text.replace(/^\uFEFF/, '').trim();
    if (!clean) return;

    const raw = JSON.parse(clean);
    const items = Array.isArray(raw) ? raw : [raw];
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const normalized = [];

    for (const item of items) {
      const areas = Array.isArray(item.data) ? item.data : [item.data];
      const cat = parseInt(item.cat || item.category) || 1;
      const title = item.title || '';
      for (const area of areas) {
        if (area) normalized.push({ area, cat, title, alertDate: now });
      }
    }
    appendToLocalDb(normalized);
  } catch (_) {}
}

async function seedFromOrefHistory() {
  try {
    console.log('  Seeding from oref history API...');
    const response = await fetch(OREF_HISTORY_URL, {
      headers: OREF_HEADERS, timeout: 20000, agent,
    });
    const text = await response.text();
    const clean = text.replace(/^\uFEFF/, '').trim();
    if (!clean) return;

    const raw = JSON.parse(clean);
    if (!Array.isArray(raw)) return;

    const normalized = [];
    for (const item of raw) {
      if (!item.alertDate || !item.data) continue;
      normalized.push({
        area: item.data,
        cat: parseInt(item.cat || item.category) || 1,
        title: item.title || '',
        alertDate: item.alertDate,
      });
    }
    appendToLocalDb(normalized);
  } catch (err) {
    console.error('  Seed error:', err.message);
  }
}

// ===================== API Routes =====================
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/alerts', async (req, res) => {
  try {
    const response = await fetch(OREF_ALERTS_URL, {
      headers: OREF_HEADERS, timeout: 5000, agent,
    });
    const text = await response.text();
    const clean = text.replace(/^\uFEFF/, '').trim();
    if (!clean) return res.json([]);

    const raw = JSON.parse(clean);
    const items = Array.isArray(raw) ? raw : [raw];
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const normalized = [];

    for (const item of items) {
      const areas = Array.isArray(item.data) ? item.data : [item.data];
      const cat = parseInt(item.cat || item.category) || 1;
      const title = item.title || '';
      for (const area of areas) {
        if (area) normalized.push({ area, cat, title, alertDate: now });
      }
    }

    appendToLocalDb(normalized);
    res.json(normalized);
  } catch (err) {
    console.error('Error fetching alerts:', err.message);
    res.json([]);
  }
});

app.get('/api/history', async (req, res) => {
  const maxMinutes = parseInt(req.query.minutes) || 720;
  const cutoff = new Date(Date.now() - maxMinutes * 60_000);

  const filtered = localHistory.filter(item => {
    const d = new Date(item.alertDate.replace(' ', 'T'));
    return d >= cutoff;
  });

  res.json(filtered);
});

app.get('/api/local-stats', (req, res) => {
  res.json({
    totalAlerts: localHistory.length,
    oldestDate: localHistory.length ? localHistory[localHistory.length - 1].alertDate : null,
    newestDate: localHistory.length ? localHistory[0].alertDate : null,
  });
});

// ===================== Prediction API =====================
app.get('/api/predictions', (req, res) => {
  const now = Date.now();
  const areaStats = {};

  for (const alert of localHistory) {
    const area = alert.area;
    const time = new Date(alert.alertDate.replace(' ', 'T')).getTime();
    if (isNaN(time)) continue;

    if (!areaStats[area]) {
      areaStats[area] = { area, count: 0, recencyScore: 0, times: [], cats: {} };
    }

    const s = areaStats[area];
    s.count++;
    s.times.push(time);

    const catKey = alert.cat || 1;
    s.cats[catKey] = (s.cats[catKey] || 0) + 1;

    // Recency: exponential decay — alerts from 1h ago weigh ~0.5, from 6h ago ~0.02
    const hoursAgo = (now - time) / 3_600_000;
    s.recencyScore += Math.exp(-0.7 * hoursAgo);
  }

  const predictions = Object.values(areaStats).map(s => {
    s.times.sort((a, b) => b - a);

    // Average interval between alerts (lower = more frequent)
    let avgIntervalMin = null;
    if (s.times.length >= 2) {
      const intervals = [];
      for (let i = 0; i < Math.min(s.times.length - 1, 20); i++) {
        intervals.push(s.times[i] - s.times[i + 1]);
      }
      avgIntervalMin = intervals.reduce((a, b) => a + b, 0) / intervals.length / 60_000;
    }

    // Burst detection: how many alerts in last 2 hours
    const twoHoursAgo = now - 2 * 3_600_000;
    const recentCount = s.times.filter(t => t >= twoHoursAgo).length;

    // Composite score: weighted combination
    const freqScore = Math.min(s.count / 5, 10);
    const burstScore = recentCount * 2;
    const score = s.recencyScore * 3 + freqScore + burstScore;

    const lastAlert = s.times[0];
    const minutesAgo = Math.round((now - lastAlert) / 60_000);

    const topCat = Object.entries(s.cats).sort((a, b) => b[1] - a[1])[0];

    return {
      area: s.area,
      score: Math.round(score * 100) / 100,
      totalAlerts: s.count,
      recentAlerts: recentCount,
      lastAlertMinAgo: minutesAgo,
      avgIntervalMin: avgIntervalMin ? Math.round(avgIntervalMin) : null,
      topCategory: parseInt(topCat[0]),
    };
  });

  predictions.sort((a, b) => b.score - a.score);
  res.json(predictions.slice(0, 100));
});

// ===================== Start =====================
loadLocalDb();

app.listen(PORT, async () => {
  console.log(`\n  🚨 Pikud HaOref Alert Map running at http://localhost:${PORT}\n`);

  await seedFromOrefHistory();

  setInterval(backgroundPoll, 3000);
});
