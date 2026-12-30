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
await clickText('1080×1080', '1) first-run: square size');
await clickText('تمام', '2) dismiss the save toast');
await clickText('متشوقهاش', '3) first-run: never show');
const cardGone = await p.evaluate(() => !document.getElementById('first-run'));
log.push('CARD GONE ' + cardGone);
await p.screenshot({ path: '/downloads/p1-canvas.png' });
// 2) background image
await p.click('#btn-menu'); clicks += 1; log.push(`CLICK#${clicks} 4) ☰ menu`); await new Promise(r => setTimeout(r, 800));
const chooser = p.waitForFileChooser({ timeout: 8000 }).catch(() => null);
await clickText('فتح صورة', '5) menu: open image');
const fc = await chooser;
if (fc) { await fc.accept(['/downloads/stadium.jpg']); log.push('FILE stadium.jpg'); } else log.push('NO FILE CHOOSER');
await new Promise(r => setTimeout(r, 2000));
await p.screenshot({ path: '/downloads/p2-image.png' });
// 3) headline text
await clickText('نص', '6) text tool');
await p.mouse.click(195, 240); clicks += 1; log.push(`CLICK#${clicks} 7) tap canvas for text`); await new Promise(r => setTimeout(r, 1500));
const hasInput = await p.evaluate(() => !!document.getElementById('txt-value'));
log.push('TEXT INPUT PRESENT ' + hasInput);
if (hasInput) {
  const vis = await p.evaluate(() => { const i = document.getElementById('txt-value'); const r = i.getBoundingClientRect(); return { y: Math.round(r.y), onScreen: r.y > 60 && r.y < 780 }; });
  log.push('TEXT INPUT POSITION ' + JSON.stringify(vis));
  await p.evaluate(() => document.getElementById('txt-value').scrollIntoView({ block: 'center' }));
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: '/downloads/p3-text-sheet.png' });
  await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
  await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 10 });
  await p.keyboard.press('Enter');
  await new Promise(r => setTimeout(r, 1200));
}
await p.screenshot({ path: '/downloads/p4-headline.png' });
const state = await p.evaluate(() => {
  const s = window.__pixexls.store;
  return { layers: s.doc.layers.map(l => ({ t: l.type, text: l.text, x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), fs: l.fontSize, color: l.color })) };
});
log.push('STATE ' + JSON.stringify(state));
console.log(log.join('\n'));
await b.close();
