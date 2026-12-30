import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const DL = '/downloads/poster-out';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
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
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
await clickText('1080×1080', '1 size');
await clickText('تمام', '2 toast');
await p.click('#btn-menu'); clicks += 1; log.push(`#${clicks} 3 ☰`); await new Promise(r => setTimeout(r, 800));
const chooser = p.waitForFileChooser({ timeout: 8000 }).catch(() => null);
await clickText('فتح صورة', '4 image');
const fc = await chooser; if (fc) await fc.accept(['/downloads/stadium.jpg']);
await new Promise(r => setTimeout(r, 1800));
await clickText('نص', '5 text tool');
await p.mouse.click(195, 240); clicks += 1; log.push(`#${clicks} 6 tap canvas (headline)`);
await new Promise(r => setTimeout(r, 1400));
await p.evaluate(() => document.getElementById('txt-value')?.scrollIntoView({ block: 'center' }));
await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 6 });
await p.keyboard.press('Enter'); await new Promise(r => setTimeout(r, 800));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 600));
// shape
await clickText('أشكال', '7 shapes');
await p.mouse.move(150, 420); await p.mouse.down(); await p.mouse.move(330, 470, { steps: 8 }); await p.mouse.up(); clicks += 1; log.push(`#${clicks} 8 drag rect`);
await new Promise(r => setTimeout(r, 900));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 600));
// TEXT AGAIN after a shape: the case that failed
await clickText('نص', '9 text tool (second time)');
await p.mouse.click(195, 620); clicks += 1; log.push(`#${clicks} 10 tap empty canvas for the second text`);
await new Promise(r => setTimeout(r, 1600));
const secondText = await p.evaluate(() => ({ input: !!document.getElementById('txt-value'), active: window.__pixexls.store.active?.type, layers: window.__pixexls.store.doc.layers.length }));
log.push('SECOND TEXT ' + JSON.stringify(secondText));
if (secondText.input) {
  await p.evaluate(() => document.getElementById('txt-value')?.scrollIntoView({ block: 'center' }));
  await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
  await p.type('#txt-value', 'الدوري المصري · ٣٠ ديسمبر', { delay: 6 });
  await p.keyboard.press('Enter'); await new Promise(r => setTimeout(r, 800));
  await p.evaluate(() => { const i = [...document.querySelectorAll('input[type=number]')].filter(x => x.offsetParent && Number(x.value) === 72)[0]; if (i) { i.focus(); i.value = '38'; i.dispatchEvent(new Event('change', { bubbles: true })); } });
  clicks += 1; log.push(`#${clicks} 11 set small size 38`);
  await new Promise(r => setTimeout(r, 700));
  await p.evaluate(() => document.querySelector('#sheet-close')?.click());
  await new Promise(r => setTimeout(r, 600));
}
await p.screenshot({ path: '/downloads/q4-two-texts.png' });
// mobile filters tab: a chip
await clickText('فلاتر', '12 filters tab', 900);
const chips = await p.evaluate(() => [...document.querySelectorAll('#mep-body [data-flt]')].map(x => x.textContent.trim()));
log.push('FILTER CHIPS ' + JSON.stringify(chips));
if (chips.length) { await clickText(chips[0], '13 first filter chip', 900); }
const fx = await p.evaluate(() => (window.__pixexls.store.active?.filters) || null);
log.push('FILTERS AFTER CHIP ' + JSON.stringify(fx));
await clickText('كل الفلاتر', '14 open all filters', 1200);
const sliders = await p.evaluate(() => [...document.querySelectorAll('input[type=range]')].filter(x => x.offsetParent).map(x => x.id));
log.push('ALL-FILTERS SLIDERS ' + JSON.stringify(sliders));
await p.screenshot({ path: '/downloads/q5-all-filters.png' });
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 600));
// timeline + MP4
await clickText('خط زمني', '15 timeline tab', 1000);
await clickText('حفظ الحالة', '16 save frame', 1000);
await clickText('إطار جديد', '17 new frame', 1000);
await clickText('حفظ الحالة', '18 save second frame', 1000);
const frames = await p.evaluate(() => window.__pixexls.store.frames().length);
log.push('FRAMES ' + frames);
await p.screenshot({ path: '/downloads/q6-timeline.png' });
await clickText('تصدير MP4', '19 export MP4', 2000);
for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 3000)); const f = fs.readdirSync(DL); if (f.length) break; }
const files = fs.readdirSync(DL).map(f => ({ f, size: fs.statSync(DL + '/' + f).size }));
log.push('DOWNLOADS ' + JSON.stringify(files));
console.log(log.join('\n'));
await b.close();
