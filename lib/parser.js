'use strict';

// Extracted from meminfoweb.js — parses `adb shell dumpsys meminfo <pid>` output

function parseMeminfo(text) {
  const result = {};
  const num = s => {
    if (!s) return null;
    const n = Number(s.replace(/,/g, '').trim());
    return Number.isFinite(n) ? n : null;
  };

  const memMapRows = {
    'Native Heap': 'native_heap',
    'Dalvik Heap': 'dalvik_heap',
    'Dalvik Other': 'dalvik_other',
    Stack: 'stack',
    Ashmem: 'ashmem',
    '.so mmap': 'so_mmap',
    '.jar mmap': 'jar_mmap',
    '.apk mmap': 'apk_mmap',
    '.dex mmap': 'dex_mmap',
    '.oat mmap': 'oat_mmap',
    '.art mmap': 'art_mmap',
    'Other mmap': 'other_mmap',
    Unknown: 'unknown',
  };

  for (const [label, key] of Object.entries(memMapRows)) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = text.match(
      new RegExp(
        `\\s${escaped}\\s+(\\S+)\\s+(\\S+)\\s+(\\S+)\\s+(\\S+)\\s+(\\S+)(?:\\s+(\\S+)\\s+(\\S+)\\s+(\\S+))?`,
      ),
    );
    if (match) {
      result[`${key}_pss`] = num(match[1]);
      result[`${key}_priv_dirty`] = num(match[2]);
      result[`${key}_priv_clean`] = num(match[3]);
      result[`${key}_rss`] = num(match[5]);
      if (match[6] !== undefined) {
        result[`${key}_size`] = num(match[6]);
        result[`${key}_alloc`] = num(match[7]);
        result[`${key}_free`] = num(match[8]);
      }
    }
  }

  {
    const m = text.match(/\s+TOTAL\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)/);
    if (m) {
      result.total_pss = num(m[1]);
      result.total_priv_dirty = num(m[2]);
      result.total_priv_clean = num(m[3]);
      result.total_swap_pss = num(m[4]);
      result.total_rss = num(m[5]);
    }
  }

  for (const [label, key] of [
    ['Java Heap', 'summary_java_heap'],
    ['Native Heap', 'summary_native_heap'],
    ['Code', 'summary_code'],
    ['Stack', 'summary_stack'],
    ['Graphics', 'summary_graphics'],
  ]) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = text.match(new RegExp(`${escaped}:\\s+(\\S+)\\s+(\\S+)`));
    if (m) { result[`${key}_pss`] = num(m[1]); result[`${key}_rss`] = num(m[2]); }
  }
  { const m = text.match(/Private Other:\s+(\S+)/); if (m) result.summary_private_other_pss = num(m[1]); }
  { const m = text.match(/System:\s+(\S+)/); if (m) result.summary_system_pss = num(m[1]); }

  for (const [label, key] of [
    ['Views', 'views'], ['ViewRootImpl', 'view_root_impl'],
    ['AppContexts', 'app_contexts'], ['Activities', 'activities'],
    ['Local Binders', 'local_binders'], ['Proxy Binders', 'proxy_binders'],
    ['Death Recipients', 'death_recipients'], ['WebViews', 'web_views'],
  ]) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = text.match(new RegExp(`${escaped}:\\s+(\\d+)`));
    if (m) result[key] = num(m[1]);
  }

  { const m = text.match(/MEMORY_USED:\s+(\S+)/); if (m) result.sql_memory_used = num(m[1]); }

  return result;
}

module.exports = { parseMeminfo };
