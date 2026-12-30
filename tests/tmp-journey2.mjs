import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const DL = '/downloads/journey2';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const cdp = await p.createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
const log = []; let clicks = 0;
const click = async (box, label, wait = 700) => { await p.mouse.click(box.x, box.y); clicks += 1; log.push(`#${clicks} ${label}`); await new Promise(r => setTimeout(r, wait)); };
const clickText = async (text, label, wait) => {
  const box = await p.evaluate((text) => {
    const el = [...document.querySelectorAll('button, .chip, .mnav, .mep-tab, .tool, .mqt, .mep-act, .menu-item')].filter(x => x.offsetParent).find(x => (x.textContent || '').trim().includes(text));
    if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, text);
  if (!box) { log.push(`MISS ${label} (${text})`); return false; }
  await click(box, label, wait); return true;
};
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(BASE + '/', { waitUntil: 'load' });
await p.evaluate(async () => { try { localStorage.clear(); } catch {} });
await p.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2600));
// 1) size
await clickText('1080×1080', '1 pick 1080');
const cardGone = await p.evaluate(() => !document.getElementById('first-run'));
log.push('card gone without an extra click: ' + cardGone);
// 2) background image
await p.click('#btn-menu'); clicks += 1; log.push(`#${clicks} ☰`); await new Promise(r => setTimeout(r, 800));
const chooser = p.waitForFileChooser({ timeout: 8000 }).catch(() => null);
await clickText('فتح صورة', '2 open image');
const fc = await chooser; if (fc) await fc.accept(['/downloads/stadium.jpg']);
await new Promise(r => setTimeout(r, 2000));
// 3) headline
await clickText('نص', '3 text tool');
await p.mouse.click(195, 240); clicks += 1; log.push(`#${clicks} 4 tap canvas`);
await new Promise(r => setTimeout(r, 1400));
const boxVisible = await p.evaluate(() => { const i = document.getElementById('txt-value'); if (!i) return null; const r = i.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), onScreen: r.bottom <= window.innerHeight && r.top >= 0 }; });
log.push('text box: ' + JSON.stringify(boxVisible));
await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 6 });
await p.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 800));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 700));
// 4) shape
await clickText('أشكال', '5 shapes tool');
await p.mouse.move(150, 420); await p.mouse.down(); await p.mouse.move(330, 470, { steps: 8 }); await p.mouse.up(); clicks += 1; log.push(`#${clicks} 6 drag rectangle`);
await new Promise(r => setTimeout(r, 900));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 600));
// 4b) resize by number instead of handles
await clickText('تعديل', '7 adjust tab', 900);
const wField = await p.evaluate(() => { const el = document.querySelector('[data-box="h"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, v: el.value }; });
if (wField) { await click(wField, '8 press the height field'); await p.evaluate(() => { const el = document.querySelector('[data-box="h"]'); el.value = ''; }); await p.type('[data-box="h"]', '120', { delay: 20 }); await p.keyboard.press('Enter'); clicks += 1; log.push(`#${clicks} 9 type height 120`); await new Promise(r => setTimeout(r, 800)); }
const hNow = await p.evaluate(() => Math.round(window.__pixexls.store.active.h));
log.push('shape height now: ' + hNow);
// 5) second text
await clickText('نص', '10 text tool again');
await p.mouse.click(195, 600); clicks += 1; log.push(`#${clicks} 11 tap for the second text`);
await new Promise(r => setTimeout(r, 1500));
const secondBox = await p.evaluate(() => !!document.getElementById('txt-value'));
log.push('second text box present: ' + secondBox);
if (secondBox) {
  await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
  await p.type('#txt-value', 'الدوري المصري · ٣٠ ديسمبر', { delay: 6 });
  await p.keyboard.press('Enter');
  await new Promise(r => setTimeout(r, 800));
  await p.evaluate(() => { const i = [...document.querySelectorAll('input[type=number]')].filter(x => x.offsetParent && Number(x.value) === 72)[0]; if (i) { i.focus(); i.value = '40'; i.dispatchEvent(new Event('change', { bubbles: true })); } });
  clicks += 1; log.push(`#${clicks} 12 set the small size 40`);
  await new Promise(r => setTimeout(r, 700));
  await p.evaluate(() => document.querySelector('#sheet-close')?.click());
  await new Promise(r => setTimeout(r, 600));
}
// 6) filter chip from the row, no scroll
await clickText('فلاتر', '13 filters tab', 900);
const chip = await p.evaluate(() => { const c = [...document.querySelectorAll('#mep-body [data-flt]')].find(x => x.dataset.flt === 'chroma'); if (!c) return null; const r = c.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return { x: r.left + r.width/2, y: r.top + r.height/2, onTop: hit === c || c.contains(hit), scrollTop: document.getElementById('mep-body').scrollTop }; });
log.push('chroma chip: ' + JSON.stringify(chip));
if (chip && chip.onTop) { await click(chip, '14 press chroma', 900); }
const chromaVal = await p.evaluate(() => (window.__pixexls.store.active?.filters || {}).chroma || 0);
log.push('chroma value: ' + chromaVal);
// 8) export PNG
await p.click('#btn-menu'); clicks += 1; log.push(`#${clicks} ☰`); await new Promise(r => setTimeout(r, 800));
await clickText('تصدير PNG', '15 export PNG', 1500);
for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 1000)); if (fs.readdirSync(DL).length) break; }
const files = fs.readdirSync(DL).map(f => ({ f, size: fs.statSync(DL + '/' + f).size }));
log.push('DOWNLOAD ' + JSON.stringify(files));
log.push('TOTAL CLICKS ' + clicks);
console.log(log.join('\n'));
await b.close();
