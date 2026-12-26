import json, datetime, sys, os, tempfile
from playwright.sync_api import sync_playwright
from common import *
from native_mock import Native, install

RESULTS = []
def check(name, cond, extra=''):
    RESULTS.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name + (('  -> ' + str(extra)) if (extra and not cond) else ''))

NOW = '2026-12-02T10:00:00+05:30'
def mk(p, native, legacy=False, now=NOW, viewport=(360,740), ext=None):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width':viewport[0],'height':viewport[1]}, is_mobile=True, has_touch=True, timezone_id='Asia/Kolkata', locale='en-IN', accept_downloads=True)
    block_external(ctx, ext if ext is not None else [])
    install(ctx, native)
    if legacy: ctx.add_init_script(seed_script())
    return b, ctx

def open_page(ctx, now=NOW):
    page = ctx.new_page()
    page.errors = []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    page.on('console', lambda m: page.errors.append(m.text) if m.type == 'error' else None)
    page.clock.install(time=now)
    page.goto(BASE); page.wait_for_function("window.DE_STORE && window.DE_STORE.ready"); page.wait_for_timeout(150)
    return page

def sheet_btn(page, text): page.click(f".sheet button:has-text('{text}')"); page.wait_for_timeout(120)
def goto(page, v): page.click(f".nav-btn[data-view={v}]"); page.wait_for_timeout(120)
def store(page): return page.evaluate("JSON.parse(JSON.stringify(window.DE_STORE.data))")

ext = []
with serve(), sync_playwright() as p:
    # ------------------------------------------------------------------ T1 fresh install + persistence layers
    native = Native()
    b, ctx = mk(p, native, ext=ext)
    page = open_page(ctx)
    check('T1 fresh install shows welcome sheet', page.is_visible('.sheet') and 'Welcome' in page.inner_text('.sheet'))
    sheet_btn(page, 'Start with sample habits')
    check('T1 sample habits created', len(store(page)['habits']) == 5)
    page.wait_for_selector('.hcard')
    # tick today for first two habits, plus yesterday for habit 1
    page.click(".hcard:nth-of-type(1) .dc.today"); page.wait_for_timeout(80)
    page.click(".hcard:nth-of-type(2) .dc.today"); page.wait_for_timeout(200)
    st = native.state()
    n_checks = sum(len(v) for v in st['data']['logs'].values())
    check('T1 ticks written to native storage', n_checks == 2, n_checks)
    check('T1 local copy also written', page.evaluate("JSON.parse(localStorage.getItem('daily_edge_state_v3')).rev") == st['rev'])
    # restart app (new page, same context => same webview storage)
    page.close(); page = open_page(ctx)
    check('T1 data survives app restart', sum(len(v) for v in store(page)['logs'].values()) == 2 and len(store(page)['habits']) == 5)
    check('T1 no welcome sheet on 2nd launch', not page.is_visible('.sheet'))
    # WebView storage wiped (localStorage gone) but native intact
    page.evaluate("localStorage.clear()"); page.close(); page = open_page(ctx)
    check('T1 recovers from native when localStorage is wiped', sum(len(v) for v in store(page)['logs'].values()) == 2)
    check('T1 localStorage repaired from native', page.evaluate("!!localStorage.getItem('daily_edge_state_v3')"))
    # native wiped but localStorage intact
    native.prefs.clear(); page.close(); page = open_page(ctx)
    check('T1 recovers from localStorage when native is wiped', sum(len(v) for v in store(page)['logs'].values()) == 2)
    page.wait_for_timeout(200)
    check('T1 native repaired from localStorage', native.state() is not None and native.state()['data']['habits'].__len__() == 5)
    check('T1 no JS errors', not page.errors, page.errors)
    b.close()

    # ------------------------------------------------------------------ T2 legacy migration (old HTML localStorage keys)
    native = Native()
    b, ctx = mk(p, native, legacy=True, ext=ext)
    page = open_page(ctx)
    d = store(page)
    check('T2 migrated 5 habits from old HTML data', len(d['habits']) == 5)
    check('T2 migrated all check-ins', sum(len(v) for v in d['logs'].values()) == sum(len(v) for v in LEGACY['logs'].values()), (sum(len(v) for v in d['logs'].values()), sum(len(v) for v in LEGACY['logs'].values())))
    check('T2 migrated notes', len(d['notes']) == 2)
    check('T2 old key NOT deleted', page.evaluate("!!localStorage.getItem('ledger_habit_data_v2')"))
    check('T2 migrated data saved natively', native.state() and len(native.state()['data']['habits']) == 5)
    check('T2 no welcome sheet after migration', not page.is_visible('.sheet'))
    # ---- streak maths + timezone: h2 (Water) has a 4-day streak ending yesterday; today (Dec 2) not ticked
    streak_txt = page.inner_text(".hcard:nth-of-type(2) .hstreak")
    check('T2 streak counts through yesterday (4d)', '4d' in streak_txt, streak_txt)

    # ---- T4 UI feature tests on this dataset
    # toggle today's water -> streak 5
    page.click(".hcard:nth-of-type(2) .dc.today"); page.wait_for_timeout(150)
    check('T4 ticking today extends streak to 5d', '5d' in page.inner_text(".hcard:nth-of-type(2) .hstreak"))
    page.click(".hcard:nth-of-type(2) .dc.today"); page.wait_for_timeout(100)
    check('T4 un-ticking works', 'done' not in (page.get_attribute(".hcard:nth-of-type(2) .dc.today", 'class') or ''))
    # future days disabled
    check('T4 future days are disabled', page.is_disabled(".dc[data-d='2026-12-05']"))
    # month nav + chips
    page.click('[data-act=month-prev]'); page.wait_for_timeout(100)
    check('T4 previous month shows November', 'November 2026' in page.inner_text('#trackTop'))
    check('T4 week chips W1..W5', len(page.query_selector_all('.chip[data-act=week]')) == 5)
    page.click(".chip[data-w='3']"); page.wait_for_timeout(100)
    check('T4 week 4 shows days 22-28', page.inner_text('.dcols .dcol:first-child .dn') == '22')
    page.click('[data-act=mode-month]'); page.wait_for_timeout(100)
    check('T4 whole-month overview renders all weeks', len(page.query_selector_all('.mrow')) == 5 and len(page.query_selector_all('.daystrip .mweek')) >= 5)
    page.click(".mrow:first-of-type .mweek[data-w='1']"); page.wait_for_timeout(100)
    check('T4 tapping a week in overview opens week mode', page.inner_text('.dcols .dcol:first-child .dn') == '8')
    page.click('[data-act=month-today]')
    # search
    page.click('[data-act=search-toggle]'); page.fill('#searchHabit', 'water'); page.wait_for_timeout(100)
    check('T4 search filters habits', len(page.query_selector_all('.hcard')) == 1)
    page.click('[data-act=search-toggle]'); page.wait_for_timeout(100)
    check('T4 closing search restores list', len(page.query_selector_all('.hcard')) == 5)
    # calendar + day sheet + note autosave on close
    goto(page, 'calendar')
    page.click(".cal-cell[data-d='2026-12-01']"); page.wait_for_selector('.sheet')
    page.fill('#dayNote', 'Note written in test'); page.click('.overlay', position={'x':5,'y':5}); page.wait_for_timeout(250)
    check('T4 note auto-saved when sheet closed', store(page)['notes'].get('2026-12-01') == 'Note written in test')
    page.click('[data-act=cal-prev]'); page.wait_for_timeout(100)
    page.click(".cal-cell[data-d='2026-11-20']"); page.wait_for_selector('.sheet')
    before = len(store(page)['logs'].get('2026-11-20', {}))
    page.click('.dayrow >> nth=0'); page.wait_for_timeout(100)
    after = len(store(page)['logs'].get('2026-11-20', {}))
    check('T4 day sheet toggles habit', before != after)
    page.click("button:has-text('Save & close')"); page.wait_for_timeout(150)
    page.click('[data-act=cal-next]'); page.wait_for_timeout(100)
    # journal
    goto(page, 'journal')
    check('T4 journal lists notes (2 migrated, 1 edited)', len(page.query_selector_all('.jcard')) == 2 and 'Note written in test' in page.inner_text('#view-journal'), len(page.query_selector_all('.jcard')))
    # stats + charts drawn
    goto(page, 'stats'); page.wait_for_timeout(900)
    px = page.evaluate("""(()=>{const out={}; for(const id of ['trendChart','dowChart','mixChart']){const c=document.getElementById(id); if(!c){out[id]=-1;continue;} const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=3;i<d.length;i+=4) if(d[i]>0) n++; out[id]=n;} return out;})()""")
    check('T4 all three charts are drawn (non-blank)', all(v > 500 for v in px.values()), px)
    # habits: add (with multi-codepoint emoji), edit, reorder, delete
    goto(page, 'habits')
    page.fill('#addForm .f-name', 'Stretching'); page.fill('#addForm .f-icon', '🏋️xyz'); page.click('#addForm .swatch >> nth=3')
    page.click('#addForm [data-act=goal-step][data-step="-1"]'); page.click('#addForm [data-act=habit-add]'); page.wait_for_timeout(150)
    h = store(page)['habits'][-1]
    check('T4 habit created with emoji/goal/colour', h['name'] == 'Stretching' and h['icon'] == '🏋️' and h['goal'] == 6 and h['color'] == '#c79a2c', h)
    check('T4 empty name rejected', (page.click('#addForm [data-act=habit-add]') or True) and len(store(page)['habits']) == 6)
    page.click(".hrow:last-child [data-act=habit-up]"); page.wait_for_timeout(100)
    check('T4 reorder up', store(page)['habits'][-2]['name'] == 'Stretching')
    page.click(".hrow:nth-child(1) [data-act=habit-edit]"); page.wait_for_selector('#editForm')
    page.fill('#editForm .f-name', 'Wake up at 5:30AM'); page.click('#editForm .swatch >> nth=2'); page.click("button:has-text('Save')"); page.wait_for_timeout(150)
    e = store(page)['habits'][0]
    check('T4 edit habit saves', e['name'] == 'Wake up at 5:30AM' and e['color'] == '#b6483f', e)
    n_snaps = page.evaluate("DE_STORE.snaps.length")
    page.click(".hrow:nth-child(2) [data-act=habit-delete]"); page.wait_for_selector('.sheet'); sheet_btn(page, 'Delete habit'); page.wait_for_timeout(150)
    d2 = store(page)
    check('T4 delete removes habit + its history', len(d2['habits']) == 5 and not any('h2' in v for v in d2['logs'].values()))
    check('T4 delete took a safety snapshot', page.evaluate("DE_STORE.snaps.length") == n_snaps + 1)
    # theme
    page.click('#themeBtn'); page.wait_for_timeout(100)
    check('T4 dark theme applied + SystemBars notified', page.get_attribute('html', 'data-theme') == 'dark' and any(x.get('style') == 'DARK' for x in native.bars), native.bars)
    page.close(); page = open_page(ctx)
    check('T4 theme persists across restart', page.get_attribute('html', 'data-theme') == 'dark')
    # back button
    goto(page, 'stats')
    page.evaluate("window.__listeners.backButton({})"); page.wait_for_timeout(100)
    check('T4 back button: other tab -> Track', page.evaluate("DE_APP.ui.view") == 'track')
    page.click('[data-act=open-settings]'); page.evaluate("window.__listeners.backButton({})"); page.wait_for_timeout(100)
    check('T4 back button: settings -> Track', page.evaluate("DE_APP.ui.view") == 'track')
    goto(page, 'calendar'); page.click(".cal-cell[data-d='2026-12-01']"); page.wait_for_selector('.sheet')
    page.evaluate("window.__listeners.backButton({})"); page.wait_for_timeout(150)
    check('T4 back button closes an open sheet', not page.is_visible('.sheet') and page.evaluate("DE_APP.ui.view") == 'calendar')
    goto(page, 'track'); ex = native.exits; page.evaluate("window.__listeners.backButton({})"); page.wait_for_timeout(100)
    check('T4 back button on Track exits app', native.exits == ex + 1)
    check('T2/T4 no JS errors', not page.errors, page.errors)

    # ------------------------------------------------------------------ T5 backup & restore
    page.click('[data-act=open-settings]'); page.wait_for_timeout(100)
    before_data = store(page)
    page.click('[data-act=export-json]'); page.wait_for_timeout(300)
    names = [n for n in native.files if n.startswith('the-daily-edge-backup-')]
    check('T5 export wrote a .json to app cache', len(names) == 1 and names[0].endswith('2026-12-02.json'), list(native.files))
    exported = json.loads(native.files[names[0]])
    check('T5 export content matches data', exported['habits'] == before_data['habits'] and exported['logs'] == before_data['logs'] and exported['notes'] == before_data['notes'])
    check('T5 share sheet invoked with file uri', native.shares and native.shares[-1]['url'].startswith('file://') and native.shares[-1]['url'].endswith('.json'), native.shares)
    check('T5 last-backup time recorded', native.state()['meta']['lastBackupAt'] is not None)
    backup_path = os.path.join(tempfile.gettempdir(), names[0]); open(backup_path, 'w').write(native.files[names[0]])
    # reset (snapshot kept) then restore the backup file
    page.click('[data-act=reset-all]'); page.wait_for_selector('.sheet'); sheet_btn(page, 'Delete everything'); page.wait_for_timeout(250)
    check('T5 reset empties data', len(store(page)['habits']) == 0)
    # reset re-opens welcome sheet; pick Start empty
    if page.is_visible('.sheet'): sheet_btn(page, 'Start empty')
    page.set_input_files('#fileInput', backup_path); page.wait_for_selector('.sheet')
    check('T5 restore preview shows backup summary', 'Restore this backup' in page.inner_text('.sheet') and '5 habits' in page.inner_text('.sheet'))
    sheet_btn(page, 'Replace my data'); page.wait_for_timeout(250)
    after = store(page)
    check('T5 restore reproduces habits, check-ins and notes exactly', after['habits'] == before_data['habits'] and after['logs'] == before_data['logs'] and after['notes'] == before_data['notes'])
    check('T5 restored data persisted natively', native.state()['data']['logs'] == before_data['logs'])
    # safety copy from reset can be restored too
    page.click('[data-act=open-settings]') if page.evaluate("DE_APP.ui.view") != 'settings' else None
    page.wait_for_timeout(150)
    reset_snap = page.query_selector(".snap:has-text('Before resetting all data') [data-act=snap-restore]")
    check('T5 safety copy exists for the reset', reset_snap is not None)
    # merge: add habit locally then merge backup -> keeps local + backup
    page.evaluate("DE_STORE.data.habits.push({id:'hLOCAL',name:'Local only',goal:7,icon:'🔥',color:'#4d7c4d'}); DE_STORE.data.logs['2026-12-01']=Object.assign(DE_STORE.data.logs['2026-12-01']||{}, {hLOCAL:true}); DE_STORE.commit()")
    page.set_input_files('#fileInput', backup_path); page.wait_for_selector('.sheet'); sheet_btn(page, 'Merge into my data'); page.wait_for_timeout(250)
    m = store(page)
    check('T5 merge keeps local habit and its check-in', any(h['id']=='hLOCAL' for h in m['habits']) and m['logs']['2026-12-01'].get('hLOCAL'))
    check('T5 merge keeps backup data', all(any(x['id']==h['id'] for x in m['habits']) for h in before_data['habits']))
    # invalid files never touch data
    snapshot_before = json.dumps(store(page), sort_keys=True)
    bad = os.path.join(tempfile.gettempdir(), 'bad.json'); open(bad, 'w').write('{"hello": "world"}')
    page.set_input_files('#fileInput', bad); page.wait_for_selector('.sheet')
    check('T5 wrong-shape file rejected with message', "Can’t use that file" in page.inner_text('.sheet')); sheet_btn(page, 'OK')
    open(bad, 'w').write('not json at all'); page.set_input_files('#fileInput', bad); page.wait_for_selector('.sheet')
    check('T5 non-JSON file rejected with message', 'not valid JSON' in page.inner_text('.sheet')); sheet_btn(page, 'OK')
    check('T5 invalid files left data untouched', json.dumps(store(page), sort_keys=True) == snapshot_before)
    # old HTML-app export (raw {habits,logs}) is accepted
    old = os.path.join(tempfile.gettempdir(), 'ledger-backup-2026-11-30.json'); open(old, 'w').write(json.dumps({'habits': LEGACY['habits'], 'logs': LEGACY['logs']}))
    page.set_input_files('#fileInput', old); page.wait_for_selector('.sheet')
    check('T5 old HTML-app JSON export is accepted', 'Restore this backup' in page.inner_text('.sheet')); sheet_btn(page, 'Cancel')
    # paste flow
    page.click('[data-act=paste-backup]'); page.fill('#pasteBox', json.dumps(exported)); page.click("button:has-text('Read backup')"); page.wait_for_selector('.sheet')
    check('T5 paste-text restore path works', 'Restore this backup' in page.inner_text('.sheet')); sheet_btn(page, 'Cancel')
    # CSV
    page.click('[data-act=export-csv]'); page.wait_for_timeout(250)
    csvs = [n for n in native.files if n.endswith('.csv')]
    check('T5 CSV export has header + rows', csvs and native.files[csvs[0]].splitlines()[0].startswith('date,"') and len(native.files[csvs[0]].splitlines()) > 5)
    # share cancelled -> no 'last backup' update and no error
    native.cancel_share = True; prev = native.state()['meta']['lastBackupAt']; page.wait_for_timeout(1100)
    page.click('[data-act=export-json]'); page.wait_for_timeout(300)
    check('T5 cancelled share does not mark a backup and shows no error', native.state()['meta']['lastBackupAt'] == prev and 'Could not export' not in page.inner_text('#toast'), page.inner_text('#toast'))
    check('T5 no JS errors', not page.errors, page.errors)
    b.close()

    # ------------------------------------------------------------------ T6 unreadable data is never overwritten
    native = Native(); native.prefs['daily_edge_state_v3'] = '{corrupt'; 
    b, ctx = mk(p, native, ext=ext); ctx.add_init_script("localStorage.setItem('daily_edge_state_v3','{also corrupt')")
    page = open_page(ctx)
    check('T6 corrupt storage -> banner shown, no welcome/overwrite', page.is_visible('.banner') and not page.is_visible('.sheet'))
    goto(page, 'habits'); page.fill('#addForm .f-name', 'X'); page.click('#addForm [data-act=habit-add]'); page.wait_for_timeout(200)
    check('T6 saving paused: corrupt data left untouched', native.prefs['daily_edge_state_v3'] == '{corrupt')
    b.close()
    native = Native(); native.fail_get = True
    b, ctx = mk(p, native, legacy=True, ext=ext); page = open_page(ctx)
    check('T6 native read failure -> locked, not silently reset', page.evaluate("DE_STORE.locked") and 'daily_edge_state_v3' not in native.prefs)
    b.close()

    # ------------------------------------------------------------------ T3 timezone + midnight handling
    native = Native()
    b, ctx = mk(p, native, legacy=True, ext=ext)
    page = open_page(ctx, now='2026-12-02T02:00:00+05:30')   # 20:30 UTC on Dec 1 — breaks UTC-based date code
    check('T3 at 2AM IST "today" is Dec 2 (not UTC Dec 1)', page.inner_text('.dcol.today .dn') == '2', page.inner_text('.dcol.today .dn'))
    check('T3 water streak is 4d at 2AM IST', '4d' in page.inner_text(".hcard:nth-of-type(2) .hstreak"))
    page.evaluate("window.__fake=1"); page.clock.fast_forward(24*3600*1000); page.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); page.wait_for_timeout(200)
    check('T3 app left open past midnight rolls to the new day', page.evaluate("DE_APP.todayStr()") == '2026-12-03' and page.inner_text('.dcol.today .dn') == '3', page.evaluate("DE_APP.todayStr()"))
    b.close()

    # ------------------------------------------------------------------ T7 layout at several phone sizes
    for (w, h, label) in [(320, 640, 'small'), (360, 740, 'normal'), (412, 915, 'large'), (740, 360, 'landscape')]:
        native = Native(); b, ctx = mk(p, native, legacy=True, viewport=(w, h), ext=ext); page = open_page(ctx)
        bad = []
        for v in ['track', 'calendar', 'stats', 'journal', 'habits', 'settings']:
            if v == 'settings': page.click('#settingsBtn')
            else: goto(page, v)
            page.wait_for_timeout(500 if v == 'stats' else 120)
            ov = page.evaluate("[document.documentElement.scrollWidth-window.innerWidth, document.getElementById('main').scrollWidth-document.getElementById('main').clientWidth]")
            if any(x > 0 for x in ov): bad.append((v, ov))
        goto(page, 'track'); page.click('[data-act=mode-month]'); ov = page.evaluate("document.getElementById('main').scrollWidth-document.getElementById('main').clientWidth")
        if ov > 0: bad.append(('month', ov))
        small = page.evaluate("""(()=>{const bad=[]; document.querySelectorAll('.dc:not(.blank), .nav-btn, .ibtn, .btn, .chip, .cal-cell:not(.empty)').forEach(e=>{const r=e.getBoundingClientRect(); if(r.width>0 && (r.width<36||r.height<36)) bad.push(e.className+':'+Math.round(r.width)+'x'+Math.round(r.height));}); return bad.slice(0,6);})()""")
        check(f'T7 {label} {w}x{h}: no horizontal scroll on any screen', not bad, bad)
        check(f'T7 {label} {w}x{h}: touch targets >= 36px', not small, small)
        b.close()

    check('OFFLINE: zero external network requests across all tests', not ext, ext)

fails = [n for n, ok in RESULTS if not ok]
print(f"\n{len(RESULTS)-len(fails)}/{len(RESULTS)} checks passed")
sys.exit(1 if fails else 0)
