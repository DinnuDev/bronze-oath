# Dying to a giant, coming back, leaving mid-fight and walking into the next chapter: nothing may be left over. Also reports draw cost.
import asyncio,sys,json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':480,'height':270});pg.on('pageerror',lambda e:print('PE',e,(e.stack or '')[:400]));pg.on('console',lambda m:print('C',m.text[:300]) if m.type=='error' and 'google' not in m.text and 'ERR_' not in m.text else None)
        await pg.add_init_script("localStorage.setItem('bronze-oath-settings',JSON.stringify({preset:'%s'}))"%(sys.argv[1] if len(sys.argv)>1 else 'low'))
        await pg.goto('http://localhost:4173/');await pg.wait_for_function('window.game&&game.ui&&game.ui.current==="splash"',timeout=120000)
        await pg.evaluate("""()=>{const g=game;g.renderer.r.setAnimationLoop(null);window.step=(s)=>{for(let i=0;i<s*60;i++)g.debugStep(1/60-1e-6,1/60)};window.skip=()=>{let n=0;while(g.state==='cine'&&n++<20)g.director.skip()};
          window.cost=()=>{const R=g.renderer.r,I=R.info;I.autoReset=false;I.reset();g.renderer.render(g.scene,g.camera.cam,.016);const o={calls:I.render.calls,tris:Math.round(I.render.triangles/1000)+'k',tex:I.memory.textures,geo:I.memory.geometries};I.autoReset=true;return o}}""")
        for id in ['shores','temple','valley','underworld','labyrinth','olympus','shores']:
            r=await pg.evaluate("""async(id)=>{const g=game,out={id};await g.startLevel(id);skip();step(.3);out.start=cost();const A=g.level.bossDef.arena;
              // light both flames, then walk into the court
              for(const c of g.level.checkpoints){g.player.pos.set(c.x,0,c.z);step(.2);skip()} out.cp=g.level.activeCheckpoint?.id; for(const e of g.level.encounters)e.cleared=true;
              const enter=()=>{g.player.pos.set(0,0,A.z1-16);step(.2);out.state=g.state;skip();if(g.level.guarding){g.player.hp=1e4;g.boss.takeHit({dmg:1e5,dir:g.player.vel});g.boss.hp=1;g.boss.phase=3;g.boss.takeHit({dmg:1e5,dir:{x:0,y:0,z:1}});if(g.boss.alive)g.boss.die();step(6);skip()}step(5)};
              enter();out.fight=[g.boss.def.short,g.boss.state,g.level.bossState,g.enemies.list.length];out.fightCost=cost();const n0=g.scene.children.length;
              g.player.hp=1;g.player.iframes=0;g.player.state='loco';g.player.receiveHit({dmg:999,dir:{x:0,y:0,z:1},attacker:null,unblockable:true});out.dead=g.state;step(1);
              await g.startLevel(id,true,true);step(.5);out.back=[g.state,g.boss&&g.boss.state,g.boss&&g.boss.hp===g.boss.maxHp,g.level.puzzles.map(p=>p.solved),+g.player.pos.z.toFixed(1),g.enemies.list.filter(e=>e.type==='limb').length];
              enter();out.again=[g.boss.state,g.state,g.boss.scripts?.length];out.kids=[n0,g.scene.children.length];
              // win, and see the altar come up
              const T=g.boss;let k=0;while(T.alive&&k++<40){T.state='stagger';T.hurt(T.maxHp*.2);step(.1)}step(1);out.win=[g.state,g.level.bossState];skip();step(3);out.altar=[g.level.altarReady,g.state];return out}""",id)
            print(json.dumps(r),flush=True)
        print(await pg.evaluate("()=>JSON.stringify([Object.keys(game.assets.titans),Object.keys(game.enemies.pools)])"));await b.close()
asyncio.run(main())
