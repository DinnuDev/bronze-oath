import asyncio,sys
from playwright.async_api import async_playwright
async def main(ids,what):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':780,'height':360});pg.on('pageerror',lambda e:print('PE',e,(e.stack or '')[:300]))
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'medium'}))")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await pg.evaluate("()=>{const g=game;g.renderer.r.setAnimationLoop(null);window.sim=s=>{for(let i=0;i<s*30;i++)g.debugStep(1/30-1e-6,1/30)};window.draw=()=>g.renderer.render(g.scene,g.camera.cam,.016)}")
        async def reel(tag):
            n=0
            while await pg.evaluate("game.state==='cine'") and n<9:
                await pg.evaluate("()=>{const d=game.director,i=d.i;sim(Math.max(0,d.left*.62));draw()}");await pg.wait_for_timeout(700);await pg.screenshot(path=f'/tmp/K_{tag}_{n}.png',timeout=90000);n+=1
                await pg.evaluate("()=>{const d=game.director,i=d.i;let k=0;while(d.active&&d.i===i&&k++<400)game.debugStep(1/30-1e-6,1/30)}")
            print(tag,n)
        if 'o' in what: await pg.evaluate("game.playOpening()");await reel('intro')
        for id in ids:
            await pg.evaluate(f"(async()=>{{await game.startLevel('{id}')}})()")
            if 'a' in what: await reel(id+'_a')
            else: await pg.evaluate("while(game.state==='cine')game.director.skip()")
            if 'z' in what:
                await pg.evaluate("""()=>{const g=game,A=g.level.bossDef.arena;for(const e of g.level.encounters)e.cleared=true;g.level.cleared.add('guard');g.level.resetRun();g.player.receiveHit=()=>'evaded';g.player.pos.set(0,0,A.z1-15);sim(.2);while(g.state==='cine')g.director.skip();sim(4);for(const e of g.enemies.list)if(!e.giant&&e.type!=='limb')e.damage(999);g.boss.state='engage';g.boss.hp=1;g.boss.hurt(99);for(let k=0;k<60&&g.state!=='cine';k++)sim(.1)}""");await reel(id+'_f')
                await pg.evaluate("()=>{sim(3);game.completeLevel()}");await reel(id+'_z')
        await b.close()
asyncio.run(main([x for x in sys.argv[1].split(',') if x],sys.argv[2]))
