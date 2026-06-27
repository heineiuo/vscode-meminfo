'use strict';

const { spawnSync } = require('child_process');
const { parseMeminfo } = require('./parser');
const db = require('./db');

const POLL_INTERVAL_MS = 1000;

let _timer = null;
let _statusCallback = null;

function runDumpsys(serial, pid) {
  const args = serial
    ? ['-s', serial, 'shell', 'dumpsys', 'meminfo', pid]
    : ['shell', 'dumpsys', 'meminfo', pid];
  const result = spawnSync('adb', args, { encoding: 'utf8', timeout: 8000 });
  if (result.error || result.status !== 0) return null;
  return result.stdout;
}

function start(serial, pid, onStatus) {
  stop();
  _statusCallback = onStatus;

  function tick() {
    const raw = runDumpsys(serial, pid);
    if (!raw) {
      onStatus({ running: true, serial, pid, error: 'adb error — check device connected' });
      return;
    }
    const m = parseMeminfo(raw);
    db.insertRow(serial, pid, m);
    onStatus({ running: true, serial, pid, lastPoll: new Date().toISOString() });
  }

  tick();
  _timer = setInterval(tick, POLL_INTERVAL_MS);
  onStatus({ running: true, serial, pid });
}

function stop() {
  if (_timer) { clearInterval(_timer); _timer = null; }
  if (_statusCallback) { _statusCallback({ running: false }); _statusCallback = null; }
}

function isRunning() {
  return _timer !== null;
}

module.exports = { start, stop, isRunning };
