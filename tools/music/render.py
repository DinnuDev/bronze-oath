"""Render the score to public/music/<chapter>_<part>.mp3 (needs playwright, Chrome, ffmpeg).
Each file holds the loop with half a second of itself wrapped round both ends, so any window of exactly one
loop length is seamless whatever padding the codec adds. Lengths go to src/config/music.json."""
import asyncio, base64, json, pathlib, subprocess, http.server, threading, functools, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 5198), functools.partial(Q, directory=str(ROOT / 'tools/music')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
JS = """async([id,part])=>{const {render}=await import('/score.js');const b=await render(id,part),n=b.length,sr=b.sampleRate,w=sr/2,a=new Int16Array((n+2*w)*2),L=b.getChannelData(0),R=b.getChannelData(1);
 for(let i=0;i<n+2*w;i++){const j=(i-w+n)%n;a[i*2]=L[j]*32700;a[i*2+1]=R[j]*32700} const u=new Uint8Array(a.buffer);let s='';for(let i=0;i<u.length;i+=8190)s+=btoa(String.fromCharCode(...u.subarray(i,i+8190)));return [n/sr,s]}"""
async def main():
    f = ROOT / 'src/config/music.json'; out = json.loads(f.read_text()) if f.exists() else {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        async def one(id, part):
            pg = await b.new_page(); await pg.goto('http://127.0.0.1:5198/score.js')
            n, raw = await pg.evaluate(JS, [id, part]); await pg.close()
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', str(ROOT / f'public/music/{id}_{part}.mp3')], input=b''.join(base64.b64decode(raw[i:i+10920]) for i in range(0, len(raw), 10920)), check=True)
            out.setdefault(id, {})[part] = n; print(id, part, round(n, 2), flush=True)
        ids = sys.argv[1:] or ['shores', 'temple', 'valley', 'underworld', 'labyrinth', 'olympus']
        for id in ids: await asyncio.gather(*(one(id, k) for k in ['calm', 'battle', 'boss']))
        await b.close()
    f.write_text(json.dumps(out, indent=1))
asyncio.run(main())
