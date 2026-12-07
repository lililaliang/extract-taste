"""Capture comparable viewport bands from two pages. Requires Playwright, Chromium and Pillow."""
import argparse
import asyncio
import html
import io
import json
import re
from pathlib import Path
from urllib.parse import urljoin

from PIL import Image
from playwright.async_api import async_playwright


def name_for(value):
    if not re.fullmatch(r'[a-zA-Z0-9_-]+', value):
        raise ValueError(f'Invalid band id {value!r}')
    return value


async def screenshot(browser, config, side, width, height, base, destination):
    page = await browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=1)
    url = urljoin(base, config[side])
    async def open_page():
        await page.goto(url, wait_until='load')
        await page.evaluate('()=>document.fonts.ready')
    records = {}
    try:
        await open_page()
        for band in config['bands']:
            key = name_for(band['id'])
            settings = {**band, **band.get(side, {})}
            if width not in settings.get('widths', [width]):
                continue
            for action in settings.get('actions', []):
                await page.locator(action).click(timeout=5000)
            anchor = page.locator(settings['selector'])
            if await anchor.count() != 1 or not await anchor.is_visible():
                raise ValueError(f'{side} {width}px {key}: expected one visible anchor')
            # Enter by scrolling so lazy-loaded media and scroll-triggered layouts paint.
            for _ in range(2):
                await anchor.evaluate("""(el,where)=>{
                    if(where==='current')return;
                    const r=el.getBoundingClientRect();
                    const dy=where==='end'?r.bottom-innerHeight:r.top;
                    window.scrollBy({top:dy,behavior:'instant'});
                }""", settings.get('edge','current' if settings.get('actions') else 'start'))
                await page.wait_for_timeout(settings.get('settleMs', 300))
            await page.evaluate("""async()=>{await Promise.all([...document.images].filter(el=>{
                const r=el.getBoundingClientRect();return r.width&&r.top<innerHeight&&r.bottom>0;
            }).map(el=>Promise.race([el.decode().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,2000))]))) }""")
            box = await anchor.bounding_box()
            visible = box and box['y'] < height and box['y'] + box['height'] > 0
            if not visible:
                raise ValueError(f'{side} {width}px {key}: anchor outside viewport after scroll')
            raw = await page.screenshot(type='png', caret='hide')
            filename = f'{width}-{key}-{side}.webp'
            Image.open(io.BytesIO(raw)).convert('RGB').save(destination / filename, quality=82, method=4)
            records[key] = {'image':filename, 'rect':{k:round(v,2) for k,v in box.items()}}
            if settings.get('actions'):
                await open_page()
        return records
    finally:
        await page.close()


async def run(args):
    manifest = args.manifest.resolve()
    config = json.loads(manifest.read_text())
    bands = config['bands']
    if not bands or len(set(b['id'] for b in bands)) != len(bands):
        raise ValueError('Supply unique visual band ids')
    dest = args.output
    dest.mkdir(parents=True, exist_ok=True)
    labels = config.get('labels', ['01 Reference', '03 Application'])
    result = {}
    esc = lambda value: html.escape(str(value), quote=True)
    sections, nav = [], []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        for width,height in config['viewports']:
            sides = await asyncio.gather(*(screenshot(browser, config, side, width, height, manifest.as_uri(), dest) for side in ('source','target')),return_exceptions=True)
            for result_or_error in sides:
                if isinstance(result_or_error,BaseException):
                    raise result_or_error
            if sides[0].keys() != sides[1].keys():
                raise ValueError('Missing corresponding visual bands')
            result[str(width)] = {'height':height, 'source':sides[0], 'target':sides[1]}
            anchors=[]
            for b in bands:
                key=b['id']
                if key not in sides[0]:
                    continue
                ident=f'v{width}-{key}'
                anchors.append(f'<a href="#{ident}">{esc(b["label"])}</a>')
                panels=[]
                for idx, data in enumerate(sides):
                    img=data[key]['image']
                    panels.append(f'<figure><figcaption>{esc(labels[idx])}</figcaption><a href="{img}"><img width="{width}" height="{height}" loading="lazy" src="{img}" alt="{esc(labels[idx])} · {esc(b["label"])}"></a></figure>')
                sections.append(f'<section id="{ident}"><h2>{esc(b["label"])} <small>{width} × {height}</small></h2><div>{"".join(panels)}</div><a href="#top">↑ 目录</a></section>')
            nav.append(f'<details{" open" if width == config["viewports"][0][0] else ""}><summary>{width} × {height}</summary><nav>{"".join(anchors)}</nav></details>')
        await browser.close()
    (dest/'bands.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    title=esc(config.get('title','页面对照'))
    style=':root{font:15px/1.5 system-ui;color:#202020;background:#f6f6f6}body{max-width:1650px;margin:auto;padding:20px}h1{font-size:26px;margin:0}section{margin:36px 0}section div{display:grid;grid-template-columns:1fr 1fr;gap:8px}small,figcaption{font:13px system-ui;color:#555}figure{margin:0;min-width:0}img{width:100%;height:auto;display:block;margin:6px 0}nav{display:flex;flex-wrap:wrap;gap:4px 18px;margin:6px 0 14px}a{color:inherit}summary{cursor:pointer}@media(max-width:640px){body{padding:12px}section div{gap:4px}}'
    (dest/'index.html').write_text(f'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title><style>{style}</style><main id="top"><h1>{title}</h1><p>{esc(config.get("provenance",""))}</p><p>左右使用相同视口。点图可查看原尺寸。</p>{"".join(nav)}{"".join(sections)}</main></html>')
    print('Captured',sum(len(v['source']) for v in result.values()),'paired bands')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--channel', default='chrome', help='Installed Playwright browser channel (default: chrome)')
    asyncio.run(run(parser.parse_args()))
