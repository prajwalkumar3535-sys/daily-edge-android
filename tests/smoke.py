import sys, datetime
from playwright.sync_api import sync_playwright
from common import *

def run():
    ext, errs = [], []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width':360,'height':740}, device_scale_factor=2, is_mobile=True, has_touch=True,
                            timezone_id='Asia/Kolkata', locale='en-IN')
        block_external(ctx, ext)
        ctx.add_init_script(seed_script())
        page = ctx.new_page()
        page.on('console', lambda m: errs.append(m.text) if m.type in ('error','warning') else None)
        page.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
        page.clock.install(time=datetime.datetime(2026,12,2,10,0,0))
        page.goto(BASE); page.wait_for_selector('.hcard')
        page.wait_for_timeout(500)
        print('toast:', page.inner_text('#toast'))
        print('fonts:', page.evaluate("document.fonts.check('16px Inter')"), page.evaluate("[...document.fonts].map(f=>f.family+':'+f.status).join(',')"))
        def shot(name): 
            page.wait_for_timeout(350); page.screenshot(path=f'tests/shots/{name}.png')
            sw = page.evaluate("[document.documentElement.scrollWidth, window.innerWidth, document.getElementById('main').scrollWidth, document.getElementById('main').clientWidth]")
            print(name, 'scrollW/innerW/mainScrollW/mainClientW', sw)
        shot('01_track_week')
        page.click('[data-act=mode][data-mode=month]'); shot('02_track_month')
        page.click('[data-act=mode][data-mode=week]')
        page.click('.nav-btn[data-view=calendar]'); shot('03_calendar')
        page.click('.nav-btn[data-view=stats]'); page.wait_for_timeout(700); shot('04_stats')
        page.click('.nav-btn[data-view=journal]'); shot('05_journal')
        page.click('.nav-btn[data-view=habits]'); shot('06_habits')
        page.click('#settingsBtn'); shot('07_settings')
        page.click('#themeBtn'); page.click('.nav-btn[data-view=track]'); shot('08_track_dark')
        page.click('.nav-btn[data-view=stats]'); page.wait_for_timeout(700); shot('09_stats_dark')
        print('external requests blocked:', ext)
        print('console issues:', errs)
        b.close()
run()
