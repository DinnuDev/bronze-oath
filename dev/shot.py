import sys, asyncio
from playwright.async_api import async_playwright
async def main(url, out, w=1400, h=700, wait=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':w,'height':h})
        logs=[]
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}'))
        pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(url)
        try: await pg.wait_for_function('window.done===true', timeout=60000)
        except Exception as e: logs.append('timeout')
        await pg.screenshot(path=out)
        for l in logs[:30]: print(l)
        await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2]))
