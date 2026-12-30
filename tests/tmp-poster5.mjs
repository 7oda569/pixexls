import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
const clickText = async (text, label) => {
  const box = await p.evaluate((text) => {
    const el = [...document.querySelectorAll('button, .chip, .mnav, .mep-tab, .tool, .mqt, .mep-act')].filter(x => x.offsetParent).find(x => (x.textContent || '').trim().includes(text));
    if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (x => x)((el.textContent || '').trim().slice(0, 20)) };
  }, text);
  if (!box) { log.push(`MISS ${label} (${text})`); return false; }
  await p.mouse.click(box.x, box.y); log.push(`CLICK ${label} «${box.t}»`); await new Promise(r => setTimeout(r, 800)); return true;
};
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
await clickText('1080×1080', 'first run square');
await clickText('تمام', 'toast: تمام');
await clickText('متشوقهاش', 'first run: never show again');
await p.screenshot({ path: '/downloads/u6-clean.png' });
await clickText('نص', 'toolbar: text tool');
await p.mouse.click(195, 260);
await new Promise(r => setTimeout(r, 1400));
await p.screenshot({ path: '/downloads/u7-text2.png' });
const info = await p.evaluate(() => ({
  active: window.__pixexls.store.active ? window.__pixexls.store.active.type : null,
  layers: window.__pixexls.store.doc.layers.length,
  sheets: [...document.querySelectorAll('.sheet, .mep')].filter(x => x.offsetParent).map(x => x.id || x.className.slice(0,20)),
  inputs: [...document.querySelectorAll('input[type=text], textarea')].filter(x => x.offsetParent).map(x => ({ id: x.id, ph: x.placeholder, v: x.value }))
}));
log.push('STATE ' + JSON.stringify(info));
console.log(log.join('\n'));
await b.close();
