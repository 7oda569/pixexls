import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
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
await clickText('1080×1080', 'first run square');
await clickText('نص', 'text tool');
await p.mouse.click(195, 260);
await new Promise(r => setTimeout(r, 1400));
const where = await p.evaluate(() => {
  const inp = document.getElementById('txt-value');
  if (!inp) return { exists: false };
  const r = inp.getBoundingClientRect();
  const scroller = inp.closest('.sheet-body, .mep-body, [style*="overflow"]');
  return { exists: true, y: Math.round(r.y), visible: r.y > 0 && r.y < 844, scrollTop: scroller ? scroller.scrollTop : null, scrollerId: scroller ? (scroller.id || scroller.className) : null };
});
log.push('INPUT ' + JSON.stringify(where));
await p.evaluate(() => { const inp = document.getElementById('txt-value'); if (inp) { inp.scrollIntoView({ block: 'center' }); } });
await new Promise(r => setTimeout(r, 500));
await p.screenshot({ path: '/downloads/u8-text-input.png' });
// type the headline
await p.evaluate(() => { const inp = document.getElementById('txt-value'); inp.focus(); inp.value = ''; });
await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 12 });
await p.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 1200));
await p.screenshot({ path: '/downloads/u9-headline.png' });
const after = await p.evaluate(() => {
  const s = window.__pixexls.store;
  const t = s.doc.layers.filter(l => l.type === 'text').map(l => ({ text: l.text, size: l.fontSize, w: Math.round(l.w), h: Math.round(l.h) }));
  return { textLayers: t, count: s.doc.layers.length };
});
log.push('AFTER ' + JSON.stringify(after));
console.log(log.join('\n'));
await b.close();
