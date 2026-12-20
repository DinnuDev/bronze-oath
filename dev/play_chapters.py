# Plays chapters start to finish with a simple bot that uses the game's own inputs (puzzles are worked through their own controls).
#   npx vite preview --port 4173   then   python3 dev/play_chapters.py shores,temple
import asyncio,sys,json
from playwright.async_api import async_playwright
BOT=r"""(sec)=>{const g=game,p=g.player,L=g.level,log=[];const B=window.BB||={stuck:0,lx:0,lz:0,jav:0,st:0,heals:0,use:0,lost:0,pz:{},t0:{}};const keys=(...k)=>{for(const a of ['up','down','left','right','sprint','block'])g.input.held.delete(a);for(const a of k)g.input.held.add(a)},tap=a=>g.input.pressedSet.add(a);
 const A=L.bossDef.arena,R=[[0,9],...(L.def.route||[]),[(A.x0+A.x1)/2,A.z1-16]];
 const near=(x,z,d)=>Math.hypot(p.pos.x-x,p.pos.z-z)<d;
 // what the puzzle needs next: [x,z, how close, action]
 const puzzle=()=>{const z=L.puzzles[0];if(!z||z.solved||!L.activeCheckpoint&&L.id==='shores')return null;const its=L.interactables.filter(i=>i.enabled());
  if(L.id==='shores'){const st=its.filter(i=>i.prompt==='Push the statue');const PL=[[-14,-157],[14,-152]];if(!B.plan)B.plan=[[0,'x',-1],[0,'x',-1],[0,'x',-1],[0,'z',-1],[0,'z',-1],[1,'x',1],[1,'x',1],[1,'z',1],[1,'z',1]];const a=B.plan[0];if(!a)return null;const s=st.find(q=>q.x<0===(a[0]===0))||st[a[0]];if(!s)return null;const dx=a[1]==='x'?a[2]:0,dz=a[1]==='z'?a[2]:0;return [s.x-dx*1.9,s.z-dz*1.9,.45,()=>{if(B.use>g.time)return;B.use=g.time+1.6;p.facing=Math.atan2(dx,dz);tap('interact');B.plan.shift()}]}
  if(L.id==='temple'){const m=its.filter(i=>i.prompt==='Turn the mirror');const goal=[2,1,2,4,6],start=[4,7,3,1,2];B.c||=goal.map((v,i)=>(v-start[i]+8)%8);const i=B.c.findIndex(v=>v>0);if(i<0)return null;return [m[i].x,m[i].z,1.9,()=>{if(B.use>g.time)return;B.use=g.time+1;B.c[i]--;tap('interact')}]}
  if(L.id==='valley'){if(p.pos.z>-208)return null;return [0,-216,2.5,()=>{const e=L.marks.find(m=>m.alive&&!m.ghost&&!m.ring);if(e&&g.javelins.ammo>0&&(B.ammo||g.javelins.ammo===3)&&B.use<g.time){B.ammo=1;g.javelins.choice=e;g.javelins.choiceT=3;g.javelins.target=e;tap('javelin');B.use=g.time+1.1}if(!g.javelins.ammo)B.ammo=0}]}
  if(L.id==='underworld'){const b=[[-16,-78],[16,-80],[-15,-103],[15,-104],[0,-91]],o=[1,2,4,0,3];const n=o.find(i=>its.some(q=>q.prompt==='Light the bowl'&&q.x===b[i][0]&&q.z===b[i][1]));if(n===undefined)return null;return [b[n][0],b[n][1],2,()=>{if(B.use>g.time)return;B.use=g.time+1;tap('interact')}]}
  if(L.id==='labyrinth'){if(p.pos.z>-139)return null;const o=[[20.5,-150],[-20.5,-150]];B.l||=0;if(B.l>1)return null;const q=o[B.l];if(Math.abs(p.pos.x-q[0])>14&&p.pos.z>-147)return [0,-150,1.5,()=>{B.c0=1}];return [q[0],q[1],1.9,()=>{if(B.use>g.time)return;B.use=g.time+1.2;tap('interact');B.l++}]}
  if(L.id==='olympus'){const s=[[6.5,-82],[13,-81],[19.5,-82]];B.n||=[2,1,4];const i=B.n.findIndex(v=>v>0);if(i<0)return null;return [s[i][0],s[i][1],2,()=>{if(B.use>g.time)return;B.use=g.time+1;tap('interact');B.n[i]--}]}
 };
 for(let i=0;i<sec*60;i++){const step=()=>g.debugStep(1/60-1e-6,1/60);
  if(g.state==='cine'){keys();step();continue} if(g.state!=='playing'){log.push('STATE '+g.state);break}
  if(p.hp<45){p.hp=p.maxHp;B.heals++}
  const T=g.boss&&g.boss.giant&&g.boss.alive&&g.boss.state!=='dormant'?g.boss:null;if(T)B.t0[T.kind||T.def.kind]??=L.stats.time;
  let foe=null,bd=1e9,air=null;for(const e of g.enemies.list){if(!e.alive||e.ghost||e.spawning||['dormant','idle','patrol'].includes(e.state))continue;const d=Math.hypot(e.pos.x-p.pos.x,e.pos.z-p.pos.z)-(e.fixed?e.radius:0);if(e.pos.y>1.5&&d<40)air=e;if(d<bd&&e.pos.y<1.5&&(e.fixed||g.world.lineClear(p.pos.x,p.pos.z,e.pos.x,e.pos.z))){bd=d;foe=e}}
  const al=foe&&bd<(T?34:12);let tx,tz,pz=null,act=null;
  if(L.altarReady){tx=L.altarPos.x;tz=L.altarPos.z+2.6;if(near(tx,tz,1.6)){keys();tap('interact');step();continue}}
  else if(al){tx=foe.pos.x;tz=foe.pos.z}
  else if(T){tx=p.pos.x+Math.sin(g.time*.6)*5;tz=Math.max(A.z0+10,Math.min(A.z1-8,p.pos.z+Math.cos(g.time*.6)*5));
   if(T.mirrors){const m=T.mirrors.find(m=>m.lit<=0);if(m){tx=m.x;tz=m.z;if(near(tx,tz,2.4)&&B.use<g.time){B.use=g.time+.8;tap('interact')}}}
   if(T.guns&&T.mode==='stand'){const m=T.guns.filter(m=>m.cool<=0).sort((a,b)=>Math.hypot(a.x-p.pos.x,a.z-p.pos.z)-Math.hypot(b.x-p.pos.x,b.z-p.pos.z))[0];if(m){tx=m.x;tz=m.z;if(near(tx,tz,2.6)&&B.use<g.time){B.use=g.time+.8;tap('interact')}}}
   if(T.spear?.visible){p.facing=Math.atan2(T.at.x-p.pos.x,T.at.z-p.pos.z);keys('block');g.camera.yaw=p.facing+Math.PI;step();continue}}
  else{if(!L.encounters.some(e=>e.active&&e.lock?.length))pz=puzzle();if(pz){tx=pz[0];tz=pz[1];if(near(tx,tz,pz[2])){keys();pz[3]();step();B.lx=0;continue}}
   else{while(B.st<R.length-1&&near(R[B.st][0],R[B.st][1],2.5))B.st++;[tx,tz]=R[B.st]}
   const E=L.encounters.find(e=>e.active&&e.lock?.length);if(E){const a=E.enemies.find(e=>e.alive);if(a){tx=a.pos.x;tz=a.pos.z}}}
  let a=Math.atan2(tx-p.pos.x,tz-p.pos.z);const rr=pz&&L.id==='shores'?.5:.35;for(const o of [0,.5,-.5,1,-1,1.5,-1.5,2.2,-2.2]){const q=a+o;if(!g.world.hitsObstacle(p.pos.x+Math.sin(q)*1.2,p.pos.z+Math.cos(q)*1.2,rr)){a=q;break}}
  if(L.id==='underworld'&&p.pos.z<-113.6&&p.pos.z>-150&&!al){const S=[[0,3],[1],[3],[],[0],[2],[],[3],[1],[0],[2]],r=Math.floor((-116.4-p.pos.z+1.2)/3);let k=r;while(k<11&&k>=0&&!S[k].length)k++;a=Math.atan2(0-p.pos.x,-152-p.pos.z);keys('up','sprint')}
  g.camera.yaw=a+Math.PI;
  if(air&&g.javelins.ammo>0&&p.state==='loco'&&i%20===0&&!(T&&T.guns)){tap('javelin');B.jav++}
  const danger=al&&!foe.fixed&&(foe.state==='strike'&&bd<3.5||foe.state==='windup'&&foe.stateT>(foe.atk?foe.atk.windup*.85:.5)&&bd<3.2||foe.type==='cyclops'&&['sweepWind','smashWind','stompWind'].includes(foe.state)&&foe.stateT>.6&&bd<7);
  if(al&&bd<(foe.type==='cyclops'?3.6:foe.fixed?1.6:2.6)){if(danger&&Math.random()<.35){keys('left');tap('dodge')}else{keys();if(i%6===0)tap(Math.random()<.12?'heavy':'attack')}if(p.wrath>=100)tap('special')}else if(!(L.id==='underworld'&&p.pos.z<-113.6&&p.pos.z>-150))keys('up',...(al&&foe.fixed?['sprint']:[]));
  try{step()}catch(e){log.push('THROW '+e.message+(e.stack||'').slice(0,400));break}
  if(i%120===0&&!T){if(Math.hypot(p.pos.x-B.lx,p.pos.z-B.lz)<.6&&!al&&!L.altarReady){if(++B.stuck>8){log.push('STUCK '+p.pos.x.toFixed(1)+','+p.pos.z.toFixed(1)+' to '+[tx,tz]+' wp'+B.st);break}}else B.stuck=0;B.lx=p.pos.x;B.lz=p.pos.z}}
 return {pos:[+p.pos.x.toFixed(1),+p.pos.z.toFixed(1)],st:g.state,boss:L.bossState,guard:L.guarding,bhp:g.boss&&Math.round(g.boss.hp)+'/'+(g.boss.round??''),pz:L.puzzles.map(x=>x.solved),enc:L.encounters.map(e=>e.id+(e.cleared?'+':e.active?'w'+e.wave:'-')).join(' '),cp:L.activeCheckpoint?.id,t:Math.round(L.stats.time),tb:B.t0,jav:B.jav,heals:B.heals,log}}"""
async def main(id):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':480,'height':270});L=[];pg.on('pageerror',lambda e:L.append('PE '+str(e)+(e.stack or '')[:300]))
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'low'}))")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await pg.evaluate(f"(async()=>{{game.renderer.r.setAnimationLoop(null);await game.startLevel('{id}')}})()")
        for k in range(14):
            r=await pg.evaluate(BOT,60)
            if r['log'] or '-v' in sys.argv: print(id,json.dumps(r),flush=True)
            if r['log']: break
        print('END',id,json.dumps(r),L[:3],flush=True);await b.close()
async def all():
    ids=sys.argv[1].split(',')
    for i in range(0,len(ids),2): await asyncio.gather(*(main(x) for x in ids[i:i+2]))
asyncio.run(all())
