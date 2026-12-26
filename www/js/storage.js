/* =========================================================================
   The Daily Edge — local data layer
   - Everything is stored ON THE PHONE ONLY. No network, no account.
   - Two copies are kept in sync: Android native storage (SharedPreferences via
     the Capacitor Preferences plugin) and the WebView's localStorage. On start,
     whichever copy is newer wins, and the other is repaired from it.
   - Data from the old HTML app (localStorage keys ledger_habit_data_v1/v2) is
     migrated automatically if found, and the old keys are never deleted.
   - Safety snapshots are taken before anything destructive (restore, reset,
     deleting a habit) and once a day automatically.
   ========================================================================= */
(function (global) {
  'use strict';

  var KEY = 'daily_edge_state_v3';
  var SNAP_KEY = 'daily_edge_snapshots_v1';
  var THEME_KEY = 'daily_edge_theme';
  var LEGACY_KEYS = ['ledger_habit_data_v2', 'ledger_habit_data_v1'];
  var LEGACY_THEME = 'ledger_theme';
  var COLORS = ['#4d7c4d', '#c4753a', '#b6483f', '#c79a2c', '#4a6fa5', '#8a5a9e'];
  var MAX_AUTO = 5, MAX_MANUAL = 6;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  var CapExports = global.capacitorExports || null;
  var cap = CapExports && CapExports.Capacitor;
  var isNative = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  var pluginCache = {};
  function plugin(name) {
    if (!CapExports) throw new Error('Capacitor runtime not loaded');
    if (!pluginCache[name]) pluginCache[name] = CapExports.registerPlugin(name);
    return pluginCache[name];
  }

  /* ---------- small helpers ---------- */
  function nowISO() { return new Date().toISOString(); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function firstGrapheme(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return '';
    try {
      if (global.Intl && Intl.Segmenter) {
        var it = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)[Symbol.iterator]().next();
        if (it && it.value) return it.value.segment;
      }
    } catch (e) { /* fall through */ }
    return Array.from(s)[0] || '';
  }

  /* ---------- validation / normalisation (used for imports AND loads) ---------- */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('This is not a valid backup (expected a JSON object).');
    var src = Array.isArray(raw.habits) ? raw : (raw.data && Array.isArray(raw.data.habits) ? raw.data : null);
    if (!src) throw new Error('This file does not look like a Daily Edge backup (no "habits" list found).');

    var seen = {}, habits = [];
    src.habits.forEach(function (h, i) {
      if (!h || typeof h !== 'object') return;
      var name = String(h.name == null ? '' : h.name).trim().slice(0, 80);
      if (!name) return;
      var id = (typeof h.id === 'string' || typeof h.id === 'number') ? String(h.id) : '';
      if (!id || seen[id]) id = 'h' + Date.now() + '_' + i + Math.floor(Math.random() * 1000);
      seen[id] = 1;
      var goal = parseInt(h.goal, 10); if (!(goal >= 1)) goal = 7; if (goal > 7) goal = 7;
      var color = (typeof h.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(h.color)) ? h.color : COLORS[i % COLORS.length];
      habits.push({ id: id, name: name, goal: goal, icon: firstGrapheme(h.icon) || '✨', color: color });
    });

    var logs = {}, srcLogs = (src.logs && typeof src.logs === 'object') ? src.logs : {};
    Object.keys(srcLogs).forEach(function (d) {
      if (!DATE_RE.test(d)) return;
      var day = srcLogs[d];
      if (!day || typeof day !== 'object') return;
      var out = {}, any = false;
      Object.keys(day).forEach(function (id) { if (seen[id] && day[id]) { out[id] = true; any = true; } });
      if (any) logs[d] = out;
    });

    var notes = {}, srcNotes = (src.notes && typeof src.notes === 'object') ? src.notes : {};
    Object.keys(srcNotes).forEach(function (d) {
      if (!DATE_RE.test(d)) return;
      var t = String(srcNotes[d] == null ? '' : srcNotes[d]).trim();
      if (t) notes[d] = t.slice(0, 10000);
    });

    return { habits: habits, logs: logs, notes: notes };
  }

  function summarize(data) {
    var days = Object.keys(data.logs), checks = 0, first = null, last = null;
    days.forEach(function (d) {
      checks += Object.keys(data.logs[d]).length;
      if (!first || d < first) first = d;
      if (!last || d > last) last = d;
    });
    return { habits: data.habits.length, days: days.length, checks: checks, notes: Object.keys(data.notes).length, first: first, last: last };
  }

  function mergeData(cur, inc) {
    var out = clone(cur), ids = {};
    out.habits.forEach(function (h) { ids[h.id] = 1; });
    inc.habits.forEach(function (h) { if (!ids[h.id]) { out.habits.push(clone(h)); ids[h.id] = 1; } });
    Object.keys(inc.logs).forEach(function (d) {
      out.logs[d] = out.logs[d] || {};
      Object.keys(inc.logs[d]).forEach(function (id) { if (ids[id]) out.logs[d][id] = true; });
    });
    Object.keys(inc.notes).forEach(function (d) {
      if (!out.notes[d]) out.notes[d] = inc.notes[d];
      else if (out.notes[d] !== inc.notes[d]) out.notes[d] = out.notes[d] + '\n— imported note —\n' + inc.notes[d];
    });
    return out;
  }

  /* ---------- the store ---------- */
  var Store = {
    data: { habits: [], logs: {}, notes: {} },
    meta: { onboarded: false, lastBackupAt: null, nudgeSnoozeUntil: null },
    rev: 0, locked: false, lockReason: '', ready: false, source: 'none',
    snaps: [], lastSaveError: null, onSaveError: null,
    isNative: isNative, plugin: plugin, helpers: { normalize: normalize, summarize: summarize, firstGrapheme: firstGrapheme, COLORS: COLORS }
  };

  var writeChain = Promise.resolve();
  function nativeSet(k, v) {
    if (!isNative) return Promise.resolve(true);
    writeChain = writeChain.then(function () { return plugin('Preferences').set({ key: k, value: v }); })
      .then(function () { return true; })
      .catch(function (e) { Store.lastSaveError = String((e && e.message) || e); return false; });
    return writeChain;
  }
  function fireSaveError(msg) { Store.lastSaveError = msg; if (typeof Store.onSaveError === 'function') Store.onSaveError(msg); }

  function envelope() { return { v: 3, rev: Store.rev, savedAt: nowISO(), meta: Store.meta, data: Store.data }; }

  Store.commit = function () {
    if (Store.locked) { fireSaveError('Saving is paused to protect your data (see the banner at the top).'); return Promise.resolve(false); }
    Store.rev += 1;
    var s = JSON.stringify(envelope());
    var okLocal = lsSet(KEY, s);
    return nativeSet(KEY, s).then(function (okNative) {
      if (!okLocal && !okNative) { fireSaveError('Could not save to this phone. Free up storage and try again.'); return false; }
      return true;
    });
  };

  function parseEnvelope(str) {
    if (!str) return null;
    try {
      var o = JSON.parse(str);
      if (!o || o.v !== 3 || !o.data) return { error: true };
      return { rev: +o.rev || 0, meta: o.meta || {}, data: normalize(o.data), savedAt: o.savedAt };
    } catch (e) { return { error: true }; }
  }

  function readLegacy() {
    for (var i = 0; i < LEGACY_KEYS.length; i++) {
      var s = lsGet(LEGACY_KEYS[i]);
      if (!s) continue;
      try { return { data: normalize(JSON.parse(s)), key: LEGACY_KEYS[i] }; } catch (e) { /* try next */ }
    }
    return null;
  }

  /* ----- snapshots ----- */
  function persistSnaps() {
    var s = JSON.stringify(Store.snaps);
    var ok = lsSet(SNAP_KEY, s);
    if (!ok && Store.snaps.length > 2) { // storage quota: drop oldest and retry once
      Store.snaps = Store.snaps.slice(0, Store.snaps.length - 1);
      lsSet(SNAP_KEY, JSON.stringify(Store.snaps));
    }
    return nativeSet(SNAP_KEY, JSON.stringify(Store.snaps));
  }
  Store.snapshot = function (reason, kind) {
    kind = kind || 'manual';
    var d = Store.data;
    if (!d.habits.length && !Object.keys(d.logs).length && !Object.keys(d.notes).length) return null;
    var snap = { id: 's' + Date.now() + Math.floor(Math.random() * 1000), at: nowISO(), reason: reason, kind: kind, summary: summarize(d), data: clone(d) };
    Store.snaps.unshift(snap);
    var a = 0, m = 0;
    Store.snaps = Store.snaps.filter(function (s) {
      if (s.kind === 'auto') return ++a <= MAX_AUTO;
      return ++m <= MAX_MANUAL;
    });
    persistSnaps();
    return snap;
  };
  function loadSnaps(nativeStr) {
    function parse(s) { try { var a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    var a = parse(nativeStr), b = parse(lsGet(SNAP_KEY));
    var newest = function (x) { return x.length ? x[0].at : ''; };
    return newest(a) >= newest(b) ? a : b;
  }

  /* ----- init ----- */
  Store.init = function () {
    var info = { source: 'none', migrated: false, warnings: [] };
    var nStr = null, nFailed = false, nSnap = null;

    var step1 = isNative
      ? Promise.all([
          plugin('Preferences').get({ key: KEY }).then(function (r) { nStr = (r && r.value) || null; }).catch(function (e) { nFailed = true; info.warnings.push('native read: ' + ((e && e.message) || e)); }),
          plugin('Preferences').get({ key: SNAP_KEY }).then(function (r) { nSnap = (r && r.value) || null; }).catch(function () {}),
          plugin('Preferences').get({ key: THEME_KEY }).then(function (r) { if (r && r.value) Store.nativeTheme = r.value; }).catch(function () {})
        ])
      : Promise.resolve();

    return step1.then(function () {
      var lStr = lsGet(KEY), cands = [], corrupt = false;
      [['native', nStr], ['webview', lStr]].forEach(function (p) {
        if (!p[1]) return;
        var e = parseEnvelope(p[1]);
        if (e && !e.error) { e.src = p[0]; cands.push(e); } else corrupt = true;
      });
      cands.sort(function (a, b) {
        if (b.rev !== a.rev) return b.rev - a.rev;
        if (a.src === b.src) return 0;
        return a.src === 'native' ? -1 : 1;
      });

      Store.snaps = loadSnaps(nSnap);

      if (cands.length) {
        var best = cands[0];
        Store.data = best.data; Store.rev = best.rev;
        Store.meta = Object.assign({ onboarded: true, lastBackupAt: null, nudgeSnoozeUntil: null }, best.meta);
        Store.source = best.src; info.source = best.src;
        // repair whichever copy is missing or behind
        var s = JSON.stringify(envelope());
        var lRev = (parseEnvelope(lStr) || {}).rev, nRev = (parseEnvelope(nStr) || {}).rev;
        if (!lStr || !(lRev >= best.rev)) lsSet(KEY, s);
        if (isNative && !nFailed && (!nStr || !(nRev >= best.rev))) nativeSet(KEY, s);
      } else if (corrupt) {
        Store.locked = true;
        Store.lockReason = 'Your saved data could not be read. Nothing has been changed or deleted. Open Settings to restore from a backup or an automatic copy.';
        Store.source = 'corrupt';
      } else if (nFailed) {
        Store.locked = true;
        Store.lockReason = 'The phone storage could not be read just now. Saving is paused so nothing gets overwritten. Close and reopen the app to retry.';
        Store.source = 'unreadable';
      } else {
        var legacy = readLegacy();
        if (legacy) {
          Store.data = legacy.data; Store.meta.onboarded = true; Store.rev = 0;
          info.migrated = true; info.source = 'legacy:' + legacy.key; Store.source = 'legacy';
          Store.commit();
        } else {
          Store.source = 'fresh';
        }
      }

      // theme: keep both stores in agreement
      var theme = lsGet(THEME_KEY) || Store.nativeTheme || lsGet(LEGACY_THEME) || 'light';
      Store.theme = theme === 'dark' ? 'dark' : 'light';

      // automatic daily copy
      if (!Store.locked) {
        var lastAuto = null;
        Store.snaps.forEach(function (s) { if (s.kind === 'auto' && (!lastAuto || s.at > lastAuto)) lastAuto = s.at; });
        if (!lastAuto || (Date.now() - Date.parse(lastAuto)) > 20 * 3600 * 1000) Store.snapshot('Automatic daily copy', 'auto');
      }
      Store.ready = true; Store.info = info;
      return info;
    });
  };

  /* ----- theme ----- */
  Store.setTheme = function (t) {
    Store.theme = t;
    lsSet(THEME_KEY, t);
    return nativeSet(THEME_KEY, t);
  };

  /* ----- backup / restore ----- */
  Store.buildBackup = function () {
    return { app: 'the-daily-edge', version: 3, exportedAt: nowISO(), habits: Store.data.habits, logs: Store.data.logs, notes: Store.data.notes };
  };
  Store.parseBackupText = function (text) {
    var obj;
    try { obj = JSON.parse(String(text).replace(/^\uFEFF/, '').trim()); }
    catch (e) { throw new Error('That text is not valid JSON. Make sure you picked the .json backup file (or pasted the whole text).'); }
    var data = normalize(obj);
    return { data: data, summary: summarize(data), exportedAt: obj.exportedAt || null };
  };
  function unlockIfNeeded() {
    if (Store.locked) {
      // keep a raw copy of whatever could not be read, then allow saving again
      var raw = lsGet(KEY); if (raw) lsSet('daily_edge_unreadable_copy', raw);
      Store.locked = false; Store.lockReason = '';
    }
  }
  Store.replaceAll = function (data, reason) {
    Store.snapshot('Before ' + reason, 'manual');
    unlockIfNeeded();
    Store.data = normalize(data); Store.meta.onboarded = true;
    return Store.commit();
  };
  Store.mergeInto = function (data, reason) {
    Store.snapshot('Before ' + reason, 'manual');
    unlockIfNeeded();
    Store.data = normalize(mergeData(Store.data, normalize(data))); Store.meta.onboarded = true;
    return Store.commit();
  };
  Store.reset = function () {
    Store.snapshot('Before resetting all data', 'manual');
    unlockIfNeeded();
    Store.data = { habits: [], logs: {}, notes: {} }; Store.meta.onboarded = false;
    return Store.commit();
  };
  Store.restoreSnapshot = function (id) {
    var s = Store.snaps.filter(function (x) { return x.id === id; })[0];
    if (!s) return Promise.reject(new Error('That copy no longer exists.'));
    Store.snapshot('Before restoring an earlier copy', 'manual');
    unlockIfNeeded();
    Store.data = normalize(clone(s.data)); Store.meta.onboarded = true;
    return Store.commit();
  };
  Store.markBackup = function () { Store.meta.lastBackupAt = nowISO(); return Store.commit(); };
  Store.needsBackupNudge = function () {
    var s = summarize(Store.data);
    if (Store.locked || s.days < 3) return false;
    if (Store.meta.nudgeSnoozeUntil && Date.now() < Date.parse(Store.meta.nudgeSnoozeUntil)) return false;
    if (!Store.meta.lastBackupAt) return true;
    return (Date.now() - Date.parse(Store.meta.lastBackupAt)) > 14 * 86400000;
  };
  Store.snoozeNudge = function (days) { Store.meta.nudgeSnoozeUntil = new Date(Date.now() + days * 86400000).toISOString(); return Store.commit(); };

  global.DE_STORE = Store;
})(window);
