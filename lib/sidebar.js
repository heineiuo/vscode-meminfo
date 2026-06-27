'use strict';

const vscode = require('vscode');
const db = require('./db');
const poller = require('./poller');

function getSidebarHtml(webview) {
  const nonce = Math.random().toString(36).slice(2);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <style>
    body { padding: 8px 10px; font-size: 13px; color: var(--vscode-foreground); background: transparent; }
    * { box-sizing: border-box; }
    label {
      display: block; margin-bottom: 3px; font-size: 11px;
      text-transform: uppercase; letter-spacing: 0.05em;
      color: var(--vscode-descriptionForeground);
    }
    .combo-wrap { position: relative; margin-bottom: 10px; }
    .combo-input {
      width: 100%; background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, #555);
      border-radius: 2px; padding: 4px 7px; font-size: 13px;
      font-family: inherit;
    }
    .combo-input:focus { outline: 1px solid var(--vscode-focusBorder); border-color: var(--vscode-focusBorder); }
    .combo-drop {
      display: none; position: absolute; z-index: 200;
      top: 100%; left: 0; right: 0;
      background: var(--vscode-dropdown-background, var(--vscode-input-background));
      border: 1px solid var(--vscode-dropdown-border, var(--vscode-input-border, #555));
      border-top: none; max-height: 160px; overflow-y: auto;
    }
    .combo-item { padding: 4px 8px; cursor: pointer; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .combo-item:hover, .combo-item.active { background: var(--vscode-list-hoverBackground, rgba(255,255,255,.1)); }
    input[type=number], input[type=datetime-local] {
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, #555);
      border-radius: 2px; padding: 4px 7px; font-size: 12px; font-family: inherit;
    }
    input[type=number]:focus, input[type=datetime-local]:focus {
      outline: 1px solid var(--vscode-focusBorder); border-color: var(--vscode-focusBorder);
    }
    button {
      padding: 5px 10px; border-radius: 2px; font-size: 13px;
      font-family: inherit; cursor: pointer; border: none;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    button:hover { background: var(--vscode-button-hoverBackground); }
    button.secondary {
      background: var(--vscode-button-secondaryBackground, #3a3d41);
      color: var(--vscode-button-secondaryForeground, #ccc);
    }
    button.secondary:hover { background: var(--vscode-button-secondaryHoverBackground, #45494e); }
    button.active {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      outline: 2px solid var(--vscode-focusBorder);
    }
    .btn-row { display: flex; gap: 6px; margin-bottom: 6px; }
    .btn-row button { flex: 1; }
    .btn-row button.full { flex: none; width: 100%; }
    .section-title {
      font-size: 11px; font-weight: 700; margin-bottom: 8px;
      text-transform: uppercase; letter-spacing: 0.07em;
      color: var(--vscode-sideBarSectionHeader-foreground, var(--vscode-foreground));
    }
    hr { border: none; border-top: 1px solid var(--vscode-panel-border, #444); margin: 12px 0; }
    .status { font-size: 11px; color: var(--vscode-descriptionForeground); min-height: 16px; word-break: break-all; margin-bottom: 4px; }
    .status.error { color: var(--vscode-errorForeground, #f48771); }
    .status.ok { color: var(--vscode-testing-iconPassed, #73c991); }
    .mode-row { display: flex; gap: 4px; margin-bottom: 8px; }
    .mode-btn { flex: 1; padding: 4px 6px; font-size: 12px; border-radius: 2px; border: none; cursor: pointer; font-family: inherit;
      background: var(--vscode-button-secondaryBackground, #3a3d41);
      color: var(--vscode-button-secondaryForeground, #ccc);
    }
    .mode-btn.active {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    .time-row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
    .time-row input[type=number] { width: 56px; }
    .time-row input[type=datetime-local] { flex: 1; min-width: 0; font-size: 11px; padding: 3px 5px; }
    .muted { font-size: 11px; color: var(--vscode-descriptionForeground); }
  </style>
</head>
<body>

<div class="section-title">Monitor</div>

<label>Serial</label>
<div class="combo-wrap">
  <input class="combo-input" id="serialInput" type="text" placeholder="emulator-5554 (optional)" autocomplete="off" />
  <div class="combo-drop" id="serialDrop"></div>
</div>

<label>PID / Package</label>
<div class="combo-wrap">
  <input class="combo-input" id="pidInput" type="text" placeholder="com.example.app" autocomplete="off" />
  <div class="combo-drop" id="pidDrop"></div>
</div>

<div class="btn-row">
  <button id="startBtn">&#9654; Start</button>
  <button class="secondary" id="openChartBtn">&#128202; Open Chart</button>
</div>
<div class="status" id="monStatus">Not monitoring.</div>

<hr />

<div class="section-title">Time Range</div>

<div class="mode-row">
  <button class="mode-btn active" id="liveModeBtn">Live</button>
  <button class="mode-btn" id="startModeBtn">Start From</button>
</div>

<div id="liveControls" class="time-row">
  <input type="number" id="minutesInput" value="15" min="1" max="1440" />
  <span class="muted">min</span>
</div>

<div id="startControls" style="display:none">
  <div class="time-row">
    <input type="datetime-local" id="startTimeInput" />
  </div>
  <div class="time-row" style="margin-top:4px">
    <button class="secondary" id="toNowBtn" style="font-size:12px;padding:3px 8px">To Now</button>
    <input type="datetime-local" id="toTimeInput" style="display:none" />
  </div>
</div>

<div class="btn-row" style="margin-top:8px">
  <button class="secondary btn-full" id="clearBtn" style="width:100%">Clear</button>
</div>

<script nonce="${nonce}">
const vscode = acquireVsCodeApi();

// ── State ─────────────────────────────────────────────────────────────────────
let isRunning = false;
let mode = 'live';
let liveMinutes = 15;
let startFromTime = '';
let toEnabled = false;
let toTime = '';
let _serialOpts = [];
let _pidOpts = [];

// ── Custom combo ──────────────────────────────────────────────────────────────
function makeCombo(inputId, dropId, getOpts) {
  const input = document.getElementById(inputId);
  const drop = document.getElementById(dropId);
  let activeIdx = -1;

  function renderDrop(items) {
    if (!items.length) { drop.style.display = 'none'; return; }
    drop.innerHTML = items.map((v, i) =>
      '<div class="combo-item" data-v="' + v.replace(/"/g, '&quot;') + '">' + v + '</div>'
    ).join('');
    drop.style.display = 'block';
    activeIdx = -1;
    drop.querySelectorAll('.combo-item').forEach(el => {
      el.addEventListener('mousedown', e => {
        e.preventDefault();
        input.value = el.getAttribute('data-v');
        drop.style.display = 'none';
        notifyFilterChange();
      });
    });
  }

  function showDrop() {
    const q = input.value.toLowerCase();
    const opts = getOpts();
    const filtered = q ? opts.filter(v => v.toLowerCase().includes(q)) : opts;
    renderDrop(filtered);
  }

  input.addEventListener('focus', showDrop);
  input.addEventListener('input', showDrop);
  input.addEventListener('keydown', e => {
    const items = drop.querySelectorAll('.combo-item');
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, items.length - 1);
      items.forEach((el, i) => el.classList.toggle('active', i === activeIdx));
      if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, 0);
      items.forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    } else if (e.key === 'Enter') {
      if (activeIdx >= 0 && items[activeIdx]) {
        input.value = items[activeIdx].getAttribute('data-v');
        drop.style.display = 'none';
        notifyFilterChange();
      }
    } else if (e.key === 'Escape') {
      drop.style.display = 'none';
    }
  });
  input.addEventListener('blur', () => setTimeout(() => { drop.style.display = 'none'; }, 200));

  return { setOpts(opts) { getOpts = () => opts; } };
}

const serialCombo = makeCombo('serialInput', 'serialDrop', () => _serialOpts);
const pidCombo = makeCombo('pidInput', 'pidDrop', () => _pidOpts);

// ── Options ───────────────────────────────────────────────────────────────────
function setOptions(opts) {
  _serialOpts = opts.serials || [];
  _pidOpts = opts.pids || [];
  serialCombo.setOpts(_serialOpts);
  pidCombo.setOpts(_pidOpts);
}

// ── Current filter state ──────────────────────────────────────────────────────
function filterState() {
  return {
    serial: document.getElementById('serialInput').value.trim(),
    pid: document.getElementById('pidInput').value.trim(),
    mode, liveMinutes, startFromTime, toEnabled, toTime,
  };
}

function notifyFilterChange() {
  vscode.postMessage({ type: 'filterUpdate', ...filterState() });
}

// ── Time mode ────────────────────────────────────────────────────────────────
function pad(n) { return String(n).padStart(2, '0'); }
function toLocalIso(date) {
  const off = -date.getTimezoneOffset(), s = off >= 0 ? '+' : '-', abs = Math.abs(off);
  return date.getFullYear() + '-' + pad(date.getMonth()+1) + '-' + pad(date.getDate()) +
    'T' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds()) +
    s + pad(Math.floor(abs/60)) + ':' + pad(abs%60);
}
function toDTLocal(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+
    'T'+pad(d.getHours())+':'+pad(d.getMinutes());
}

function syncModeUI() {
  const liveBtn = document.getElementById('liveModeBtn');
  const startBtn = document.getElementById('startModeBtn');
  const liveCtrl = document.getElementById('liveControls');
  const startCtrl = document.getElementById('startControls');
  const toNowBtn = document.getElementById('toNowBtn');
  const toInput = document.getElementById('toTimeInput');

  liveBtn.classList.toggle('active', mode === 'live');
  startBtn.classList.toggle('active', mode === 'start-from');
  liveCtrl.style.display = mode === 'live' ? '' : 'none';
  startCtrl.style.display = mode === 'start-from' ? '' : 'none';

  if (mode === 'start-from') {
    if (toEnabled) {
      toNowBtn.textContent = 'To \u2715';
      toInput.style.display = '';
      if (!toTime) {
        toTime = toLocalIso(new Date());
        toInput.value = toDTLocal(toTime);
      }
    } else {
      toNowBtn.textContent = 'To Now';
      toInput.style.display = 'none';
    }
  }
}

document.getElementById('liveModeBtn').addEventListener('click', () => {
  mode = 'live'; startFromTime = ''; toEnabled = false; toTime = '';
  document.getElementById('toTimeInput').value = '';
  syncModeUI(); notifyFilterChange();
});
document.getElementById('startModeBtn').addEventListener('click', () => {
  if (mode !== 'start-from') {
    mode = 'start-from';
    const d = new Date(Date.now() - liveMinutes * 60000);
    startFromTime = toLocalIso(d);
    document.getElementById('startTimeInput').value = toDTLocal(startFromTime);
  }
  syncModeUI(); notifyFilterChange();
});
document.getElementById('minutesInput').addEventListener('change', () => {
  const v = Number(document.getElementById('minutesInput').value);
  liveMinutes = isFinite(v) && v > 0 ? Math.round(v) : 15;
  document.getElementById('minutesInput').value = String(liveMinutes);
  notifyFilterChange();
});
document.getElementById('startTimeInput').addEventListener('blur', () => {
  const v = document.getElementById('startTimeInput').value;
  if (v) { startFromTime = toLocalIso(new Date(v)); notifyFilterChange(); }
});
document.getElementById('toNowBtn').addEventListener('click', () => {
  if (!toEnabled) {
    toEnabled = true; toTime = toLocalIso(new Date());
    document.getElementById('toTimeInput').value = toDTLocal(toTime);
  } else {
    toEnabled = false; toTime = '';
    document.getElementById('toTimeInput').value = '';
  }
  syncModeUI(); notifyFilterChange();
});
document.getElementById('toTimeInput').addEventListener('blur', () => {
  const v = document.getElementById('toTimeInput').value;
  if (v) { toTime = toLocalIso(new Date(v)); notifyFilterChange(); }
});

document.getElementById('clearBtn').addEventListener('click', () => {
  mode = 'live'; liveMinutes = 15; startFromTime = ''; toEnabled = false; toTime = '';
  document.getElementById('minutesInput').value = '15';
  document.getElementById('startTimeInput').value = '';
  document.getElementById('toTimeInput').value = '';
  syncModeUI(); notifyFilterChange();
});

// ── Monitor ───────────────────────────────────────────────────────────────────
document.getElementById('startBtn').addEventListener('click', () => {
  if (isRunning) {
    vscode.postMessage({ type: 'stop' });
  } else {
    const serial = document.getElementById('serialInput').value.trim();
    const pid = document.getElementById('pidInput').value.trim();
    if (!pid) {
      const s = document.getElementById('monStatus');
      s.className = 'status error';
      s.textContent = 'PID or package name is required.';
      return;
    }
    vscode.postMessage({ type: 'start', serial, pid });
  }
});

document.getElementById('openChartBtn').addEventListener('click', () => {
  vscode.postMessage({ type: 'openChart', ...filterState() });
});

// ── Incoming messages ─────────────────────────────────────────────────────────
window.addEventListener('message', e => {
  const msg = e.data;
  if (msg.type === 'status') {
    isRunning = msg.running;
    const btn = document.getElementById('startBtn');
    const st = document.getElementById('monStatus');
    if (msg.running) {
      btn.textContent = '\\u23F9 Stop';
      if (msg.error) {
        st.className = 'status error'; st.textContent = msg.error;
      } else {
        st.className = 'status ok';
        st.textContent = 'Monitoring ' + (msg.pid || '') +
          (msg.serial ? ' @ ' + msg.serial : '') +
          (msg.lastPoll ? '  \u2022  ' + msg.lastPoll.slice(11, 19) : '');
      }
    } else {
      btn.textContent = '\\u25B6 Start';
      st.className = 'status'; st.textContent = 'Not monitoring.';
    }
    if (msg.options) setOptions(msg.options);
  }
  if (msg.type === 'options') setOptions(msg.options);
});

vscode.postMessage({ type: 'getOptions' });
</script>
</body>
</html>`;
}

class SidebarProvider {
  constructor(context) {
    this._context = context;
    this._view = null;
  }

  resolveWebviewView(view) {
    this._view = view;
    view.webview.options = { enableScripts: true };
    view.webview.html = getSidebarHtml(view.webview);

    view.webview.onDidReceiveMessage(msg => {
      switch (msg.type) {
        case 'getOptions': {
          try {
            const options = db.getFilterOptions();
            view.webview.postMessage({ type: 'options', options });
          } catch (e) {
            vscode.window.showErrorMessage('meminfo: ' + e.message);
          }
          break;
        }
        case 'start': {
          poller.start(msg.serial, msg.pid, status => {
            try { status.options = db.getFilterOptions(); } catch { /* ignore */ }
            view.webview.postMessage({ type: 'status', ...status });
          });
          break;
        }
        case 'stop': {
          poller.stop();
          break;
        }
        case 'openChart': {
          this._onOpenChart && this._onOpenChart(msg);
          break;
        }
        case 'filterUpdate': {
          this._onFilterUpdate && this._onFilterUpdate(msg);
          break;
        }
      }
    });

    if (poller.isRunning()) {
      view.webview.postMessage({ type: 'status', running: true });
    } else {
      view.webview.postMessage({ type: 'status', running: false });
    }

    const optionTimer = setInterval(() => {
      if (!view.visible) return;
      try {
        const options = db.getFilterOptions();
        view.webview.postMessage({ type: 'options', options });
      } catch { /* db not ready */ }
    }, 5000);

    view.onDidDispose(() => clearInterval(optionTimer));
  }
}

module.exports = { SidebarProvider };
