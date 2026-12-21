# Boss mechanics: perfect-evade openings, giant armour, Argeon's returned boulder, Oreios' steam vents, softer boss damage.
import asyncio,sys,json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':480,'height':270});pg.on('pageerror',lambda e:print('PE',e,(e.stack or '')[:400]))
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'low'}))")
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await pg.evaluate("""()=>{const g=game;g.renderer.r.setAnimationLoop(null);window.step=(s)=>{for(let i=0;i<s*60;i++)g.debugStep(1/60-1e-6,1/60)};window.skip=()=>{let n=0;while(g.state==='cine'&&n++<20)g.director.skip()}}""")
        r=await pg.evaluate("""async()=>{const g=game,out={};await g.startLevel('shores');skip();step(.3);const A=g.level.bossDef.arena;
          for(const e of g.level.encounters)e.cleared=true; g.player.pos.set(0,0,A.z1-16);step(.3);skip();step(4);
          const B=g.boss; out.guard=[B.type,B.state,g.camera.focus===B];
          // softer damage from the boss
          g.player.state='loco';g.player.invuln=false;g.player.iframes=0;let h=g.player.hp;g.player.receiveHit({dmg:20,dir:{x:0,y:0,z:1},attacker:B,unblockable:true});out.bossHit=+(h-g.player.hp).toFixed(1);step(.6);
          // perfect evade opens him up
          g.player.state='dodge';g.player.invuln=true;g.player.iframes=0;out.evade=g.player.receiveHit({dmg:20,dir:{x:0,y:0,z:1},attacker:B});out.open=+(B.openUntil-g.time).toFixed(2);g.player.invuln=false;g.player.state='loco';
          // returned boulder: shield raised toward him as it lands
          g.player.pos.set(B.pos.x,0,B.pos.z+9);g.player.facing=Math.PI;g.player.state='block';g.player.blockT=1;const hp0=B.hp;
          B.setState('throw');B.projectile={from:B.pos.clone().setY(6),to:g.player.pos.clone(),t:0,dur:.3,decal:null};for(let i=0;i<60;i++){g.player.state='block';B.updateProjectile(1/60);B.updateReturn(1/60)}
          out.boulder=[B.state,Math.round(hp0-B.hp)];g.player.state='loco';
          B.hp=1;B.phase=3;B.takeHit({dmg:1e5,dir:{x:0,y:0,z:1}});if(B.alive)B.die();step(6);skip();step(6);skip();step(3);
          const T=g.boss;out.giant=[T.def.short,T.state,T.vents.filter(v=>v.g.visible).length];
          // armour: an open fist, struck plainly, then while opened up
          const f=T.fist.L;f.open();let a=T.hp;T.hitLimb(f,{dmg:40,dir:{x:0,y:0,z:1}});const plain=a-T.hp;
          g.player.state='dodge';g.player.invuln=true;g.player.iframes=0;T.lastOpen=-99;g.player.receiveHit({dmg:20,dir:{x:0,y:0,z:1},attacker:T,unblockable:true});g.player.invuln=false;g.player.state='loco';
          a=T.hp;T.hitLimb(f,{dmg:40,dir:{x:0,y:0,z:1}});const opened=a-T.hp;out.armor=[+plain.toFixed(1),+opened.toFixed(1),T.exposed];
          // steam vent scalds a fist
          const v=T.vents[0];a=T.hp;const ok=T.ventCheck({x:v.x,z:v.z},'R');out.vent=[ok,T.fist.R.broken,Math.round(a-T.hp),v.cool>0];
          out.again=T.ventCheck({x:v.x,z:v.z},'L');step(2);out.alive=[T.alive,g.state];return out}""")
        print(json.dumps(r));await b.close()
asyncio.run(main())
