'use strict';

const vscode = require('vscode');
const db = require('./db');

let _panel = null;

function buildChartHtml(webview, chartJsUri) {
  const nonce = Math.random().toString(36).slice(2);
  const csp = webview.cspSource;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>meminfo charts</title>
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; script-src ${csp} 'nonce-${nonce}'; style-src 'unsafe-inline';">
  <script src="${chartJsUri}"></script>
  <style>
    :root{--bg:#f6f8fa;--panel:#fff;--border:#d0d7de;--text:#24292f;
      --muted:#57606a;--accent:#0969da;
      --shadow:0 1px 3px rgba(31,35,40,.12),0 0 0 1px rgba(31,35,40,.04)}
    @media(prefers-color-scheme:dark){:root{
      --bg:#0d1117;--panel:#161b22;--border:#30363d;--text:#c9d1d9;
      --muted:#8b949e;--accent:#58a6ff;
      --shadow:0 1px 3px rgba(0,0,0,.4),0 0 0 1px rgba(0,0,0,.3)}}
    *{box-sizing:border-box}
    body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;
      font-size:14px;line-height:1.5;color:var(--text);background:var(--bg);min-height:100vh}
    .page{max-width:960px;margin:0 auto;padding:20px 16px 48px}
    h1{margin:0 0 8px;font-size:20px;font-weight:600}
    .meta{color:var(--muted);font-size:12px;margin-bottom:16px;display:flex;gap:8px;flex-wrap:wrap}
    .pill{background:var(--panel);border:1px solid var(--border);border-radius:2em;
      padding:2px 10px;font-size:12px;font-weight:500}
    .grid{display:grid;gap:12px;grid-template-columns:1fr}
    .panel{background:var(--panel);border:1px solid var(--border);border-radius:6px;
      box-shadow:var(--shadow);padding:16px}
    .panel h2{margin:0 0 2px;font-size:16px;font-weight:600}
    .panel p{margin:0 0 12px;color:var(--muted);font-size:12px}
    .chart-wrap{position:relative;min-height:260px}
    .page-header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:8px}
    .page-header h1{margin:0}
    .btn-download{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;
      font-size:12px;font-weight:500;border-radius:6px;border:1px solid var(--border);
      background:var(--panel);color:var(--text);cursor:pointer;line-height:1.5;
      transition:background .1s,border-color .1s}
    .btn-download:hover{background:var(--border);border-color:var(--accent)}
    .btn-download:active{opacity:.8}
    .btn-download svg{flex-shrink:0}
  </style>
</head>
<body>
<div class="page">
  <div class="page-header">
    <h1>meminfo</h1>
    <button class="btn-download" id="btnDownload" title="Download charts as PNG">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/>
        <path d="M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.97a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.779a.749.749 0 1 1 1.06-1.06l1.97 1.97Z"/>
      </svg>
      Download PNG
    </button>
  </div>
  <div class="meta">
    <span class="pill" id="statusPill">Waiting\u2026</span>
    <span class="pill" id="samplePill">Samples: 0</span>
    <span class="pill">Refresh: 1s</span>
  </div>

  <div class="grid">
    <section class="panel">
      <h2>Total PSS / RSS (MB)</h2>
      <p>Overall app RAM footprint \u2014 PSS (proportional) and RSS (physical pages)</p>
      <div class="chart-wrap"><canvas id="totalChart"></canvas></div>
    </section>
    <section class="panel">
      <h2>App Summary \u2014 PSS (MB)</h2>
      <p>Java Heap / Native Heap / Code / Stack / Graphics / Private Other / System</p>
      <div class="chart-wrap"><canvas id="summaryChart"></canvas></div>
    </section>
    <section class="panel">
      <h2>Native Heap (MB)</h2>
      <p>PSS \u00B7 Heap Size \u00B7 Heap Alloc \u00B7 Heap Free</p>
      <div class="chart-wrap"><canvas id="nativeChart"></canvas></div>
    </section>
    <section class="panel">
      <h2>Dalvik Heap (MB)</h2>
      <p>PSS \u00B7 Heap Size \u00B7 Heap Alloc \u00B7 Heap Free</p>
      <div class="chart-wrap"><canvas id="dalvikChart"></canvas></div>
    </section>
    <section class="panel">
      <h2>Memory Map \u2014 Other Sections PSS (MB)</h2>
      <p>Stack / .so / .jar / .apk / .dex / .art / Ashmem / Unknown</p>
      <div class="chart-wrap"><canvas id="mmapChart"></canvas></div>
    </section>
    <section class="panel">
      <h2>Objects</h2>
      <p>Views / Activities / AppContexts / Binders / WebViews</p>
      <div class="chart-wrap"><canvas id="objectsChart"></canvas></div>
    </section>
  </div>
</div>

<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const POLL_MS = 1000;
const state = {
  serial: '', pid: '',
  mode: 'live', liveMinutes: 15,
  startFromTime: '', toEnabled: false, toTime: '',
};

// ── Charts ─────────────────────────────────────────────────────────────────────
const BASE_OPTS = {
  responsive: true, maintainAspectRatio: false, animation: false,
  interaction: { mode: 'index', intersect: false },
  scales: {
    x: {
      type: 'linear',
      ticks: {
        maxRotation: 0, minRotation: 0, maxTicksLimit: 8,
        callback: v => {
          const d = new Date(v), p = n => String(n).padStart(2,'0');
          return p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds());
        },
      },
      grid: { color: 'rgba(128,128,128,.25)' },
    },
    y: { grid: { color: 'rgba(128,128,128,.25)' } },
  },
  plugins: {
    legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 10 } },
    tooltip: {
      callbacks: {
        title: items => {
          if (!items.length) return '';
          const d = new Date(items[0].parsed.x), p = n => String(n).padStart(2,'0');
          return p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds());
        },
      },
    },
  },
  elements: { line: { borderWidth: 2, tension: 0.2 }, point: { radius: 0, hoverRadius: 4 } },
};

function mkChart(id, datasets) {
  return new Chart(document.getElementById(id), {
    type: 'line',
    data: { datasets: datasets.map(([label, color]) => ({
      label, borderColor: color, backgroundColor: color + '22', data: [],
    })) },
    options: BASE_OPTS,
  });
}

const totalChart   = mkChart('totalChart',   [['Total PSS \u2605','#dc2626'],['Total RSS','#7c3aed']]);
const summaryChart = mkChart('summaryChart', [
  ['Java Heap PSS','#2563eb'],['Native Heap PSS','#dc2626'],
  ['Code PSS','#f97316'],['Stack PSS','#16a34a'],
  ['Graphics PSS','#0891b2'],['Private Other PSS','#ca8a04'],['System PSS','#6b7280'],
]);
const nativeChart = mkChart('nativeChart', [
  ['Native PSS','#dc2626'],['Heap Size','#f97316'],['Heap Alloc','#2563eb'],['Heap Free','#16a34a'],
]);
const dalvikChart = mkChart('dalvikChart', [
  ['Dalvik PSS','#7c3aed'],['Heap Size','#f97316'],['Heap Alloc','#2563eb'],['Heap Free','#16a34a'],
]);
const mmapChart = mkChart('mmapChart', [
  ['Stack','#2563eb'],['.so','#dc2626'],['.jar','#f97316'],
  ['.apk','#16a34a'],['.dex','#0891b2'],['.art','#7c3aed'],
  ['Ashmem','#ca8a04'],['Unknown','#6b7280'],
]);
const objectsChart = mkChart('objectsChart', [
  ['Views \u2605','#dc2626'],['Activities','#2563eb'],
  ['AppContexts','#f97316'],['Local Binders','#16a34a'],
  ['Proxy Binders','#0891b2'],['WebViews','#7c3aed'],
]);
const ALL_CHARTS = [totalChart, summaryChart, nativeChart, dalvikChart, mmapChart, objectsChart];

function toN(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

function applyData(rows, xMin, xMax) {
  function pts(getter) {
    return rows.map(r => ({ x: new Date(r.timestamp_iso).getTime(), y: toN(getter(r)) }));
  }
  function ptsMB(getter) {
    return rows.map(r => { const v = toN(getter(r)); return { x: new Date(r.timestamp_iso).getTime(), y: v != null ? v / 1024 : null }; });
  }
  for (const c of ALL_CHARTS) { c.options.scales.x.min = xMin; c.options.scales.x.max = xMax; }
  totalChart.data.datasets[0].data = ptsMB(r => r.total_pss);
  totalChart.data.datasets[1].data = ptsMB(r => r.total_rss);
  summaryChart.data.datasets[0].data = ptsMB(r => r.summary_java_heap_pss);
  summaryChart.data.datasets[1].data = ptsMB(r => r.summary_native_heap_pss);
  summaryChart.data.datasets[2].data = ptsMB(r => r.summary_code_pss);
  summaryChart.data.datasets[3].data = ptsMB(r => r.summary_stack_pss);
  summaryChart.data.datasets[4].data = ptsMB(r => r.summary_graphics_pss);
  summaryChart.data.datasets[5].data = ptsMB(r => r.summary_private_other_pss);
  summaryChart.data.datasets[6].data = ptsMB(r => r.summary_system_pss);
  nativeChart.data.datasets[0].data = ptsMB(r => r.native_heap_pss);
  nativeChart.data.datasets[1].data = ptsMB(r => r.native_heap_size);
  nativeChart.data.datasets[2].data = ptsMB(r => r.native_heap_alloc);
  nativeChart.data.datasets[3].data = ptsMB(r => r.native_heap_free);
  dalvikChart.data.datasets[0].data = ptsMB(r => r.dalvik_heap_pss);
  dalvikChart.data.datasets[1].data = ptsMB(r => r.dalvik_heap_size);
  dalvikChart.data.datasets[2].data = ptsMB(r => r.dalvik_heap_alloc);
  dalvikChart.data.datasets[3].data = ptsMB(r => r.dalvik_heap_free);
  mmapChart.data.datasets[0].data = ptsMB(r => r.stack_pss);
  mmapChart.data.datasets[1].data = ptsMB(r => r.so_mmap_pss);
  mmapChart.data.datasets[2].data = ptsMB(r => r.jar_mmap_pss);
  mmapChart.data.datasets[3].data = ptsMB(r => r.apk_mmap_pss);
  mmapChart.data.datasets[4].data = ptsMB(r => r.dex_mmap_pss);
  mmapChart.data.datasets[5].data = ptsMB(r => r.art_mmap_pss);
  mmapChart.data.datasets[6].data = ptsMB(r => r.ashmem_pss);
  mmapChart.data.datasets[7].data = ptsMB(r => r.unknown_pss);
  objectsChart.data.datasets[0].data = pts(r => r.views);
  objectsChart.data.datasets[1].data = pts(r => r.activities);
  objectsChart.data.datasets[2].data = pts(r => r.app_contexts);
  objectsChart.data.datasets[3].data = pts(r => r.local_binders);
  objectsChart.data.datasets[4].data = pts(r => r.proxy_binders);
  objectsChart.data.datasets[5].data = pts(r => r.web_views);
  for (const c of ALL_CHARTS) c.update('none');
}

// ── Time helpers ──────────────────────────────────────────────────────────────
function pad(n) { return String(n).padStart(2,'0'); }
function toLocalIso(date) {
  const off = -date.getTimezoneOffset(), s = off >= 0 ? '+' : '-', abs = Math.abs(off);
  return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+
    'T'+pad(date.getHours())+':'+pad(date.getMinutes())+':'+pad(date.getSeconds())+
    s+pad(Math.floor(abs/60))+':'+pad(abs%60);
}
function effectiveXMin() {
  if (state.mode === 'live') return Date.now() - state.liveMinutes * 60000;
  const ms = Date.parse(state.startFromTime);
  return isFinite(ms) ? ms : Date.now() - 15*60000;
}
function effectiveXMax() {
  if (state.mode === 'start-from' && state.toEnabled && state.toTime) {
    const ms = Date.parse(state.toTime); return isFinite(ms) ? ms : null;
  }
  return null;
}

function fmtDate(isoOrMs) {
  const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
  if (isNaN(d)) return '?';
  return d.getFullYear() + '/' +
    pad(d.getMonth()+1) + '/' + pad(d.getDate()) + ', ' +
    pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function buildStatusText(lastTs) {
  const lastTime = lastTs ? (d => pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds()))(new Date(lastTs)) : null;
  if (state.mode === 'live') {
    if (!lastTime) return 'Live \u2014 Waiting\u2026';
    const fromMs = Date.now() - state.liveMinutes * 60000;
    const fromTime = toLocalIso(new Date(fromMs)).slice(11, 19);
    return 'Live (' + fromTime + ' to ' + lastTime + ')';
  }
  // start-from mode
  const from = fmtDate(state.startFromTime || Date.now());
  const toText = state.toEnabled && state.toTime
    ? fmtDate(state.toTime)
    : (lastTime || 'now');
  return 'Start from ' + from + ' to ' + toText;
}

function updatePills() { /* pills updated inside poll */ }

// ── VS Code message bridge ────────────────────────────────────────────────────
let _resolve = null;

window.addEventListener('message', e => {
  const msg = e.data;
  if (msg.type === 'data' && _resolve) {
    const r = _resolve; _resolve = null; r(msg);
  }
  if (msg.type === 'init' || msg.type === 'update') {
    state.serial = msg.serial || '';
    state.pid    = msg.pid    || '';
    state.mode   = msg.mode   || 'live';
    state.liveMinutes  = msg.liveMinutes  || 15;
    state.startFromTime = msg.startFromTime || '';
    state.toEnabled    = !!msg.toEnabled;
    state.toTime       = msg.toTime || '';
    poll();
  }
});

function fetchData(serial, pid, startTime, endTime) {
  return new Promise(resolve => {
    _resolve = resolve;
    vscode.postMessage({ type: 'query', serial, pid, startTime, endTime });
  });
}

// ── Poll ──────────────────────────────────────────────────────────────────────
async function poll() {
  const now = Date.now();
  const xMin = effectiveXMin();
  const xMaxState = effectiveXMax();
  const xMax = state.mode === 'live' ? now : (xMaxState !== null ? xMaxState : undefined);
  try {
    const data = await fetchData(
      state.serial, state.pid,
      toLocalIso(new Date(xMin)),
      xMaxState !== null ? toLocalIso(new Date(xMaxState)) : '',
    );
    const rows = Array.isArray(data.rows) ? data.rows : [];
    const lastTs = rows.length ? rows[rows.length-1].timestamp_iso : null;
    document.getElementById('statusPill').textContent = buildStatusText(lastTs);
    document.getElementById('samplePill').textContent = 'Samples: ' + rows.length;
    applyData(rows, xMin, xMax !== undefined ? xMax : (lastTs ? new Date(lastTs).getTime() : now));
  } catch (ex) {
    document.getElementById('statusPill').textContent = 'Error: ' + ex.message;
  }
}

poll();
setInterval(poll, POLL_MS);

// ── Download ──────────────────────────────────────────────────────────────────
const BTN_HTML = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.97a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.779a.749.749 0 1 1 1.06-1.06l1.97 1.97Z"/></svg> Download PNG';

document.getElementById('btnDownload').addEventListener('click', async () => {
  const btn = document.getElementById('btnDownload');
  btn.disabled = true;
  btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/></svg> Generating\u2026';
  try {
    await downloadChartsPng();
  } finally {
    btn.disabled = false;
    btn.innerHTML = BTN_HTML;
  }
});

async function downloadChartsPng() {
  const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const colors = {
    bg:     isDark ? '#0d1117' : '#f6f8fa',
    panel:  isDark ? '#161b22' : '#ffffff',
    border: isDark ? '#30363d' : '#d0d7de',
    text:   isDark ? '#c9d1d9' : '#24292f',
    muted:  isDark ? '#8b949e' : '#57606a',
  };

  const SECTIONS = [
    { chart: totalChart,   title: 'Total PSS / RSS (MB)',
      desc: 'Overall app RAM footprint \u2014 PSS (proportional) and RSS (physical pages)' },
    { chart: summaryChart, title: 'App Summary \u2014 PSS (MB)',
      desc: 'Java Heap / Native Heap / Code / Stack / Graphics / Private Other / System' },
    { chart: nativeChart,  title: 'Native Heap (MB)',
      desc: 'PSS \u00B7 Heap Size \u00B7 Heap Alloc \u00B7 Heap Free' },
    { chart: dalvikChart,  title: 'Dalvik Heap (MB)',
      desc: 'PSS \u00B7 Heap Size \u00B7 Heap Alloc \u00B7 Heap Free' },
    { chart: mmapChart,    title: 'Memory Map \u2014 Other Sections PSS (MB)',
      desc: 'Stack / .so / .jar / .apk / .dex / .art / Ashmem / Unknown' },
    { chart: objectsChart, title: 'Objects',
      desc: 'Views / Activities / AppContexts / Binders / WebViews' },
  ];

  const W = 960;
  const PAD = 20;
  const INNER = W - PAD * 2;
  const HEADER_H = 80;
  const CHART_H = 260;
  const TITLE_H = 22;
  const DESC_H = 18;
  const SEC_PAD = 16;
  const SEC_H = SEC_PAD + TITLE_H + DESC_H + SEC_PAD / 2 + CHART_H + SEC_PAD;
  const TOTAL_H = HEADER_H + SECTIONS.length * (SEC_H + 12) + PAD;

  const canvas = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  canvas.width  = W   * dpr;
  canvas.height = TOTAL_H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Background
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, W, TOTAL_H);

  // Page title
  ctx.fillStyle = colors.text;
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.fillText('meminfo', PAD, PAD + 20);

  // Status pills row
  const statusText = document.getElementById('statusPill').textContent;
  const sampleText = document.getElementById('samplePill').textContent;
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.fillStyle = colors.muted;
  ctx.fillText(statusText + '  |  ' + sampleText + '  |  Refresh: 1s', PAD, PAD + 20 + 24);

  let y = HEADER_H;
  for (let i = 0; i < SECTIONS.length; i++) {
    const { chart, title, desc } = SECTIONS[i];

    // Panel card
    ctx.fillStyle = colors.panel;
    rr(PAD, y, INNER, SEC_H, 6);
    ctx.fill();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    rr(PAD, y, INNER, SEC_H, 6);
    ctx.stroke();

    // Section title
    ctx.fillStyle = colors.text;
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.fillText(title, PAD + SEC_PAD, y + SEC_PAD + TITLE_H - 4);

    // Section desc
    ctx.fillStyle = colors.muted;
    ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.fillText(desc, PAD + SEC_PAD, y + SEC_PAD + TITLE_H + DESC_H - 4);

    // Draw chart canvas directly — avoids img-src CSP restrictions
    const chartY = y + SEC_PAD + TITLE_H + DESC_H + SEC_PAD / 2;
    ctx.drawImage(chart.canvas, PAD + SEC_PAD, chartY, INNER - SEC_PAD * 2, CHART_H);

    y += SEC_H + 12;
  }

  // Trigger download
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
  const a = document.createElement('a');
  a.download = 'meminfo_' + ts + '.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
}
</script>
</body>
</html>`;
}

function show(context, filterState) {
  const state = filterState || {};
  if (_panel) {
    _panel.reveal(vscode.ViewColumn.One);
    _panel.webview.postMessage({ type: 'init', ...state });
    return;
  }

  const chartJsPath = vscode.Uri.joinPath(context.extensionUri, 'node_modules', 'chart.js', 'dist', 'chart.umd.min.js');

  _panel = vscode.window.createWebviewPanel(
    'meminfo.chart',
    'meminfo charts',
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'node_modules', 'chart.js', 'dist')],
      retainContextWhenHidden: true,
    },
  );

  const chartJsUri = _panel.webview.asWebviewUri(chartJsPath);
  _panel.webview.html = buildChartHtml(_panel.webview, chartJsUri);

  _panel.webview.onDidReceiveMessage(msg => {
    if (msg.type === 'query') {
      try {
        const rows = db.querySamples(msg.serial, msg.pid, msg.startTime, msg.endTime);
        _panel.webview.postMessage({ type: 'data', rows });
      } catch (e) {
        vscode.window.showErrorMessage('meminfo DB error: ' + e.message);
      }
    }
  });

  _panel.onDidDispose(() => { _panel = null; });

  _panel.webview.postMessage({ type: 'init', ...state });
}

function update(filterState) {
  if (_panel) {
    _panel.webview.postMessage({ type: 'update', ...(filterState || {}) });
  }
}

module.exports = { show, update };
