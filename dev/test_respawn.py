import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        c=await b.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,service_workers='block');pg=await c.new_page();L=[];ev=pg.evaluate
        pg.on('pageerror',lambda e:L.append('PE '+str(e)+(e.stack or '')[:400]));pg.on('console',lambda m:L.append(m.text[:300]) if m.type in('error','warning') and 'GPU' not in m.text and 'GL Driver' not in m.text else None)
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'low'}));Element.prototype.requestFullscreen=()=>Promise.reject(0)")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await ev("()=>{const g=game;g.renderer.r.setAnimationLoop(null);const rr=g.renderer.render.bind(g.renderer);g.renderer.render=()=>{};window.shoot=()=>rr(g.scene,g.camera.cam,1/60);window.frames=n=>{for(let i=0;i<n;i++){g.clock.getDelta=()=>1/60;g.frame()}};window.clr=()=>{for(const e of g.enemies.list)if(e.type!=='cyclops'){e.alive=false;e.removed=true}}}")
        async def shoot(f):
            for _ in range(3):
                try: await pg.screenshot(path=f,timeout=15000,animations='allow');return
                except Exception as e: print('shot retry')
        ST="(()=>{const g=game,p=g.player,c=g.camera,cp=p.cape;const far=Math.max(...(cp.p||cp.pts||[]).slice(0,0).map(x=>0),0);return JSON.stringify({st:g.state,ui:g.ui.current,pl:p.state,pos:p.pos.toArray().map(x=>+x.toFixed(1)),cam:c.cam.position.toArray().map(x=>+x.toFixed(1)),mode:c.mode,focus:!!c.focus,slow:+g.slowT.toFixed(2),hit:+g.hitstopT.toFixed(2),fog:g.scene.fog.density.toFixed(4),n:g.enemies.list.length,boss:g.boss&&g.boss.state,bar:!document.querySelector('.hud-boss').classList.contains('hidden'),touch:!g.touch.el.classList.contains('hidden'),hud:!g.hud.el.classList.contains('hidden'),timers:(g.timers||[]).length,dir:g.director.active,low:g.hud.el.className,obj:document.querySelector('.hud-objective').textContent})})()"
        async def case(name,setup,lvl='shores'):
            await ev(f"(async()=>{{await game.startLevel('{lvl}');game.director.active&&game.director.skip();clr();frames(5);const g=game,p=g.player;{setup}}})()")
            await ev("(()=>{const g=game,p=g.player;for(let i=0;i<900&&g.state==='playing'&&p.alive;i++){p.iframes=0;p.receiveHit({dmg:30,dir:new p.pos.constructor(0,0,1),unblockable:true,knock:10});frames(8)}for(let i=0;i<600&&g.state!=='dead';i++)frames(1)})()")
            print(name,'DEAD',await ev(ST));await pg.wait_for_timeout(400);await pg.tap('[data-act=retry]')
            await pg.wait_for_function("game.state!=='dead'",timeout=20000);await pg.wait_for_timeout(100)
            for k,n in enumerate([1,2,12,45]):
                await ev(f'frames({n});shoot()');await pg.wait_for_timeout(120);await shoot(f'/tmp/D_{name}_{k}.png')
                if k in(0,3): print('  ',n,await ev(ST))
        await case('start',"p.pos.set(0,0,-30);frames(30)")
        await case('shrine',"p.pos.set(-.5,0,-113.5);frames(5);g.director.active&&g.director.skip();frames(20);p.pos.set(0,0,-150);frames(40)")
        await case('boss',"p.pos.set(-.5,0,-113.5);frames(5);g.director.active&&g.director.skip();for(const e of g.level.encounters){e.cleared=true;e.active=false}clr();p.pos.set(0,0,-196);frames(5);g.director.active&&g.director.skip();frames(120)")
        await case('maze',"p.pos.set(22,0,-40);frames(40)",'labyrinth')
        # real fingers: walk right after rising, double-tap the button, continue from the title, die repeatedly
        cd=await c.new_cdp_session(pg)
        async def walk(tag):
            z=await ev('game.player.pos.z');await cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':110,'y':290,'id':1}]});await cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':110,'y':230,'id':1}]});await ev('frames(40)');await cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});print(tag,await ev("[game.state,game.level.id,!game.touch.el.classList.contains('hidden')]"),'walked',round(z-await ev('game.player.pos.z'),2))
        await walk('maze, after rising')
        KILL="(()=>{const g=game,p=g.player;p.iframes=0;p.state='loco';p.receiveHit({dmg:9999,dir:new p.pos.constructor(0,0,1),unblockable:true});for(let i=0;i<600&&g.state!=='dead';i++)frames(1);return g.state})()"
        for i in range(5):
            await ev(KILL);r=await ev("(()=>{const r=document.querySelector('[data-act=retry]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");await pg.touchscreen.tap(*r);await pg.touchscreen.tap(*r);await pg.wait_for_timeout(300);await ev('frames(3)');await walk('again %d'%i)
        await ev("game.level.checkpoints[0];game.player.pos.set(-.2,0,-116);frames(5);game.director.active&&game.director.skip();frames(5);game.pause();game.quitToMenu()");print('menu',await ev('[game.ui.current,JSON.stringify(game.save.data.progress)]'));await pg.tap('[data-act=continue]');print('tapped',await ev('[game.ui.current,game.state,!!game.starting,JSON.stringify(game.save.data.progress)]'));await pg.wait_for_function("game.state==='playing'",timeout=15000);await ev('frames(3)');await walk('continue')
        print(L);await b.close()
asyncio.run(main())
