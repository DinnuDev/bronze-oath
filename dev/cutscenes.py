import asyncio,sys
from playwright.async_api import async_playwright
W,H=int(sys.argv[1]),int(sys.argv[2]);Q=sys.argv[3];T=sys.argv[4]=='1';OUT=sys.argv[5]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        c=await b.new_context(viewport={'width':W,'height':H},has_touch=T,is_mobile=T);pg=await c.new_page();L=[]
        pg.on('pageerror',lambda e:L.append('PE '+str(e)+(e.stack or '')[:300]));pg.on('console',lambda m:L.append(m.text[:200]) if m.type=='error' else None)
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'%s'}))"%Q)
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await pg.evaluate("()=>{game.renderer.r.setAnimationLoop(null);window.draw=()=>game.renderer.render(game.scene,game.camera.cam,.016)}")
        n=0
        async def shot(name):
            await pg.evaluate('draw()');await pg.wait_for_timeout(650);await pg.screenshot(path=f'/tmp/{OUT}_{name}.png')
        async def film(name):
            i=0
            while await pg.evaluate("game.director.active"):
                await pg.evaluate("(()=>{const d=game.director,i=d.i,dur=d.left;game.debugStep(dur*.6,1/60)})()")
                await shot(f'{name}{i}')
                await pg.evaluate("(()=>{const d=game.director,i=d.i;while(d.active&&d.i===i)game.debugStep(1/60-1e-6,1/60)})()");i+=1
            print(name,i,await pg.evaluate("game.state+' '+game.ui.current+' '+game.player.state+' '+JSON.stringify(game.player.pos)+' hud '+!game.hud.el.classList.contains('hidden')"))
        await shot('splash')
        if T: await pg.touchscreen.tap(W/2,H/2)
        else: await pg.keyboard.press('Enter')
        await film('open');await shot('title')
        await pg.click('[data-act=start]') if not T else await pg.tap('[data-act=start]')
        await pg.wait_for_function('game.director.active');await film('pro');await shot('play')
        if len(sys.argv)>6: print(L);await b.close();return
        await pg.evaluate("(()=>{for(const e of game.enemies.list)if(e.type!=='cyclops'){e.alive=false;e.removed=true};game.player.pos.set(-.5,0,-113.5);game.debugStep(.1,1/60)})()");await film('flame')
        await pg.evaluate("(()=>{game.player.pos.set(1,0,-195);for(const e of game.level.encounters){e.cleared=true;e.active=false};game.debugStep(.1,1/60)})()");await film('boss');
        await pg.evaluate("game.debugStep(2,1/60)");await shot('fight')
        await pg.evaluate("(()=>{const b=game.boss;b.phase=3;b.hp=5;game.player.pos.set(b.pos.x+1,0,b.pos.z+3);b.takeHit({dmg:50,dir:new game.player.pos.constructor(0,0,-1),knock:1});game.debugStep(1.2,1/60)})()");await film('fall')
        await pg.evaluate("(()=>{game.player.pos.set(0,0,-235);game.debugStep(1,1/60);game.level.nearestInteractable(game.player).use()})()");await film('end');await shot('done')
        print(L);await b.close()
asyncio.run(main())
