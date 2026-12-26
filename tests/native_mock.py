import json
HEADERS = """[
 {name:'Preferences',methods:[{name:'get',rtype:'promise'},{name:'set',rtype:'promise'},{name:'remove',rtype:'promise'}]},
 {name:'Filesystem',methods:[{name:'writeFile',rtype:'promise'},{name:'getUri',rtype:'promise'}]},
 {name:'Share',methods:[{name:'share',rtype:'promise'}]},
 {name:'App',methods:[{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'},{name:'exitApp',rtype:'promise'}]},
 {name:'SystemBars',methods:[{name:'setStyle',rtype:'promise'}]}
]"""
INIT = """
window.androidBridge={postMessage(){}};
window.Capacitor={PluginHeaders:%s,
  nativePromise:(p,m,o)=>window.__nativeCall(p,m,JSON.stringify(o||{})).then(r=>JSON.parse(r)),
  nativeCallback:(p,m,o,cb)=>{ if(p==='App'&&m==='addListener'){ (window.__listeners=window.__listeners||{})[o.eventName]=cb; } return Promise.resolve('cb1'); }};
""" % HEADERS

class Native:
    def __init__(self):
        self.prefs = {}; self.files = {}; self.shares = []; self.exits = 0; self.bars = []; self.fail_get = False; self.fail_set = False; self.cancel_share = False
    def call(self, plugin, method, opts_json):
        o = json.loads(opts_json or '{}')
        if plugin == 'Preferences':
            if method == 'get':
                if self.fail_get: raise Exception('simulated native read failure')
                return json.dumps({'value': self.prefs.get(o['key'])})
            if method == 'set':
                if self.fail_set: raise Exception('simulated native write failure')
                self.prefs[o['key']] = o['value']; return '{}'
        if plugin == 'Filesystem':
            if method == 'writeFile': self.files[o['path']] = o['data']; return json.dumps({'uri': 'file:///cache/' + o['path']})
            if method == 'getUri': return json.dumps({'uri': 'file:///data/cache/' + o['path']})
        if plugin == 'Share':
            if self.cancel_share: raise Exception('Share canceled')
            self.shares.append(o); return '{}'
        if plugin == 'App' and method == 'exitApp': self.exits += 1; return '{}'
        if plugin == 'SystemBars': self.bars.append(o); return '{}'
        return '{}'
    def state(self):
        s = self.prefs.get('daily_edge_state_v3'); return json.loads(s) if s else None

def install(ctx, native):
    ctx.expose_function('__nativeCall', native.call)
    ctx.add_init_script(INIT)
