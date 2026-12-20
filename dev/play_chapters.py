# play chapters start to finish with a simple bot that only uses real inputs
import asyncio,sys,json
from playwright.async_api import async_playwright
BOT="""(sec)=>{const g=game,p=g.player,log=[];const B=window.BB||={i:0,stuck:0,lx:0,lz:0,hits:0,dmg:0,jav:0,down:0,st:0,maxCpu:0};const keys=(...k)=>{for(const a of ['up','down','left','right','sprint','block'])g.input.held.delete(a);for(const a of k)g.input.held.add(a)},tap=a=>g.input.pressedSet.add(a);
 const R=[[0,9],...(g.level.def.route||[]),[0,g.level.bossDef.pos.z+22]];
 for(let i=0;i<sec*60;i++){const step=()=>g.debugStep(1/60-1e-6,1/60);
  if(g.state==='cine'){keys();step();continue} if(g.state!=='playing'){log.push('STATE '+g.state);break}
  if(p.hp<35){p.hp=p.maxHp;B.heals=(B.heals||0)+1}
  let foe=null,bd=1e9,air=null;for(const e of g.enemies.list){if(!e.alive||e.spawning||['dormant','idle','patrol'].includes(e.state))continue;const d=Math.hypot(e.pos.x-p.pos.x,e.pos.z-p.pos.z);if(e.pos.y>1.5&&d<22)air=e;if(d<bd&&e.pos.y<1.5&&g.world.lineClear(p.pos.x,p.pos.z,e.pos.x,e.pos.z)){bd=d;foe=e}}
  const al=foe&&bd<12;let tx,tz;
  if(g.level.altarReady){tx=0;tz=g.level.altarPos.z+2.6;if(Math.hypot(p.pos.x-tx,p.pos.z-tz)<1.8){keys();tap('interact');step();continue}}
  else if(al){tx=foe.pos.x;tz=foe.pos.z}
  else{while(B.st<R.length-1&&Math.hypot(p.pos.x-R[B.st][0],p.pos.z-R[B.st][1])<2.5)B.st++;[tx,tz]=R[B.st]; const E=g.level.encounters.find(e=>e.active&&e.lock?.length);if(E){const a=E.enemies.find(e=>e.alive);if(a){tx=a.pos.x;tz=a.pos.z}}}
  let a=Math.atan2(tx-p.pos.x,tz-p.pos.z);for(const o of [0,.5,-.5,1,-1,1.5,-1.5,2.2,-2.2]){const q=a+o;if(!g.world.hitsObstacle(p.pos.x+Math.sin(q)*1.2,p.pos.z+Math.cos(q)*1.2,.35)){a=q;break}}
  g.camera.yaw=a+Math.PI;
  if(air&&g.javelins.ammo>0&&p.state==='loco'&&i%20===0){tap('javelin');B.jav++}
  const danger=al&&(foe.state==='strike'&&bd<3.5||foe.state==='windup'&&foe.stateT>(foe.atk?foe.atk.windup*.85:.5)&&bd<3.2||foe.type==='cyclops'&&['sweepWind','smashWind','stompWind'].includes(foe.state)&&foe.stateT>.6&&bd<7);
  if(al&&bd<(foe.type==='cyclops'?3.6:2.6)){if(danger&&Math.random()<.35){keys('left');tap('dodge')}else{keys();if(i%6===0)tap(Math.random()<.12?'heavy':'attack')}if(p.wrath>=100)tap('special')}else keys('up');
  const t=performance.now();try{step()}catch(e){log.push('THROW '+e.message+(e.stack||'').slice(0,300));break}B.maxCpu=Math.max(B.maxCpu,performance.now()-t);
  if(i%120===0){const en=g.level.encounters.some(e=>e.active);if(Math.hypot(p.pos.x-B.lx,p.pos.z-B.lz)<.6&&!al&&!g.level.altarReady){if(++B.stuck>6){log.push('STUCK '+p.pos.x.toFixed(1)+','+p.pos.z.toFixed(1)+' wp'+B.st);break}}else B.stuck=0;B.lx=p.pos.x;B.lz=p.pos.z}}
 return {pos:[+p.pos.x.toFixed(1),+p.pos.z.toFixed(1)],st:g.state,boss:g.level.bossState,bhp:g.boss&&Math.round(g.boss.hp),enc:g.level.encounters.map(e=>e.id+(e.cleared?'+':e.active?'w'+e.wave:'-')).join(' '),kills:g.level.stats.kills,t:Math.round(g.level.stats.time),jav:B.jav,heals:B.heals||0,cpu:+B.maxCpu.toFixed(1),log}}"""
async def main(id):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':480,'height':270});L=[];pg.on('pageerror',lambda e:L.append('PE '+str(e)+(e.stack or '')[:300]))
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'low'}))")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await pg.evaluate(f"(async()=>{{game.renderer.r.setAnimationLoop(null);await game.startLevel('{id}')}})()")
        for k in range(7):
            r=await pg.evaluate(BOT,60)
            if r['log']: break
        print(id,json.dumps(r),L[:3],flush=True);await b.close()
async def all():
    ids=sys.argv[1].split(',');await asyncio.gather(*(main(i) for i in ids[:2]));
    for i in ids[2:]: await main(i)
asyncio.run(all())
