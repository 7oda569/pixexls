import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
const clickSel = async (sel, label) => {
  const box = await p.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (el.textContent || '').trim().slice(0, 20) }; }, sel);
  if (!box) { log.push(`MISS ${label}`); return false; }
  await p.mouse.click(box.x, box.y); log.push(`CLICK ${label} «${box.t}»`); await new Promise(r => setTimeout(r, 700)); return true;
};
const clickText = async (text, label) => {
  const box = await p.evaluate((text) => {
    const el = [...document.querySelectorAll('button, .chip, .mnav, .mep-tab, .tool, .mqt, .mep-act')].filter(x => x.offsetParent).find(x => (x.textContent || '').trim().includes(text));
    if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (el.textContent || '').trim().slice(0, 20) };
  }, text);
  if (!box) { log.push(`MISS ${label} (${text})`); return false; }
  await p.mouse.click(box.x, box.y); log.push(`CLICK ${label} «${box.t}»`); await new Promise(r => setTimeout(r, 800)); return true;
};
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
await clickText('1080×1080', 'first run: pick square');
// step 2: background image through the menu
await clickSel('#btn-menu', 'open menu');
const chooser = p.waitForFileChooser({ timeout: 8000 }).catch(() => null);
await clickText('فتح صورة', 'menu: open image');
const fc = await chooser;
if (fc) { await fc.accept(['/downloads/stadium.jpg']); log.push('FILE stadium.jpg'); }
else log.push('NO FILE CHOOSER');
await new Promise(r => setTimeout(r, 1800));
await p.screenshot({ path: '/downloads/u4-image.png' });
const st = await p.evaluate(() => ({ layers: window.__pixexls.store.doc.layers.map(l => ({ t: l.type, w: Math.round(l.w), h: Math.round(l.h) })), toast: (document.getElementById('toast')||{}).textContent }));
log.push('STATE ' + JSON.stringify(st));
console.log(log.join('\n'));
await b.close();
