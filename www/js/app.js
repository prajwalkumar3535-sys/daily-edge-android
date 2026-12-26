/* =========================================================================
   The Daily Edge — mobile UI
   Plain JavaScript (no framework, no network). Data lives in DE_STORE.
   ========================================================================= */
(function () {
  'use strict';

  var Store = window.DE_STORE, H = Store.helpers, COLORS = H.COLORS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var D = function () { return Store.data; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- icons ---------- */
  var ICON = {
    track: '<rect x="3" y="3" width="18" height="18" rx="4.5"/><path d="M8 12.5l3 3 5-6"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    stats: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
    journal: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4z"/><path d="M9 9h6M9 13h6"/>',
    habits: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
    moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    tune: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
    up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'
  };
  function svg(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>'; }
  var NAV = [['track', 'Track'], ['calendar', 'Calendar'], ['stats', 'Stats'], ['journal', 'Journal'], ['habits', 'Habits']];
  var EMOJIS = ['⏰', '💧', '🏋️', '📖', '🧘', '🥗', '😴', '🚶', '✍️', '🧠', '💊', '🚭', '🎯', '💰', '📵', '🌞'];
  var DL = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  /* ---------- dates (all LOCAL time — fixes the UTC off-by-one of the old HTML) ---------- */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmt(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function todayStr() { return fmt(new Date()); }
  function dstrOf(y, m, d) { return y + '-' + pad2(m + 1) + '-' + pad2(d); }
  function dayNum(s) { var p = s.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  function fromDayNum(n) { return new Date(n * 86400000).toISOString().slice(0, 10); }
  function addDays(s, n) { return fromDayNum(dayNum(s) + n); }
  function dowMon(s) { return ((dayNum(s) + 3) % 7 + 7) % 7; }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function parseLocal(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function niceDate(s) { return parseLocal(s).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); }
  function monthName(y, m, long) { return new Date(y, m, 1).toLocaleDateString(undefined, long ? { month: 'long', year: 'numeric' } : { month: 'short', year: 'numeric' }); }

  /* ---------- ui state ---------- */
  var now0 = new Date();
  var ui = { view: 'track', mode: 'week', month: { y: now0.getFullYear(), m: now0.getMonth() }, week: null,
    cal: { y: now0.getFullYear(), m: now0.getMonth() }, search: '', searchOpen: false, just: null, lastToday: todayStr() };
  var charts = { trend: null, dow: null, mix: null };

  /* ---------- data helpers ---------- */
  function has(hid, d) { var l = D().logs[d]; return !!(l && l[hid]); }
  function dayDone(d) { var l = D().logs[d] || {}; return D().habits.filter(function (h) { return l[h.id]; }).length; }
  function dayPct(d) { var n = D().habits.length; return n ? Math.round(100 * dayDone(d) / n) : 0; }
  function dayHasAny(d) { var l = D().logs[d]; return !!l && Object.keys(l).length > 0; }

  function habitStreaks(hid) {
    var t = todayStr(), cur = 0, d = t;
    if (!has(hid, d)) d = addDays(d, -1);          // today still pending: streak counts through yesterday
    while (has(hid, d)) { cur++; d = addDays(d, -1); }
    var days = Object.keys(D().logs).filter(function (x) { return D().logs[x][hid]; }).sort(), best = 0, run = 0, prev = null;
    days.forEach(function (x) { run = (prev !== null && dayNum(x) - prev === 1) ? run + 1 : 1; prev = dayNum(x); if (run > best) best = run; });
    return { cur: cur, best: best };
  }
  function allHabitsStreak() {
    var hs = D().habits; if (!hs.length) return 0;
    var all = function (d) { return hs.every(function (h) { return has(h.id, d); }); };
    var d = todayStr(), n = 0;
    if (!all(d)) d = addDays(d, -1);
    while (all(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function firstLogDate() { var min = null; Object.keys(D().logs).forEach(function (d) { if (dayHasAny(d) && (!min || d < min)) min = d; }); return min; }
  function habitCreated(h) { var m = /^h(\d{12,14})$/.exec(h.id); return m ? fmt(new Date(+m[1])) : null; }
  function habitAllTime(h) {
    var t = todayStr(), first = firstLogDate();
    if (!first) return { done: 0, total: 0, pct: 0 };
    var start = first, c = habitCreated(h); if (c && c > start) start = c;
    var own = null, done = 0;
    Object.keys(D().logs).forEach(function (d) { if (d <= t && D().logs[d][h.id]) { done++; if (!own || d < own) own = d; } });
    if (own && own < start) start = own;
    if (start > t) start = t;
    var total = dayNum(t) - dayNum(start) + 1;
    return { done: done, total: total, pct: Math.round(100 * done / total) };
  }
  function monthChunks(y, m) {
    var total = daysInMonth(y, m), out = [];
    for (var s = 1; s <= total; s += 7) out.push({ start: s, len: Math.min(7, total - s + 1) });
    return out;
  }
  function defaultWeek(chunks, y, m) {
    var n = new Date();
    return (n.getFullYear() === y && n.getMonth() === m) ? Math.min(chunks.length - 1, Math.floor((n.getDate() - 1) / 7)) : 0;
  }

  /* ---------- toast / sheets / confetti ---------- */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  var sheetClose = null;
  function sheetOpen() { return !!$('#sheetRoot').firstChild; }
  function openSheet(html) {
    closeSheet();
    var root = $('#sheetRoot');
    root.innerHTML = '<div class="overlay"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div></div>';
    var ov = $('.overlay', root);
    ov.addEventListener('click', function (e) { if (e.target === ov) closeSheet(); });
    return $('.sheet', root);
  }
  function closeSheet() {
    var root = $('#sheetRoot'); if (!root.firstChild) return;
    var cb = sheetClose; sheetClose = null;
    if (cb) cb();                       // runs while the sheet DOM still exists (lets a sheet save on close)
    root.innerHTML = '';
  }
  function ask(o) {
    return new Promise(function (resolve) {
      var btns = o.buttons.map(function (b, i) { return '<button class="btn ' + (b.kind || '') + '" data-v="' + i + '">' + esc(b.label) + '</button>'; }).join('');
      var el = openSheet('<h3>' + esc(o.title) + '</h3>' + (o.body ? '<div class="sub">' + o.body + '</div>' : '') + (o.html || '') + '<div class="actions ' + (o.col ? 'col' : '') + '">' + btns + '</div>');
      var done = false;
      sheetClose = function () { if (!done) { done = true; resolve(null); } };
      $$('[data-v]', el).forEach(function (b) {
        b.addEventListener('click', function () { done = true; var v = o.buttons[+b.getAttribute('data-v')].value; closeSheet(); resolve(v); });
      });
    });
  }
  function confirmSheet(title, body, okLabel, danger) {
    return ask({ title: title, body: body, buttons: [{ label: okLabel, kind: danger ? 'danger' : '', value: true }, { label: 'Cancel', kind: 'ghost', value: null }] }).then(function (v) { return v === true; });
  }
  function fireConfetti() {
    var colors = ['#4d7c4d', '#c4753a', '#c79a2c', '#b6483f'];
    for (var i = 0; i < 26; i++) (function (i) {
      var p = document.createElement('div'); p.className = 'confetti-piece';
      p.style.left = (45 + Math.random() * 10) + 'vw'; p.style.background = colors[i % 4];
      p.style.borderRadius = Math.random() > .5 ? '50%' : '2px';
      document.body.appendChild(p);
      var dx = (Math.random() - .5) * 300, dur = 900 + Math.random() * 600;
      if (p.animate) p.animate([{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: 'translate(' + dx + 'px,' + (window.innerHeight + 40) + 'px) rotate(' + (Math.random() * 720) + 'deg)', opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.2,.6,.4,1)' });
      setTimeout(function () { p.remove(); }, dur + 60);
    })(i);
    toast('All habits done 🎉');
  }

  /* ---------- theme ---------- */
  function applyTheme(t, persist) {
    document.documentElement.setAttribute('data-theme', t);
    $('#themeBtn').innerHTML = svg(t === 'dark' ? 'sun' : 'moon');
    if (persist) Store.setTheme(t);
    if (Store.isNative) {
      try { Store.plugin('SystemBars').setStyle({ style: t === 'dark' ? 'DARK' : 'LIGHT' }).catch(function () {}); } catch (e) { /* ignore */ }
    }
  }
  function chartColors() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return { axis: dark ? '#a3a186' : '#6f6955', grid: dark ? '#35361f' : '#e3dbc9', ring: dark ? '#1c1d15' : '#fffdf8', line: dark ? '#8fbf5f' : '#4d7c4d' };
  }

  /* ---------- banner ---------- */
  function renderBanner() {
    var b = $('#banner');
    if (Store.locked) b.innerHTML = '<div class="banner"><b>Saving is paused</b>' + esc(Store.lockReason) + '</div>';
    else b.innerHTML = '';
  }
  Store.onSaveError = function (msg) { toast(msg); };

  /* ---------- navigation ---------- */
  function buildNav() {
    $('#bottomNav').innerHTML = NAV.map(function (n) {
      return '<button class="nav-btn" data-act="nav" data-view="' + n[0] + '" aria-label="' + n[1] + '">' + svg(n[0]) + '<span>' + n[1] + '</span></button>';
    }).join('');
    $('#settingsBtn').innerHTML = svg('tune');
  }
  function go(view) {
    ui.view = view;
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + view); });
    $$('.nav-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === view); });
    $('#main').scrollTop = 0;
    renderView(view);
  }
  function renderView(v) {
    ({ track: renderTrack, calendar: renderCalendar, stats: renderStats, journal: renderJournal, habits: renderHabits, settings: renderSettings })[v]();
  }
  function renderAll() { renderBanner(); renderView(ui.view); }

  /* =====================================================================
     TRACK
     ===================================================================== */
  function visibleHabits() { var q = ui.search.trim().toLowerCase(); return D().habits.filter(function (h) { return !q || h.name.toLowerCase().indexOf(q) >= 0; }); }

  function renderTrack() {
    var st = $('#main').scrollTop;
    var y = ui.month.y, m = ui.month.m, t = todayStr(), hs = D().habits, chunks = monthChunks(y, m), total = daysInMonth(y, m);
    var wk = ui.week == null ? defaultWeek(chunks, y, m) : Math.min(ui.week, chunks.length - 1);
    var elapsed = 0, possible = 0, done = 0;
    for (var d = 1; d <= total; d++) {
      var ds = dstrOf(y, m, d);
      if (ds <= t) { elapsed++; hs.forEach(function (h) { possible++; if (has(h.id, ds)) done++; }); }
    }
    var pct = possible ? Math.round(100 * done / possible) : 0;

    var isCur = (y === new Date().getFullYear() && m === new Date().getMonth());
    var monthWord = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long' });
    var top = '<div class="monthbar">' +
      '<button class="ibtn" data-act="month-prev" aria-label="Previous month">' + svg('left') + '</button>' +
      '<div class="mtitle"><span class="eyebrow">month grid</span><h2>' + esc(monthName(y, m, true)) + '</h2></div>' +
      '<button class="ibtn" data-act="month-next" aria-label="Next month">' + svg('right') + '</button>' +
      (isCur ? '' : '<button class="pill" data-act="month-today">Today</button>') +
      (hs.length ? '<button class="ibtn' + (ui.searchOpen ? ' on' : '') + '" data-act="search-toggle" aria-label="Search habits">' + svg('search') + '</button>' : '') + '</div>' +
      '<div class="progress"><div class="top"><span>' + esc(monthWord) + ' progress</span><span>' + pct + '%</span></div>' +
      '<div class="bar-bg"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="pstats"><span><b>' + done + '</b> done</span><span><b>' + (possible - done) + '</b> missed</span><span><b>' + hs.length + '</b> habits</span><span>day <b>' + elapsed + '</b>/' + total + '</span></div></div>';

    if (Store.needsBackupNudge()) {
      top += '<div class="nudge"><span class="txt"><b>No recent backup</b></span>' +
        '<button class="pill" data-act="go-settings">Back up</button><button class="pill" data-act="dismiss-nudge" aria-label="Remind me later">✕</button></div>';
    }
    if (hs.length) {
      top += '<div class="chips" role="tablist">' + chunks.map(function (c, i) {
        return '<button class="chip' + (ui.mode === 'week' && i === wk ? ' on' : '') + '" data-act="week" data-w="' + i + '"><b>W' + (i + 1) + '</b><small>' + c.start + (c.len > 1 ? '–' + (c.start + c.len - 1) : '') + '</small></button>';
      }).join('') + '<button class="chip' + (ui.mode === 'month' ? ' on' : '') + '" data-act="mode-month"><b>All</b><small>month</small></button></div>';
    }
    $('#trackTop').innerHTML = top;
    $('.searchbox').style.display = (hs.length && ui.searchOpen) ? '' : 'none';

    var body;
    if (!hs.length) body = '<div class="panel"><div class="empty">No habits yet — add your first one.</div><button class="btn block" data-act="nav" data-view="habits">Add a habit</button></div>';
    else if (!visibleHabits().length) body = '<div class="empty">No habits match your search.</div>';
    else body = ui.mode === 'week' ? weekBody(y, m, chunks, wk, t) : monthBody(y, m, chunks, t);
    $('#trackBody').innerHTML = body;
    ui.just = null;
    $('#main').scrollTop = st;
  }

  function weekBody(y, m, chunks, wk, t) {
    var ch = chunks[wk], cols = '', sum = 0, cnt = 0, i;
    for (i = 0; i < 7; i++) {
      if (i >= ch.len) { cols += '<div class="dcol blank"><span class="dl">-</span><span class="dn">0</span><span class="dp">0</span></div>'; continue; }
      var day = ch.start + i, ds = dstrOf(y, m, day), p = null;
      if (ds <= t) { p = dayPct(ds); sum += p; cnt++; }
      cols += '<div class="dcol' + (ds === t ? ' today' : '') + '" style="' + (p !== null ? 'background:rgba(var(--moss-rgb),' + (p / 100 * .35).toFixed(2) + ')' : '') + '">' +
        '<span class="dl">' + DL[dowMon(ds)] + '</span><span class="dn">' + day + '</span><span class="dp">' + (p === null ? '—' : p + '%') + '</span></div>';
    }
    var html = '<div class="daystrip"><div class="ds-head"><span class="eyebrow">Daily %</span><span class="avg">' +
      (cnt ? 'Week ' + (wk + 1) + ' avg ' + Math.round(sum / cnt) + '%' : 'Week ' + (wk + 1)) + '</span></div><div class="dcols">' + cols + '</div></div>';

    visibleHabits().forEach(function (h) {
      var s = habitStreaks(h.id), wkDone = 0, circles = '';
      for (var j = 0; j < 7; j++) {
        if (j >= ch.len) { circles += '<span class="dc blank"></span>'; continue; }
        var dn = ch.start + j, dd = dstrOf(y, m, dn), on = has(h.id, dd), fut = dd > t;
        if (on) wkDone++;
        circles += '<button class="dc' + (on ? ' done' : '') + (dd === t ? ' today' : '') + (ui.just === h.id + '|' + dd ? ' pop' : '') + '" data-act="toggle" data-h="' + esc(h.id) + '" data-d="' + dd + '"' +
          ' aria-pressed="' + on + '" aria-label="' + esc(h.name) + ', ' + esc(niceDate(dd)) + '"' + (fut ? ' disabled' : '') + '><span>' + dn + '</span></button>';
      }
      html += '<article class="hcard" style="--hc:' + esc(h.color) + '"><div class="hhead"><span class="hicon">' + esc(h.icon) + '</span>' +
        '<div class="hmeta"><div class="hname">' + esc(h.name) + ' <span class="gpill">' + h.goal + '/wk</span></div>' +
        '<div class="hstreak">' + (s.cur > 0 ? '<span class="fire">🔥 ' + s.cur + 'd</span>' : '0d') + ' · best ' + s.best + 'd</div></div>' +
        '<div class="wkbadge">' + wkDone + '/' + ch.len + '</div></div><div class="dgrid">' + circles + '</div></article>';
    });
    return html;
  }

  function monthBody(y, m, chunks, t) {
    var sum = 0, cnt = 0;
    var lab = '<div class="mgrid">' + chunks.map(function (c, i) {
      return '<div class="mweek" style="flex:' + c.len + ' 1 0" data-act="goto-week" data-w="' + i + '"><span class="mwl">W' + (i + 1) + '</span></div>';
    }).join('') + '</div>';
    var pc = '<div class="mgrid">' + chunks.map(function (c, i) {
      var cells = '';
      for (var d = c.start; d < c.start + c.len; d++) {
        var ds = dstrOf(y, m, d), p = ds <= t ? dayPct(ds) : null;
        if (p !== null) { sum += p; cnt++; }
        cells += '<i class="mc pc' + (ds === t ? ' today' : '') + (p === null ? ' fut' : '') + '" style="background:' + (p === null ? 'var(--panel-2)' : 'rgba(var(--moss-rgb),' + (.08 + p / 100 * .8).toFixed(2) + ')') + '"></i>';
      }
      return '<div class="mweek" style="flex:' + c.len + ' 1 0" data-act="goto-week" data-w="' + i + '">' + cells + '</div>';
    }).join('') + '</div>';
    var html = '<div class="daystrip"><div class="ds-head"><span class="eyebrow">Daily %</span><span class="avg">' + (cnt ? 'Month avg ' + Math.round(sum / cnt) + '%' : '—') + '</span></div>' + lab + pc + '</div>' +
      '<div class="tapnote">Tap any week to open it and tick days.</div>';
    visibleHabits().forEach(function (h) {
      var done = 0, elapsed = 0, groups = chunks.map(function (c, i) {
        var cells = '';
        for (var d = c.start; d < c.start + c.len; d++) {
          var ds = dstrOf(y, m, d), on = has(h.id, ds), fut = ds > t;
          if (!fut) elapsed++;
          if (on) done++;
          cells += '<i class="mc' + (on ? ' done' : '') + (fut ? ' fut' : '') + (ds === t ? ' today' : '') + '"></i>';
        }
        return '<div class="mweek" style="flex:' + c.len + ' 1 0" data-act="goto-week" data-w="' + i + '">' + cells + '</div>';
      }).join('');
      html += '<article class="mrow" style="--hc:' + esc(h.color) + '"><div class="hhead"><span class="hicon">' + esc(h.icon) + '</span>' +
        '<div class="hmeta"><div class="hname">' + esc(h.name) + '</div></div><div class="wkbadge">' + done + '/' + elapsed + '</div></div><div class="mgrid">' + groups + '</div></article>';
    });
    return html;
  }

  function toggleDay(hid, ds) {
    var logs = D().logs;
    if (has(hid, ds)) { delete logs[ds][hid]; if (!Object.keys(logs[ds]).length) delete logs[ds]; }
    else { logs[ds] = logs[ds] || {}; logs[ds][hid] = true; }
    Store.commit();
    var hs = D().habits;
    if (has(hid, ds) && hs.length && hs.every(function (h) { return has(h.id, ds); })) fireConfetti();
  }

  /* =====================================================================
     CALENDAR + DAY SHEET
     ===================================================================== */
  function renderCalendar() {
    var y = ui.cal.y, m = ui.cal.m, t = todayStr(), hs = D().habits, off = (new Date(y, m, 1).getDay() + 6) % 7, total = daysInMonth(y, m), i;
    var cells = DL.map(function (d) { return '<div class="cal-dow">' + d + '</div>'; }).join('');
    for (i = 0; i < off; i++) cells += '<div class="cal-cell empty"></div>';
    for (var d = 1; d <= total; d++) {
      var ds = dstrOf(y, m, d), fut = ds > t, p = hs.length ? dayDone(ds) / hs.length : 0;
      var cls = fut || !hs.length ? '' : (p >= 1 ? ' p3' : p >= .5 ? ' p2' : p > 0 ? ' p1' : '');
      cells += '<button class="cal-cell' + cls + (ds === t ? ' today' : '') + '" data-act="open-day" data-d="' + ds + '"' + (fut ? ' disabled' : '') + ' aria-label="' + esc(niceDate(ds)) + '"><span>' + d + '</span>' +
        (D().notes[ds] ? '<i class="dot"></i>' : '') + '</button>';
    }
    $('#view-calendar').innerHTML =
      '<div class="panel"><div class="monthbar"><button class="ibtn" data-act="cal-prev" aria-label="Previous month">' + svg('left') + '</button>' +
      '<div class="mtitle"><span class="eyebrow">monthly view</span><h2>' + esc(monthName(y, m, true)) + '</h2></div>' +
      '<button class="ibtn" data-act="cal-next" aria-label="Next month">' + svg('right') + '</button>' + ((y === new Date().getFullYear() && m === new Date().getMonth()) ? '' : '<button class="pill" data-act="cal-today">Today</button>') + '</div>' +
      '<div class="cal-grid">' + cells + '</div>' +
      '<div class="legend"><span>less</span><span class="sq" style="background:var(--panel-2)"></span><span class="sq" style="background:var(--moss-soft)"></span>' +
      '<span class="sq" style="background:rgba(var(--moss-rgb),.6)"></span><span class="sq" style="background:var(--moss)"></span><span>more</span>' +
      '<span style="flex-basis:100%">● amber dot = day has a note. Tap a day to edit its habits and note.</span></div></div>';
  }

  var dayOpenDate = null;
  function openDaySheet(ds) {
    dayOpenDate = ds;
    var hs = D().habits;
    var rows = hs.map(function (h) {
      return '<button class="dayrow" style="--hc:' + esc(h.color) + '" data-act="day-toggle" data-h="' + esc(h.id) + '" data-d="' + ds + '"><span class="chk' + (has(h.id, ds) ? ' done' : '') + '"></span><span class="tx">' + esc(h.icon) + ' ' + esc(h.name) + '</span></button>';
    }).join('') || '<div class="empty">No habits yet.</div>';
    var el = openSheet('<h3>' + esc(niceDate(ds)) + '</h3><div class="sub">Tap a habit to mark it done or not done for this day.</div>' + rows +
      '<div class="hform"><label for="dayNote">Journal note</label></div><textarea id="dayNote" placeholder="What happened today? Anything worth remembering…">' + esc(D().notes[ds] || '') + '</textarea>' +
      '<div class="actions"><button class="btn" data-act="day-save">Save &amp; close</button></div>');
    sheetClose = function () { saveNote(ds, ($('#dayNote', el) || {}).value); dayOpenDate = null; };
  }
  function saveNote(ds, val) {
    val = String(val == null ? '' : val).trim();
    var cur = D().notes[ds] || '';
    if (val === cur) return;
    if (val) D().notes[ds] = val; else delete D().notes[ds];
    Store.commit(); toast(val ? 'Note saved' : 'Note removed');
    setTimeout(renderAll, 0);
  }

  /* =====================================================================
     STATS
     ===================================================================== */
  function destroyCharts() { ['trend', 'dow', 'mix'].forEach(function (k) { if (charts[k]) { charts[k].destroy(); charts[k] = null; } }); }

  function renderStats() {
    destroyCharts();
    var t = todayStr(), hs = D().habits, i, possible = 0, done = 0, checks = 0;
    for (i = 0; i < 30; i++) { var ds = addDays(t, -i); hs.forEach(function (h) { possible++; if (has(h.id, ds)) done++; }); }
    Object.keys(D().logs).forEach(function (d) { checks += Object.keys(D().logs[d]).length; });
    var ranked = hs.map(function (h) { var a = habitAllTime(h); return { h: h, pct: a.pct, done: a.done }; }).sort(function (a, b) { return b.pct - a.pct || b.done - a.done; });
    var rate = possible ? Math.round(100 * done / possible) : 0;
    var mixData = hs.map(function (h) { var c = 0; Object.keys(D().logs).forEach(function (d) { if (D().logs[d][h.id]) c++; }); return c; });
    var mixOk = mixData.some(function (v) { return v > 0; });

    $('#view-stats').innerHTML =
      '<div class="stat-grid">' +
      '<div class="sum"><span class="num">' + hs.length + '</span><span class="lbl">Active habits</span></div>' +
      '<div class="sum"><span class="num">' + rate + '%</span><span class="lbl">30-day completion</span></div>' +
      '<div class="sum"><span class="num">' + allHabitsStreak() + '</span><span class="lbl">Day streak, all habits</span></div>' +
      '<div class="sum"><span class="num">' + checks + '</span><span class="lbl">Total check-ins</span></div>' +
      '<div class="sum wide"><span class="num" style="font-size:19px;line-height:1.3">' + (ranked.length && ranked[0].done ? esc(ranked[0].h.icon + ' ' + ranked[0].h.name) : '—') + '</span><span class="lbl">Most consistent habit</span></div></div>' +
      '<div class="panel"><span class="eyebrow">trend</span><h2 class="ptitle" style="margin:2px 0 12px">Weekly completion — last 8 weeks</h2><div class="chart-box"><canvas id="trendChart"></canvas></div></div>' +
      '<div class="panel"><span class="eyebrow">consistency</span><h2 class="ptitle" style="margin:2px 0 6px">Habit ranking, all-time</h2>' +
      (ranked.length ? '<ul class="rank">' + ranked.map(function (r) {
        return '<li style="--hc:' + esc(r.h.color) + '"><span class="nm">' + esc(r.h.icon + ' ' + r.h.name) + '</span><div class="bar-bg"><div class="bar-fill" style="width:' + r.pct + '%"></div></div><span class="pct">' + r.pct + '%</span></li>';
      }).join('') + '</ul>' : '<div class="empty">Add habits to see rankings.</div>') + '</div>' +
      '<div class="panel"><span class="eyebrow">breakdown</span><h2 class="ptitle" style="margin:2px 0 12px">Completions by day of week</h2><div class="chart-box"><canvas id="dowChart"></canvas></div></div>' +
      '<div class="panel"><span class="eyebrow">mix</span><h2 class="ptitle" style="margin:2px 0 12px">Share of check-ins by habit</h2>' +
      (mixOk ? '<div class="chart-box tall"><canvas id="mixChart"></canvas></div>' : '<div class="empty">Tick some habits to see the mix.</div>') + '</div>';

    if (!window.Chart) { return; }
    var c = chartColors();
    Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
    Chart.defaults.font.size = 11;
    // trend: 8 Monday-based weeks
    var wkStart = addDays(t, -dowMon(t)), labels = [], vals = [], w, k;
    for (w = 7; w >= 0; w--) {
      var s = addDays(wkStart, -7 * w), pp = 0, dd = 0;
      for (k = 0; k < 7; k++) { var x = addDays(s, k); if (x > t) continue; hs.forEach(function (h) { pp++; if (has(h.id, x)) dd++; }); }
      var sd = parseLocal(s); labels.push(sd.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })); vals.push(pp ? Math.round(100 * dd / pp) : 0);
    }
    charts.trend = new Chart($('#trendChart').getContext('2d'), {
      type: 'line',
      data: { labels: labels, datasets: [{ label: 'Completion %', data: vals, borderColor: c.line, backgroundColor: 'rgba(77,124,77,.15)', fill: true, tension: .35, pointRadius: 3.5, pointBackgroundColor: c.line, borderWidth: 2.5 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { y: { min: 0, max: 100, ticks: { color: c.axis, callback: function (v) { return v + '%'; }, stepSize: 25 }, grid: { color: c.grid } }, x: { ticks: { color: c.axis, maxRotation: 0, autoSkip: true, maxTicksLimit: 5 }, grid: { display: false } } } }
    });
    var counts = [0, 0, 0, 0, 0, 0, 0];
    Object.keys(D().logs).forEach(function (d) { counts[dowMon(d)] += Object.keys(D().logs[d]).length; });
    charts.dow = new Chart($('#dowChart').getContext('2d'), {
      type: 'bar',
      data: { labels: DL, datasets: [{ label: 'Check-ins', data: counts, backgroundColor: '#c4753a', borderRadius: 6, maxBarThickness: 36 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { color: c.axis, precision: 0 }, grid: { color: c.grid } }, x: { ticks: { color: c.axis }, grid: { display: false } } } }
    });
    if (mixOk) {
      charts.mix = new Chart($('#mixChart').getContext('2d'), {
        type: 'doughnut',
        data: { labels: hs.map(function (h) { return h.icon + ' ' + h.name; }), datasets: [{ data: mixData, backgroundColor: hs.map(function (h) { return h.color; }), borderColor: c.ring, borderWidth: 3 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: c.axis, boxWidth: 12, padding: 10 } } } }
      });
    }
  }

  /* =====================================================================
     JOURNAL
     ===================================================================== */
  function renderJournal() {
    var days = Object.keys(D().notes).sort().reverse(), n = D().habits.length;
    $('#view-journal').innerHTML =
      '<div class="panel"><span class="eyebrow">notes</span><h2 class="ptitle" style="margin:2px 0 12px">Daily journal</h2>' +
      '<button class="btn block" data-act="open-day" data-d="' + todayStr() + '">Write today’s note</button></div>' +
      (days.length ? days.map(function (d) {
        return '<button class="jcard" data-act="open-day" data-d="' + d + '"><div class="jd"><span>' + esc(niceDate(d)) + '</span><span>' + dayDone(d) + '/' + n + ' habits</span></div><div class="jt">' + esc(D().notes[d]) + '</div></button>';
      }).join('') : '<div class="empty">No journal entries yet. Tap “Write today’s note”, or open a day in the Calendar.</div>');
  }

  /* =====================================================================
     HABITS (create / edit / reorder / delete)
     ===================================================================== */
  function habitFormHTML(h) {
    h = h || {};
    var color = h.color || COLORS[0], icon = h.icon || '✨', goal = h.goal || 7;
    var list = COLORS.indexOf(color) < 0 ? COLORS.concat([color]) : COLORS;
    return '<div class="hform"><label>Icon (tap one or type your own emoji)</label>' +
      '<input type="text" class="f-icon" value="' + esc(icon) + '" aria-label="Icon" autocomplete="off">' +
      '<div class="emojis" style="margin-top:8px">' + EMOJIS.map(function (e) { return '<button type="button" class="emo" data-act="emoji" data-e="' + e + '">' + e + '</button>'; }).join('') + '</div>' +
      '<label>Name</label><input type="text" class="f-name" maxlength="80" placeholder="e.g. Read 10 pages" value="' + esc(h.name || '') + '" autocomplete="off" enterkeyhint="done">' +
      '<label>Weekly goal (days per week)</label><div class="stepper"><button type="button" class="ibtn" data-act="goal-step" data-step="-1" aria-label="Fewer days">−</button>' +
      '<input type="number" class="f-goal" inputmode="numeric" min="1" max="7" value="' + goal + '"><button type="button" class="ibtn" data-act="goal-step" data-step="1" aria-label="More days">+</button></div>' +
      '<label>Colour</label><div class="swatches">' + list.map(function (c) { return '<button type="button" class="swatch' + (c === color ? ' sel' : '') + '" data-act="swatch" data-c="' + esc(c) + '" style="background:' + esc(c) + '" aria-label="Colour"></button>'; }).join('') + '</div></div>';
  }
  function readForm(root) {
    var goal = parseInt($('.f-goal', root).value, 10); if (!(goal >= 1)) goal = 7; if (goal > 7) goal = 7;
    var sel = $('.swatch.sel', root);
    return { name: $('.f-name', root).value.trim(), icon: H.firstGrapheme($('.f-icon', root).value) || '✨', goal: goal, color: sel ? sel.getAttribute('data-c') : COLORS[0] };
  }

  function renderHabits() {
    var hs = D().habits;
    $('#habitList').innerHTML = (hs.length ? '' : '<div class="panel"><div class="empty">No habits yet. Add your first one below.</div></div>') +
      hs.map(function (h, i) {
        return '<div class="hrow" style="--hc:' + esc(h.color) + '"><span class="hicon">' + esc(h.icon) + '</span>' +
          '<div class="hmeta"><div class="hname">' + esc(h.name) + ' <span class="gpill">' + h.goal + '/wk</span></div></div>' +
          '<div class="acts"><button class="ibtn" data-act="habit-up" data-h="' + esc(h.id) + '" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + svg('up') + '</button>' +
          '<button class="ibtn" data-act="habit-down" data-h="' + esc(h.id) + '" aria-label="Move down"' + (i === hs.length - 1 ? ' disabled' : '') + '>' + svg('down') + '</button>' +
          '<button class="ibtn" data-act="habit-edit" data-h="' + esc(h.id) + '" aria-label="Edit">' + svg('edit') + '</button>' +
          '<button class="ibtn del" data-act="habit-delete" data-h="' + esc(h.id) + '" aria-label="Delete">' + svg('trash') + '</button></div></div>';
      }).join('');
  }
  function addHabit() {
    var root = $('#addForm'), f = readForm(root);
    if (!f.name) { toast('Give the habit a name first'); $('.f-name', root).focus(); return; }
    D().habits.push({ id: 'h' + Date.now(), name: f.name, goal: f.goal, icon: f.icon, color: f.color });
    Store.commit(); resetAddForm(); renderHabits(); toast('Habit added');
  }
  function resetAddForm() { $('#addForm').innerHTML = habitFormHTML() + '<div class="actions" style="margin-top:16px"><button class="btn block" data-act="habit-add">Add habit</button></div>'; }
  function findHabit(id) { return D().habits.filter(function (h) { return h.id === id; })[0]; }
  function editHabit(id) {
    var h = findHabit(id); if (!h) return;
    var el = openSheet('<h3>Edit habit</h3><div id="editForm">' + habitFormHTML(h) + '</div><div class="actions"><button class="btn ghost" data-act="sheet-cancel">Cancel</button><button class="btn" data-act="habit-save" data-h="' + esc(id) + '">Save</button></div>');
    return el;
  }
  async function deleteHabit(id) {
    var h = findHabit(id); if (!h) return;
    var ok = await confirmSheet('Delete “' + h.name + '”?', 'This removes the habit and all of its history. A safety copy is kept under Settings → Safety copies.', 'Delete habit', true);
    if (!ok) return;
    Store.snapshot('Before deleting “' + h.name + '”', 'manual');
    D().habits = D().habits.filter(function (x) { return x.id !== id; });
    Object.keys(D().logs).forEach(function (d) { delete D().logs[d][id]; if (!Object.keys(D().logs[d]).length) delete D().logs[d]; });
    Store.commit(); renderAll(); toast('Habit deleted');
  }
  function moveHabit(id, delta) {
    var a = D().habits, i = a.findIndex ? a.findIndex(function (h) { return h.id === id; }) : -1, j = i + delta;
    if (i < 0 || j < 0 || j >= a.length) return;
    var tmp = a[i]; a[i] = a[j]; a[j] = tmp; Store.commit(); renderHabits();
  }

  /* =====================================================================
     SETTINGS · BACKUP · RESTORE · EXPORT
     ===================================================================== */
  function fmtWhen(iso) { try { return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return '—'; } }

  function renderSettings() {
    var s = H.summarize(D()), dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var snaps = Store.snaps.slice(0, 8).map(function (x) {
      return '<div class="snap"><div class="sm"><b>' + esc(x.reason) + '</b>' + esc(fmtWhen(x.at)) + ' · ' + x.summary.habits + ' habits, ' + x.summary.checks + ' check-ins</div>' +
        '<button class="pill" data-act="snap-restore" data-id="' + esc(x.id) + '">Restore</button></div>';
    }).join('') || '<div class="muted">No safety copies yet. One is made automatically each day and before anything destructive.</div>';
    $('#view-settings').innerHTML =
      '<div class="panel"><span class="eyebrow">settings</span><h2 class="ptitle" style="margin:2px 0 12px">Appearance</h2>' +
      '<div class="seg" style="margin:0"><button class="' + (dark ? '' : 'on') + '" data-act="theme-set" data-t="light">Light</button><button class="' + (dark ? 'on' : '') + '" data-act="theme-set" data-t="dark">Dark</button></div></div>' +
      '<div class="panel set-sec"><h3>Backup &amp; restore</h3><p class="muted">Your data only lives on this phone. Export a backup now and then — it is the only protection if the phone is lost, reset or the app is uninstalled.</p>' +
      '<div class="grid2"><button class="btn" data-act="export-json">Export backup</button><button class="btn ghost" data-act="restore-file">Restore backup</button></div>' +
      '<div class="grid2" style="margin-top:10px"><button class="btn ghost" data-act="copy-backup">Copy as text</button><button class="btn ghost" data-act="paste-backup">Paste backup text</button></div>' +
      '<div class="kv" style="margin-top:12px"><span>Last backup exported</span><b>' + (Store.meta.lastBackupAt ? esc(fmtWhen(Store.meta.lastBackupAt)) : 'Never') + '</b></div>' +
      '<p class="muted" style="margin:10px 0 0">Tip: “Export backup” opens the Android share sheet — save it to Files/Drive, or send it to yourself. To move data from the old HTML tracker, export JSON there, then use “Restore backup” here.</p></div>' +
      '<div class="panel set-sec"><h3>Spreadsheet export</h3><p class="muted">One row per day, one column per habit (1 = done).</p><button class="btn ghost block" data-act="export-csv">Export CSV</button></div>' +
      '<div class="panel set-sec"><h3>Safety copies</h3><p class="muted">Automatic copies kept on this phone so a mistake can be undone.</p>' + snaps + '</div>' +
      '<div class="panel set-sec"><h3>Your data</h3>' +
      '<div class="kv"><span>Habits</span><b>' + s.habits + '</b></div><div class="kv"><span>Days with check-ins</span><b>' + s.days + '</b></div>' +
      '<div class="kv"><span>Total check-ins</span><b>' + s.checks + '</b></div><div class="kv"><span>Journal notes</span><b>' + s.notes + '</b></div>' +
      '<div class="kv"><span>Stored</span><b>' + (Store.isNative ? 'On this phone (app storage)' : 'In this browser (preview)') + '</b></div>' +
      '<div class="kv"><span>Internet use</span><b>None</b></div></div>' +
      '<div class="panel set-sec"><h3>Danger zone</h3><p class="muted">Deletes every habit, check-in and note. A safety copy is kept first.</p><button class="btn danger block" data-act="reset-all">Reset all data</button></div>' +
      '<div class="muted" style="text-align:center;padding:4px 0 10px">The Daily Edge · private, offline habit tracker</div>';
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  async function deliverFile(name, text, mime, title) {
    if (Store.isNative) {
      var FS = Store.plugin('Filesystem'), Share = Store.plugin('Share');
      await FS.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
      var u = await FS.getUri({ path: name, directory: 'CACHE' });
      try { await Share.share({ title: name, dialogTitle: title || 'Save file', url: u.uri }); return true; }
      catch (e) { if (/cancel/i.test(String((e && e.message) || e))) return false; throw e; }
    }
    download(name, text, mime); return true;
  }
  async function exportJson() {
    try {
      var ok = await deliverFile('the-daily-edge-backup-' + todayStr() + '.json', JSON.stringify(Store.buildBackup(), null, 2), 'application/json', 'Save or send your backup');
      if (ok) { await Store.markBackup(); toast('Backup exported'); renderAll(); }
    } catch (e) { toast('Could not export: ' + ((e && e.message) || e)); }
  }
  async function exportCsv() {
    var days = Object.keys(D().logs).sort(), hs = D().habits;
    var csv = 'date,' + hs.map(function (h) { return '"' + h.name.replace(/"/g, '""') + '"'; }).join(',') + '\n';
    days.forEach(function (d) { csv += [d].concat(hs.map(function (h) { return D().logs[d][h.id] ? 1 : 0; })).join(',') + '\n'; });
    try { if (await deliverFile('the-daily-edge-export-' + todayStr() + '.csv', csv, 'text/csv', 'Save or send CSV')) toast('CSV exported'); }
    catch (e) { toast('Could not export: ' + ((e && e.message) || e)); }
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? res() : rej(new Error('copy blocked')); } catch (e) { rej(e); } ta.remove();
    });
  }
  async function copyBackup() {
    try { await copyText(JSON.stringify(Store.buildBackup())); await Store.markBackup(); toast('Backup text copied'); renderAll(); }
    catch (e) { toast('Could not copy — use Export backup instead'); }
  }
  function pasteBackup() {
    var el = openSheet('<h3>Paste backup text</h3><div class="sub">Paste the full text of a backup (it starts with “{”).</div><textarea id="pasteBox" placeholder="Paste here…" style="min-height:160px"></textarea>' +
      '<div class="actions"><button class="btn ghost" data-act="sheet-cancel">Cancel</button><button class="btn" data-act="paste-go">Read backup</button></div>');
    setTimeout(function () { var b = $('#pasteBox', el); if (b) b.focus(); }, 50);
  }
  function readFileText(f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = function () { rej(r.error || new Error('Could not read that file')); }; r.readAsText(f); }); }

  async function handleBackupText(text) {
    var P;
    try { P = Store.parseBackupText(text); }
    catch (e) { await ask({ title: 'Can’t use that file', body: esc(e.message), buttons: [{ label: 'OK', value: true }] }); return; }
    var cur = H.summarize(D()), line = function (s) { return s.habits + ' habits<br>' + s.checks + ' check-ins on ' + s.days + ' days<br>' + s.notes + ' notes' + (s.first ? '<br>' + esc(s.first) + ' → ' + esc(s.last) : ''); };
    var choice = await ask({
      title: 'Restore this backup?',
      body: P.exportedAt ? 'Exported ' + esc(fmtWhen(P.exportedAt)) : 'Backup file read successfully.',
      html: '<div class="cmp"><div><b>In the backup</b>' + line(P.summary) + '</div><div><b>On this phone now</b>' + line(cur) + '</div></div>' +
        '<div class="muted">“Replace” swaps your current data for the backup. “Merge” keeps everything you have and adds what is missing. A safety copy is saved first either way.</div>',
      col: true,
      buttons: [{ label: 'Replace my data', value: 'replace' }, { label: 'Merge into my data', kind: 'ghost', value: 'merge' }, { label: 'Cancel', kind: 'ghost', value: null }]
    });
    if (!choice) return;
    try {
      await (choice === 'replace' ? Store.replaceAll(P.data, 'restoring a backup') : Store.mergeInto(P.data, 'merging a backup'));
      ui.week = null; renderAll(); toast(choice === 'replace' ? 'Backup restored' : 'Backup merged');
    } catch (e) { toast('Restore failed: ' + ((e && e.message) || e)); }
  }

  async function resetAll() {
    var ok = await confirmSheet('Reset everything?', 'This deletes all habits, check-ins and notes on this phone. A safety copy is kept first, so you can undo it from Settings → Safety copies.', 'Delete everything', true);
    if (!ok) return;
    await Store.reset(); ui.week = null; renderAll(); toast('All data cleared'); maybeOnboard();
  }

  /* ---------- first-run / empty welcome ---------- */
  function maybeOnboard() {
    if (Store.locked || Store.meta.onboarded) return;
    if (D().habits.length || Object.keys(D().logs).length) { Store.meta.onboarded = true; Store.commit(); return; }
    ask({
      title: 'Welcome to The Daily Edge',
      body: 'Everything stays on this phone — no account, no internet. How would you like to start?',
      col: true,
      buttons: [{ label: 'Restore a backup', value: 'restore' }, { label: 'Start with sample habits', kind: 'ghost', value: 'sample' }, { label: 'Start empty', kind: 'ghost', value: 'empty' }]
    }).then(function (v) {
      if (v === 'sample') {
        D().habits = [['Wake up at 6AM', 7, '⏰', 0], ['Drink 3L Water', 7, '💧', 4], ['Gym Workout', 5, '🏋️', 2], ['Read 10 Pages', 7, '📖', 1], ['Meditation', 7, '🧘', 5]]
          .map(function (a, i) { return { id: 'h' + (Date.now() + i), name: a[0], goal: a[1], icon: a[2], color: COLORS[a[3]] }; });
      }
      Store.meta.onboarded = true; Store.commit(); renderAll();
      if (v === 'restore') $('#fileInput').click();
    });
  }

  /* =====================================================================
     EVENTS
     ===================================================================== */
  function shiftMonth(o, d) { var n = new Date(o.y, o.m + d, 1); o.y = n.getFullYear(); o.m = n.getMonth(); }

  var ACT = {
    'nav': function (el) { go(el.getAttribute('data-view')); },
    'open-settings': function () { go(ui.view === 'settings' ? 'track' : 'settings'); },
    'go-settings': function () { go('settings'); },
    'theme-toggle': function () { var t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; applyTheme(t, true); renderAll(); },
    'theme-set': function (el) { applyTheme(el.getAttribute('data-t'), true); renderAll(); },
    'month-prev': function () { shiftMonth(ui.month, -1); ui.week = null; renderTrack(); },
    'month-next': function () { shiftMonth(ui.month, 1); ui.week = null; renderTrack(); },
    'month-today': function () { var n = new Date(); ui.month = { y: n.getFullYear(), m: n.getMonth() }; ui.week = null; renderTrack(); },
    'mode': function (el) { ui.mode = el.getAttribute('data-mode'); renderTrack(); },
    'week': function (el) { ui.week = +el.getAttribute('data-w'); ui.mode = 'week'; renderTrack(); },
    'mode-month': function () { ui.mode = 'month'; renderTrack(); },
    'search-toggle': function () {
      ui.searchOpen = !ui.searchOpen;
      if (!ui.searchOpen) { ui.search = ''; $('#searchHabit').value = ''; }
      renderTrack();
      if (ui.searchOpen) $('#searchHabit').focus();
    },
    'goto-week': function (el) { ui.week = +el.getAttribute('data-w'); ui.mode = 'week'; renderTrack(); $('#main').scrollTop = 0; },
    'toggle': function (el) { var h = el.getAttribute('data-h'), d = el.getAttribute('data-d'); ui.just = h + '|' + d; toggleDay(h, d); renderTrack(); },
    'dismiss-nudge': function () { Store.snoozeNudge(3); renderTrack(); },
    'cal-prev': function () { shiftMonth(ui.cal, -1); renderCalendar(); },
    'cal-next': function () { shiftMonth(ui.cal, 1); renderCalendar(); },
    'cal-today': function () { var n = new Date(); ui.cal = { y: n.getFullYear(), m: n.getMonth() }; renderCalendar(); },
    'open-day': function (el) { openDaySheet(el.getAttribute('data-d')); },
    'day-toggle': function (el) {
      var h = el.getAttribute('data-h'), d = el.getAttribute('data-d'); toggleDay(h, d);
      var chk = $('.chk', el); chk.classList.toggle('done', has(h, d)); chk.classList.remove('pop'); void chk.offsetWidth; chk.classList.add('pop');
      renderAll();
    },
    'day-save': function () { closeSheet(); },
    'sheet-cancel': function () { sheetClose = null; closeSheet(); },
    'emoji': function (el) { var f = el.closest('.hform'); $('.f-icon', f).value = el.getAttribute('data-e'); },
    'swatch': function (el) { $$('.swatch', el.parentNode).forEach(function (s) { s.classList.remove('sel'); }); el.classList.add('sel'); },
    'goal-step': function (el) { var i = $('.f-goal', el.closest('.hform')), v = (parseInt(i.value, 10) || 7) + (+el.getAttribute('data-step')); i.value = Math.max(1, Math.min(7, v)); },
    'habit-add': addHabit,
    'habit-up': function (el) { moveHabit(el.getAttribute('data-h'), -1); },
    'habit-down': function (el) { moveHabit(el.getAttribute('data-h'), 1); },
    'habit-edit': function (el) { editHabit(el.getAttribute('data-h')); },
    'habit-delete': function (el) { deleteHabit(el.getAttribute('data-h')); },
    'habit-save': function (el) {
      var h = findHabit(el.getAttribute('data-h')), f = readForm($('#editForm'));
      if (!h) return;
      if (!f.name) { toast('The name can’t be empty'); return; }
      h.name = f.name; h.icon = f.icon; h.goal = f.goal; h.color = f.color;
      Store.commit(); sheetClose = null; closeSheet(); renderAll(); toast('Habit updated');
    },
    'export-json': exportJson, 'export-csv': exportCsv, 'copy-backup': copyBackup, 'paste-backup': pasteBackup,
    'paste-go': function () { var v = ($('#pasteBox') || {}).value || ''; sheetClose = null; closeSheet(); handleBackupText(v); },
    'restore-file': function () { $('#fileInput').click(); },
    'reset-all': resetAll,
    'snap-restore': async function (el) {
      var id = el.getAttribute('data-id'), s = Store.snaps.filter(function (x) { return x.id === id; })[0]; if (!s) return;
      var ok = await confirmSheet('Restore this copy?', esc(s.reason) + '<br>' + esc(fmtWhen(s.at)) + ' · ' + s.summary.habits + ' habits, ' + s.summary.checks + ' check-ins.<br>Your current data is saved as a safety copy first.', 'Restore this copy', false);
      if (!ok) return;
      try { await Store.restoreSnapshot(id); renderAll(); toast('Copy restored'); } catch (e) { toast('Could not restore: ' + e.message); }
    }
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var fn = ACT[el.getAttribute('data-act')];
    if (fn) { e.preventDefault(); fn(el); }
  });
  $('#searchHabit').addEventListener('input', function (e) { ui.search = e.target.value; var st = $('#main').scrollTop; renderTrackBodyOnly(); $('#main').scrollTop = st; });
  function renderTrackBodyOnly() { renderTrack(); }
  $('#fileInput').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    readFileText(f).then(handleBackupText).catch(function (err) { toast('Could not read file: ' + ((err && err.message) || err)); });
  });

  /* =====================================================================
     LIFECYCLE
     ===================================================================== */
  function onResume() {
    var t = todayStr();
    if (t !== ui.lastToday) {            // app was left open across midnight
      ui.lastToday = t; var n = new Date();
      ui.month = { y: n.getFullYear(), m: n.getMonth() }; ui.cal = { y: n.getFullYear(), m: n.getMonth() }; ui.week = null;
    }
    if (!sheetOpen()) renderAll();
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) onResume(); });

  function setupNative() {
    if (!Store.isNative) return;
    try {
      var App = Store.plugin('App');
      App.addListener('backButton', function () {
        if (sheetOpen()) { closeSheet(); return; }
        if (ui.view !== 'track') { go('track'); return; }
        App.exitApp();
      });
      App.addListener('appStateChange', function (s) { if (s && s.isActive) onResume(); });
    } catch (e) { console.warn('native listeners unavailable', e); }
  }

  /* =====================================================================
     START
     ===================================================================== */
  function start() {
    buildNav();
    applyTheme(Store.theme || 'light', false);
    resetAddForm();
    renderBanner();
    go('track');
    setupNative();
    var info = Store.info || {};
    if (info.migrated) toast('Imported your existing data: ' + D().habits.length + ' habits');
    maybeOnboard();
  }

  buildNav();
  Store.init().catch(function (e) {
    Store.locked = true; Store.lockReason = 'Startup problem: ' + ((e && e.message) || e) + '. Nothing has been changed.';
    Store.info = { warnings: [String(e)] };
  }).then(start);

  window.DE_APP = { go: go, renderAll: renderAll, ui: ui, todayStr: todayStr };
})();
