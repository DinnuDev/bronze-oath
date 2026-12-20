# usage: npm run build && npm run preview, then: python3 dev/playthrough.py dev/playthrough.json [width height preset touch]
import sys, asyncio, json
from playwright.async_api import async_playwright
async def main(script, w=1280, h=720, q='high', touch=False):
    steps=json.loads(open(script).read(),strict=False)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        c=await b.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch)
        pg=await c.new_page();logs=[]
        pg.on('console',lambda m:logs.append(f'{m.type}: {m.text[:700]}') if m.type in('error','warning') and 'GPU stall' not in m.text and 'GL Driver' not in m.text and 'swiftshader' not in m.text.lower() else None)
        pg.on('pageerror',lambda e:logs.append('PAGEERROR '+str(e)[:300]+(e.stack or '')[:500]))
        await pg.add_init_script(f"localStorage.setItem('bronze-oath-settings',JSON.stringify({{preset:'{q}',graphics:'{q}',quality:'{q}'}}))")
        await pg.goto('http://localhost:4173/')
        try: await pg.wait_for_function('window.game&&window.game.state==="menu"',timeout=200000)
        except Exception as e: print('TIMEOUT boot');print('\n'.join(logs[:12]));await pg.screenshot(path='/tmp/fail.png');return
        await pg.evaluate("""()=>{const g=game;g.renderer.r.setAnimationLoop(null);window.keys=(...k)=>{for(const a of ['up','down','left','right','sprint','block'])g.input.held.delete(a);for(const a of k)g.input.held.add(a)};
          window.tap=a=>g.input.pressedSet.add(a);window.step=(s,dt=1/60)=>g.debugStep(s-1e-6,dt);window.draw=()=>{g.renderer.render(g.scene,g.camera.cam,0.016)};
          window.startG=async()=>{await g.startLevel('shores');g.director.active&&g.director.skip();g.state='playing';document.querySelectorAll('.story,.storycard').forEach(e=>e.remove())};window.info=()=>{const r=g.renderer.r;r.info.autoReset=false;r.info.reset();draw();return JSON.stringify(r.info.render)+' preset '+g.renderer.presetName}}""")
        for s in steps:
            if s[0]=='js':
                r=await pg.evaluate(s[1]);
                if r is not None: print('>',r)
            elif s[0]=='shot': await pg.evaluate('draw()');await pg.screenshot(path=f'/tmp/{s[1]}.png')
            elif s[0]=='wait': await pg.wait_for_timeout(s[1])
        print('\n'.join(logs[:14]));await b.close()
a=sys.argv
asyncio.run(main(a[1],*( [int(a[2]),int(a[3])] if len(a)>3 else []),*(a[4:5]),*( [a[5]=='touch'] if len(a)>5 else [])))
