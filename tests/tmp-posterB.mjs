import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
let clicks = 0;
const hit = async (box, label, wait = 700) => { await p.mouse.click(box.x, box.y); clicks += 1; log.push(`CLICK#${clicks} ${label} «${box.t}»`); await new Promise(r => setTimeout(r, wait)); };
const clickText = async (text, label, wait) => {
  const box = await p.evaluate((text) => {
    const el = [...document.querySelectorAll('button, .chip, .mnav, .mep-tab, .tool, .mqt, .mep-act, .menu-item')].filter(x => x.offsetParent).find(x => (x.textContent || '').trim().includes(text));
    if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (el.textContent || '').trim().slice(0, 20) };
  }, text);
  if (!box) { log.push(`MISS ${label} (${text})`); return false; }
  await hit(box, label, wait); return true;
};
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
await clickText('1080×1080', '1) square');
await clickText('تمام', '2) dismiss toast');
await p.click('#btn-menu'); clicks += 1; log.push(`CLICK#${clicks} 3) ☰`); await new Promise(r => setTimeout(r, 800));
const chooser = p.waitForFileChooser({ timeout: 8000 }).catch(() => null);
await clickText('فتح صورة', '4) open image');
const fc = await chooser; if (fc) { await fc.accept(['/downloads/stadium.jpg']); log.push('FILE ok'); }
await new Promise(r => setTimeout(r, 1800));
// headline
await clickText('نص', '5) text tool');
await p.mouse.click(195, 240); clicks += 1; log.push(`CLICK#${clicks} 6) tap canvas`);
await new Promise(r => setTimeout(r, 1400));
await p.evaluate(() => document.getElementById('txt-value')?.scrollIntoView({ block: 'center' }));
await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 8 });
await p.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 1000));
// close the text sheet
await p.evaluate(() => { const x = [...document.querySelectorAll('.sheet-head button, .mep-head button, #mep-close, [data-close]')].find(b => b.offsetParent); if (x) x.click(); });
await new Promise(r => setTimeout(r, 700));
await p.screenshot({ path: '/downloads/p5-after-text.png' });
// shape
await clickText('أشكال', '7) shapes tool');
await p.mouse.click(195, 400); clicks += 1; log.push(`CLICK#${clicks} 8) tap canvas for a shape`);
await new Promise(r => setTimeout(r, 1500));
await p.screenshot({ path: '/downloads/p6-shape-sheet.png' });
const st = await p.evaluate(() => ({ layers: window.__pixexls.store.doc.layers.map(l => ({ t: l.type, shape: l.shape, fill: l.fill, y: Math.round(l.y), h: Math.round(l.h) })), active: window.__pixexls.store.active?.type }));
log.push('STATE ' + JSON.stringify(st));
console.log(log.join('\n'));
await b.close();
