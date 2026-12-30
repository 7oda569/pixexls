import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const clickText = async (text) => {
  const box = await p.evaluate((text) => {
    const el = [...document.querySelectorAll('button, .chip, .mnav, .mep-tab, .tool, .mqt, .mep-act, .menu-item')].filter(x => x.offsetParent).find(x => (x.textContent || '').trim().includes(text));
    if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (el.textContent||'').trim().slice(0,16) };
  }, text);
  if (!box) return null;
  await p.mouse.click(box.x, box.y); await new Promise(r => setTimeout(r, 900)); return box;
};
await clickText('1080×1080'); await clickText('تمام');
log.push('filters tab: ' + JSON.stringify(await clickText('فلاتر')));
log.push('SLIDERS ' + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('#mep-body input[type=range], #mep-body input[type=number]')].filter(x=>x.offsetParent).map(x=>x.id))));
log.push('PANEL TITLE ' + JSON.stringify(await p.evaluate(() => (document.querySelector('.mep-tab.active')||{}).textContent)));
// text tool then tap, after having used shapes
await clickText('أشكال');
await p.mouse.move(150, 420); await p.mouse.down(); await p.mouse.move(330, 470, { steps: 6 }); await p.mouse.up();
await new Promise(r => setTimeout(r, 900));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 600));
log.push('text tool: ' + JSON.stringify(await clickText('نص')));
await p.mouse.click(195, 560);
await new Promise(r => setTimeout(r, 1500));
log.push('AFTER TAP: txt-value present ' + await p.evaluate(() => !!document.getElementById('txt-value')) + ' | active ' + await p.evaluate(() => window.__pixexls.store.active?.type) + ' | layers ' + await p.evaluate(() => window.__pixexls.store.doc.layers.length));
log.push('TAB NOW ' + JSON.stringify(await p.evaluate(() => (document.querySelector('.mep-tab.active')||{}).textContent)));
console.log(log.join('\n'));
await b.close();
