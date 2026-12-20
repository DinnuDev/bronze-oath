import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        c=await b.new_context(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,device_scale_factor=2,service_workers='block');pg=await c.new_page();L=[];ev=pg.evaluate
        pg.on('pageerror',lambda e:L.append('PE '+str(e)+(e.stack or '')[:400]))
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'medium'}))")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await ev("""async()=>{const g=game;g.renderer.r.setAnimationLoop(null);await g.startLevel('valley');g.director.skip();for(const e of g.enemies.list)if(e.type!=='cyclops'){e.alive=false;e.removed=true}g.debugStep(.05,1/60);g.player.pos.set(0,0,-8);g.camera.yaw=0;
          window.A=g.enemies.spawn('raider',{x:-3,z:-15},{});window.B=g.enemies.spawn('bone',{x:0,z:-16},{});window.C=g.enemies.spawn('sentinel',{x:3.4,z:-15},{});window.F=g.enemies.spawn('harpy',{x:5,z:-17},{});for(const e of [A,B,C,F]){e.think=function(){this.vel.set(0,0,0)};e.state='engage'}F.pos.y=3.4;F.state='circle';g.debugStep(.3,1/60);
          window.N=()=>{const t=g.javelins.target,l=g.player.lockTarget;const n=e=>e?({[0]:'raider'},e===A?'raider':e===B?'bone':e===C?'sentinel':e===F?'harpy':'?'):null;return 'target '+n(t)+' lock '+n(l)+' ammo '+g.javelins.ammo}}""")
        async def shot(n): await ev('game.renderer.render(game.scene,game.camera.cam,.016)');await pg.wait_for_timeout(600);await pg.screenshot(path=f'/tmp/G_{n}.png')
        async def at(s): return await ev("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}",s)
        cd=await c.new_cdp_session(pg)
        async def tc(t,pts): await cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y,'id':1} for x,y in pts]})
        step=lambda s:ev(f'game.debugStep({s},1/60)')
        print('auto:',await ev('N()'))
        x,y=await at('.tb.javelin');await tc('touchStart',[(x,y)]);await step(.05)
        for k in range(1,4): await tc('touchMove',[(x-34*k,y)]);await step(.05);print(' slide left',k,await ev('N()'));
        await shot('aim');await tc('touchEnd',[]);hp=await ev('[A.hp,B.hp,C.hp,F.hp]');await step(1.2);print('released: hp',hp,'->',await ev('[A.hp,B.hp,C.hp,F.hp]'),await ev('N()'))
        x,y=await at('.tb.lock')
        for k in range(5): await tc('touchStart',[(x,y)]);await step(.05);await tc('touchEnd',[]);await step(.1);print(' tap target',k+1,await ev('N()'))
        await shot('lock');await tc('touchStart',[(x,y)]);await step(.6);await tc('touchEnd',[]);await step(.1);print('hold:',await ev('N()'))
        # drops
        print(await ev("""(()=>{const g=game,p=g.player,o=[];p.hp=40;g.hud.setHp(40,100);const V=p.pos.constructor;const hp=()=>g.level.pickups.filter(q=>q.kind==='health').map(q=>q.value).join('+');
          for(const [n,e] of [['raider',A],['bone',B],['sentinel',C],['harpy',F]]){const b=g.level.pickups.filter(q=>q.kind==='health').length;e.damage(999,new V(0,0,-1));const k=g.level.pickups.filter(q=>q.kind==='health').slice(b);o.push(n+' '+k.map(q=>q.value).join('+'))}g.debugStep(1,1/60);return o.join(', ')})()"""));await shot('drop')
        print(await ev("""(()=>{const g=game,p=g.player;for(let i=0;i<40&&g.level.pickups.some(q=>q.kind==='health');i++){const q=g.level.pickups.find(q=>q.kind==='health');if(p.hp>=p.maxHp)break;p.pos.x=q.obj.position.x;p.pos.z=q.obj.position.z;g.debugStep(.5,1/60)}const r='picked up: hp '+Math.round(p.hp)+' left '+g.level.pickups.filter(q=>q.kind==='health').length;
          p.hp=p.maxHp;g.level.spawnPickup('health',p.pos,10);g.debugStep(2,1/60);const keep=g.level.pickups.filter(q=>q.kind==='health').length;p.hp=50;g.debugStep(1.5,1/60);return r+' | full health leaves it: '+keep+', once hurt: hp '+p.hp})()"""))
        print(await ev("""(()=>{const g=game,p=g.player;for(const e of g.level.encounters){e.cleared=true;e.active=false}p.pos.set(0,0,g.boss.pos.z+14);g.debugStep(.1,1/60);g.director.active&&g.director.skip();const n=()=>g.level.pickups.filter(q=>q.kind==='health').length,o=[];let was=n();for(const ph of [2,3]){g.boss.setState('engage');g.boss.hp=g.boss.maxHp*(ph===2?.58:.28);for(let i=0;i<240&&g.boss.phase<ph;i++){p.hp=p.maxHp;p.iframes=9;g.debugStep(1/60,1/60)}o.push('phase '+ph+': +'+(n()-was));was=n()}
          g.debugStep(1.5,1/60);const out=g.level.pickups.filter(q=>!g.world.inWalk(q.obj.position.x,q.obj.position.z,0)).length;g.boss.setState('engage');g.boss.hp=4;g.boss.takeHit({dmg:99,dir:new p.pos.constructor(0,0,1),knock:0});was=n();g.debugStep(1.2,1/60);g.director.active&&g.director.skip();o.push('fall: +'+(n()-was),'out of reach '+out);return o.join(', ')})()"""))
        print(L);await b.close()
asyncio.run(main())
