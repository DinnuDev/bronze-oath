import asyncio,http.server,threading,functools,os
from playwright.async_api import async_playwright
cur={'v':'O'};log=[]
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self,p): return '/tmp/rel/'+cur['v']+'/'+(p.split('?')[0].lstrip('/') or 'index.html')
    def log_message(self,*a): pass
    def do_GET(self):
        del self.headers['If-Modified-Since'];log.append(self.path);super().do_GET()
srv=http.server.ThreadingHTTPServer(('localhost',4180),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
VER="(async()=>{const t=document.querySelector('.title-foot')?.innerText||'';return [game.state,game.ui.current,t.match(/v[\\d.]+/)?.[0],(await caches.keys()).filter(k=>k.startsWith('bronze')).length]})()"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch_persistent_context('/tmp/prof',executable_path='/usr/bin/google-chrome',viewport={'width':480,'height':300},args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        await b.add_init_script("if(!localStorage.getItem('bronze-oath-settings'))localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'low'}))")
        pg=b.pages[0];L=[];pg.on('pageerror',lambda e:L.append(str(e)))
        loads=[];pg.on('load',lambda *_:loads.append(1))
        async def up(): await pg.wait_for_function('window.game&&game.ui&&["splash","title"].includes(game.ui.current)&&!document.body.classList.contains("updating")',timeout=150000)
        async def title(): await pg.evaluate("game.director.active||game.playOpening();game.director.skip()");await pg.wait_for_function('game.ui.current==="title"')
        async def swait(): await pg.wait_for_function("navigator.serviceWorker.ready.then(r=>!!r.active&&!r.installing)",timeout=120000)
        # 1. installed copy of today's live version meets the new release
        await pg.goto('http://localhost:4180/');await up();await swait();await pg.wait_for_timeout(1500);await title();print('live now',await pg.evaluate(VER),'loads',len(loads))
        cur['v']='A';log.clear();await pg.reload();await up()
        await pg.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>1)') # the browser's own periodic check
        for _ in range(20):
            if any('sw.js' in x for x in log): break
            await pg.wait_for_timeout(1000)
        print('sw.js asked',any('sw.js' in x for x in log));await pg.wait_for_timeout(3000);await pg.wait_for_function("navigator.serviceWorker.getRegistration().then(r=>!r.installing&&!r.waiting)",timeout=120000);await pg.wait_for_timeout(2000);print('old app, opened once after release: downloads',len(log))
        await pg.reload();await up();await title();print('next open',await pg.evaluate(VER))
        # 2. from now on: sitting at the title when a release lands
        loads.clear();log.clear();cur['v']='B';await pg.evaluate("game.updater.last=0;game.updater.check()")
        await pg.wait_for_event('load',timeout=120000);await pg.wait_for_selector('.updated-note',timeout=90000);note=await pg.inner_text('.updated-note');await up();await pg.wait_for_timeout(9000);files=[x for x in log if 'sw.js' not in x];await title();print('title: auto',await pg.evaluate(VER),note,'reloads',len(loads),'files fetched',files)
        # 3. release lands mid-game: keep playing, update at the menu
        await pg.evaluate("(async()=>{await game.startLevel('shores');game.director.active&&game.director.skip();game.addCoins(77);await game.save.save()})()")
        loads.clear();cur['v']='A';await pg.evaluate("game.updater.last=0;game.updater.check()");await pg.wait_for_function('game.updater.ready',timeout=120000);await pg.wait_for_timeout(700)
        print('mid-game',await pg.evaluate("[game.state,game.updater.applying,document.querySelector('.hud-toasts').innerText]"),'reloads',len(loads))
        async with pg.expect_event('load',timeout=60000): await pg.evaluate('game.quitToMenu()')
        await up();await title();print('after menu',await pg.evaluate(VER),'coins',await pg.evaluate('game.save.data.coins'),'reloads',len(loads))
        # 4. nothing new: no reload loop; offline still works
        loads.clear();await pg.evaluate("game.updater.last=0;game.updater.check()");await pg.wait_for_timeout(4000);print('idle reloads',len(loads))
        await b.set_offline(True);await pg.reload();await up();print('offline ok');await b.set_offline(False)
        # 5. phone resumes the app later
        loads.clear();cur['v']='B'
        async with pg.expect_event('load',timeout=60000): await pg.evaluate("game.updater.last=0;document.dispatchEvent(new Event('visibilitychange'))")
        await up();await title();print('resume',await pg.evaluate(VER));print(L);await b.close()
asyncio.run(main())
