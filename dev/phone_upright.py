import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        c=await b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2);pg=await c.new_page();L=[];ev=pg.evaluate
        pg.on('pageerror',lambda e:L.append('PE '+str(e)+(e.stack or '')[:300]))
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'low'}));Element.prototype.requestFullscreen=function(){window.fs=(window.fs||0)+1;return Promise.reject()}")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await ev("()=>{game.renderer.r.setAnimationLoop(null);window.draw=()=>game.renderer.render(game.scene,game.camera.cam,.016)}")
        async def shot(n): await ev('draw()');await pg.wait_for_timeout(600);await pg.screenshot(path=f'/tmp/P_{n}.png')
        async def tap(sel):
            r=await ev("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}",sel);await pg.touchscreen.tap(*r)
        await shot('0');await tap('.tap');await ev("game.debugStep(1,1/60)");print('opening',await ev('game.director.active'),'fs asked',await ev('window.fs'));await shot('1')
        await tap('.cine-skip');print('title',await ev('game.ui.current'));await shot('2');await tap('[data-act=settings]');await shot('3')
        await ev("window.S0=document.querySelector('.panel').scrollTop");cd=await c.new_cdp_session(pg)
        async def tc(t,pts): await cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':i} for x,y,i in pts]})
        await tap('[data-tab=controls]');await pg.wait_for_timeout(100)
        await tc('touchStart',[(120,420,1)])
        for i in range(12): await tc('touchMove',[(120+i*12,420,1)])
        await tc('touchEnd',[]);await pg.wait_for_timeout(300);print('panel scroll',await ev("[document.querySelector('.panel').scrollTop,document.querySelector('.panel').scrollHeight,document.querySelector('.panel').clientHeight]"))
        await ev("document.querySelector('.panel').scrollTop=0");await tap('[data-act=back]');await tap('[data-act=start]');await pg.wait_for_function('game.director.active');await tap('.cine-skip');print('play',await ev('game.state'))
        # stick: push "up" in the turned view = toward physical right
        z=await ev('[game.player.pos.x,game.player.pos.z]');await tc('touchStart',[(120,150,1)]);await tc('touchMove',[(185,150,1)]);await ev('game.debugStep(.7,1/60)');print('stick fwd',z,await ev('[game.player.pos.x,game.player.pos.z,game.input.touchAxis.x,game.input.touchAxis.y]'));await tc('touchEnd',[])
        y=await ev('game.camera.yaw');await tc('touchStart',[(230,520,1)]);await tc('touchMove',[(230,580,1)]);await ev('game.debugStep(.05,1/60)');print('look right: yaw',y,await ev('game.camera.yaw'));await tc('touchEnd',[])
        await ev("""(()=>{const g=game,p=g.player;g.camera.yaw=0;p.pos.set(0,0,-12);let i=0;for(const e of g.enemies.list)if(e.type!=='cyclops'&&i<3){e.pos.set([-1.6,.2,2.2][i],0,[-13.5,-14,-15.5][i]);i++}g.debugStep(.5,1/60);
          for(let k=0;k<3;k++){g.input.pressedSet.add('attack');g.debugStep(.36,1/60)}g.input.pressedSet.add('heavy');g.debugStep(.95,1/60);p.receiveHit({dmg:1,dir:new p.pos.constructor(-1,0,0)});g.debugStep(.01,1/60)})()""")
        await shot('4');print('hits',await ev("[game.hud.hits,game.hud.markers.size,game.enemies.list.slice(0,3).map(e=>e.type+e.hp|0)]"))
        await pg.set_viewport_size({'width':844,'height':390});await pg.wait_for_timeout(900);print('real landscape: turned',await ev("document.querySelector('#app').classList.contains('turned')"),await ev('[game.renderer.w,game.renderer.h]'));
        await ev("(()=>{const g=game,p=g.player;p.hp=100;g.hud.hits=0;for(const e of g.enemies.list.slice(0,3)){e.hp=e.maxHp}for(let k=0;k<4;k++){g.input.pressedSet.add(k==2?'heavy':'attack');g.debugStep(k==2?.55:.28,1/60)}})()");await shot('5');print(L);await b.close()
asyncio.run(main())
