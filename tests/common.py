import json, datetime
BASE = 'http://localhost:8765/index.html'
LEGACY = {
  "habits": [
    {"id":"h1","name":"Wake up at 6AM","goal":7,"icon":"⏰","color":"#4d7c4d"},
    {"id":"h2","name":"Drink 3L Water","goal":7,"icon":"💧","color":"#4a6fa5"},
    {"id":"h3","name":"Gym Workout","goal":5,"icon":"🏋️","color":"#b6483f"},
    {"id":"h4","name":"Read 10 Pages","goal":7,"icon":"📖","color":"#c4753a"},
    {"id":"h5","name":"Meditation","goal":7,"icon":"🧘","color":"#8a5a9e"}
  ],
  "logs": {}, "notes": {"2026-11-28": "Felt great after the gym.", "2026-12-01": "Busy day, still did water + reading."}
}
# build ~35 days of history ending 2026-12-01 (today in tests = 2026-12-02)
d0 = datetime.date(2026,10,25)
import random
random.seed(4)
for i in range(38):
    d = d0 + datetime.timedelta(days=i)
    day = {}
    for h in LEGACY["habits"]:
        if random.random() < 0.72: day[h["id"]] = True
    if day: LEGACY["logs"][d.isoformat()] = day
# make an unbroken 4-day streak for h2 ending yesterday
for i in range(1,5):
    LEGACY["logs"].setdefault((datetime.date(2026,12,2)-datetime.timedelta(days=i)).isoformat(), {})["h2"] = True
LEGACY_JSON = json.dumps(LEGACY)

def seed_script(legacy=True):
    if not legacy: return ""
    return "if(!localStorage.getItem('__seeded')){localStorage.setItem('ledger_habit_data_v2', %s); localStorage.setItem('__seeded','1');}" % json.dumps(LEGACY_JSON)

def block_external(context, log):
    def handler(route):
        url = route.request.url
        if url.startswith('http://localhost:8765') or url.startswith('data:') or url.startswith('blob:'):
            route.continue_()
        else:
            log.append(url); route.abort()
    context.route('**/*', handler)

import subprocess, time, os, contextlib, urllib.request
@contextlib.contextmanager
def serve():
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
    pr = subprocess.Popen(['python3','-m','http.server','8765','--directory',root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(40):
        try: urllib.request.urlopen('http://localhost:8765/index.html'); break
        except Exception: time.sleep(0.1)
    try: yield
    finally: pr.terminate(); pr.wait()
