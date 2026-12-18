import sys, asyncio, json
from playwright.async_api import async_playwright
# usage: play.py out_prefix script.json  (list of steps)
async def main(prefix, steps, w=1280, h=720, mobile=False):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width':w,'height':h}, has_touch=mobile, is_mobile=mobile, device_scale_factor=1)
        pg = await ctx.new_page()
        logs=[]
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error','warning') and 'GPU stall' not in m.text and 'GL Driver' not in m.text else None)
        pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto('http://localhost:4173/')
        await pg.wait_for_function('window.game && window.game.state==="menu"', timeout=120000)
        n=0
        for s in steps:
            k=s[0]
            if k=='shot': n+=1; await pg.screenshot(path=f'{prefix}_{s[1]}.png')
            elif k=='js': r = await pg.evaluate(s[1]); (r is not None) and print('JS>', r)
            elif k=='wait': await pg.wait_for_timeout(s[1])
            elif k=='down': await pg.keyboard.down(s[1])
            elif k=='up': await pg.keyboard.up(s[1])
            elif k=='press': await pg.keyboard.press(s[1])
            elif k=='click': await pg.mouse.click(s[1], s[2])
            elif k=='tap': await pg.touchscreen.tap(s[1], s[2])
        for l in logs[:40]: print(l)
        await b.close()
steps=json.loads(open(sys.argv[2]).read())
mob = len(sys.argv)>3 and sys.argv[3]=='mobile'
w,h = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv)>5 else (1280,720)
asyncio.run(main(sys.argv[1], steps, w, h, mob))
