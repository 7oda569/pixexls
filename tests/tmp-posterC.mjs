import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const clickText = async (text, label) => {
  const box = await p.evaluate((text) => {
    const el = [...document.querySelectorAll('button, .chip, .mnav, .mep-tab, .tool, .mqt, .mep-act, .menu-item')].filter(x => x.offsetParent).find(x => (x.textContent || '').trim().includes(text));
    if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (el.textContent || '').trim().slice(0, 20) };
  }, text);
  if (!box) { log.push(`MISS ${label} (${text})`); return false; }
  await p.mouse.click(box.x, box.y); log.push(`CLICK ${label} «${box.t}»`); await new Promise(r => setTimeout(r, 700)); return true;
};
await clickText('1080×1080', 'square');
await clickText('تمام', 'toast');
await clickText('أشكال', 'shapes tool');
await p.mouse.click(195, 400);
await new Promise(r => setTimeout(r, 1400));
const panel = await p.evaluate(() => {
  const inputs = [...document.querySelectorAll('#mep-body input, #mep-body select')].filter(x => x.offsetParent).map(x => ({ id: x.id, type: x.type, v: x.value, ph: x.placeholder }));
  const labels = [...document.querySelectorAll('#mep-body .lbl, #mep-body label, #mep-body h3')].filter(x => x.offsetParent).map(x => x.textContent.trim()).slice(0, 25);
  return { inputs, labels };
});
log.push('PANEL ' + JSON.stringify(panel));
console.log(log.join('\n'));
await b.close();
