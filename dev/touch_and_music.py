import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
        c=await b.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,device_scale_factor=2);pg=await c.new_page();L=[];ev=pg.evaluate
        pg.on('pageerror',lambda e:L.append('PE '+str(e)+(e.stack or '')[:400]));pg.on('console',lambda m:L.append(m.text[:300]) if m.type in('error','warning') and 'GPU' not in m.text and 'GL Driver' not in m.text else None)
        await pg.add_init_script("if(!localStorage.getItem('bronze-oath-settings'))localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'medium'}));Element.prototype.requestFullscreen=()=>Promise.reject()")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await ev("()=>{game.renderer.r.setAnimationLoop(null);window.draw=()=>game.renderer.render(game.scene,game.camera.cam,.016)}")
        async def shot(n): await ev('draw()');await pg.wait_for_timeout(700);await pg.screenshot(path=f'/tmp/U_{n}.png')
        async def tap(sel): 
            r=await ev("s=>{const e=document.querySelector(s);e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}",sel);await pg.touchscreen.tap(*r)
        await tap('.tap');await tap('.cine-skip');await tap('[data-act=levels]');await shot('levels');await ev("document.querySelector('.panel').scrollTop=9999");await pg.wait_for_timeout(100)
        await tap('[data-id=valley]');await pg.wait_for_function('game.director.active');await tap('.cine-skip')
        print('music',await ev("(async()=>{await new Promise(r=>setTimeout(r,2500));const a=game.audio;return [a.theme,a.musicOn,!!a.parts.calm.src,!!a.parts.battle.src,!!a.bossBuf,a.parts.calm.g.gain.value.toFixed(2)]})()"))
        # harpies: javelin through the real button, then shield
        print(await ev("""(()=>{const g=game,p=g.player;g.save.data.weapons.owned=['sword','spear'];p.applyStats(g.save.data);for(const e of g.enemies.list)if(e.type!=='cyclops'){e.alive=false;e.removed=true}g.debugStep(.05,1/60);p.pos.set(0,0,-8);g.camera.yaw=0;window.H=g.enemies.spawn('harpy',{x:-1.5,z:-15},{alert:true});g.enemies.spawn('raider',{x:3,z:-14},{});g.debugStep(1.2,1/60);return 'target '+g.javelins.target?.type+' hint '+g.hud.hintEl.className})()"""))
        await shot('play')
        await tap('.tb.javelin');await ev("game.debugStep(.18,1/60)");print('thrown',await ev("[game.player.state,game.javelins.ammo,H.state,H.pos.y]"));await ev("game.debugStep(.08,1/60)");await shot('throw');await ev("game.debugStep(.75,1/60)");print('after',await ev("[H.state,+H.pos.y.toFixed(2),H.hp,H.finishable]"));await shot('down')
        print(await ev("""(()=>{const g=game,p=g.player;H.alive=false;H.removed=true;g.debugStep(.1,1/60);const h=window.H=g.enemies.spawn('harpy',{x:0,z:-14},{alert:true});h.cool=0;p.hp=p.maxHp;g.input.touchHeld.add('block');const s=new Set();for(let i=0;i<300&&h.alive&&h.state!=='stagger';i++){p.facing=Math.atan2(h.pos.x-p.pos.x,h.pos.z-p.pos.z);for(const e of g.enemies.list)if(e!==h&&e.type!=='cyclops')e.cool=9;g.debugStep(1/60,1/60);s.add(h.state)}g.input.touchHeld.delete('block');return 'shield: '+[...s].join('>')+' now '+h.state+' hp '+p.hp})()"""))
        await ev('game.pause()');await tap('[data-act=settings]');await tap('[data-tab=controls]');await shot('settings')
        await tap('[data-act=edit-layout]');await shot('edit')
        cd=await c.new_cdp_session(pg);r=await ev("(()=>{const r=document.querySelector('.tb.jump').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
        async def tc(t,pts): await cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':i} for x,y,i in pts]})
        await tc('touchStart',[(r[0],r[1],1)]);await tc('touchMove',[(r[0]-60,r[1]-30,1)]);await tc('touchEnd',[]);print('moved',r,await ev("(()=>{const r=document.querySelector('.tb.jump').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()"))
        await tap('[data-e=done]');await pg.wait_for_timeout(200);print('saved',await ev("JSON.stringify([game.settings.layout,game.ui.current,!!game.touch.edit])"))
        await ev("game.settings.leftHanded=true;game.settings.layout={};game.applySettings();game.ui.back();game.ui.back()");await ev('game.debugStep(.1,1/60)');await shot('left')
        await ev("game.settings.leftHanded=false;game.applySettings()")
        # switch through every chapter twice: memory and music follow
        for id in ['temple','valley','underworld','labyrinth','olympus','shores','temple','olympus']:
            await ev(f"(async()=>{{await game.startLevel('{id}');game.director.active&&game.director.skip();game.boss.alive;game.player.pos.set(0,0,game.boss.pos.z+23);game.level.encounters.forEach(e=>{{e.cleared=true;e.active=false}});game.debugStep(.1,1/60)}})()")
            await ev("(()=>{const d=game.director;if(d.active){if(d.shots.length>2){d.next();}game.debugStep(d.left*.75,1/60)}})()");await shot('boss_'+id)
            await ev("game.director.active&&game.director.skip()");print(id,await ev("JSON.stringify(game.renderer.r.info.memory)+' progs '+game.renderer.r.info.programs.length+' '+game.audio.theme+' '+game.state"))
        await pg.wait_for_timeout(2500);print('boss music',await ev("[game.audio.theme,!!game.audio.parts.boss.src,game.audio.parts.boss.g.gain.value.toFixed(2),game.audio.parts.calm.g.gain.value.toFixed(2)]"))
        print(L[:8]);await b.close()
asyncio.run(main())
