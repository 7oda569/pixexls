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
const fc = await chooser; if (fc) { await fc.accept(['/downloads/stadium.jpg']); log.push('   file ok'); } else log.push('   NO CHOOSER');
await new Promise(r => setTimeout(r, 2000));
// headline
await clickText('نص', '5 text tool');
await p.mouse.click(195, 240); clicks += 1; log.push(`#${clicks} 6 tap canvas`);
await new Promise(r => setTimeout(r, 1500));
await p.evaluate(() => document.getElementById('txt-value')?.scrollIntoView({ block: 'center' }));
await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 8 });
await p.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 900));
// font size 120 in the same sheet (number field)
const sizeField = await p.evaluate(() => { const i = [...document.querySelectorAll('input[type=number]')].filter(x => x.offsetParent && Number(x.value) === 72)[0]; return i ? true : false; });
log.push('SIZE FIELD 72 FOUND ' + sizeField);
if (sizeField) { await p.evaluate(() => { const i = [...document.querySelectorAll('input[type=number]')].filter(x => x.offsetParent && Number(x.value) === 72)[0]; i.focus(); i.value = '120'; i.dispatchEvent(new Event('change', { bubbles: true })); }); clicks += 1; log.push(`#${clicks} 7 set font size 120`); await new Promise(r => setTimeout(r, 800)); }
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 700));
// shape by drag
await clickText('أشكال', '8 shapes');
await p.mouse.move(150, 420); await p.mouse.down(); await p.mouse.move(330, 470, { steps: 10 }); await p.mouse.up(); clicks += 1; log.push(`#${clicks} 9 drag rectangle`);
await new Promise(r => setTimeout(r, 900));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 500));
// second text
await clickText('نص', '10 text tool again');
await p.mouse.click(195, 560); clicks += 1; log.push(`#${clicks} 11 tap lower area`);
await new Promise(r => setTimeout(r, 1500));
await p.evaluate(() => document.getElementById('txt-value')?.scrollIntoView({ block: 'center' }));
await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await p.type('#txt-value', 'الدوري المصري · استاد القاهرة · ٣٠ ديسمبر', { delay: 6 });
await p.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 900));
const sizes = await p.evaluate(() => [...document.querySelectorAll('input[type=number]')].filter(x => x.offsetParent).map(x => x.value));
log.push('NUMBER FIELDS ' + JSON.stringify(sizes));
await p.evaluate(() => { const i = [...document.querySelectorAll('input[type=number]')].filter(x => x.offsetParent && Number(x.value) === 72)[0]; if (i) { i.focus(); i.value = '38'; i.dispatchEvent(new Event('change', { bubbles: true })); } });
clicks += 1; log.push(`#${clicks} 12 set small size 38`);
await new Promise(r => setTimeout(r, 700));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 600));
// filter
await clickText('فلاتر', '13 filters tab', 900);
const flt = await p.evaluate(() => {
  const el = document.getElementById('fl-chroma');
  if (!el) return { found: false };
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { found: true, x: r.left, y: r.top + r.height / 2, w: r.width };
});
log.push('CHROMA SLIDER ' + JSON.stringify(flt));
if (flt.found) { await p.mouse.move(flt.x + 4, flt.y); await p.mouse.down(); await p.mouse.move(flt.x + flt.w * 0.5, flt.y, { steps: 8 }); await p.mouse.up(); clicks += 1; log.push(`#${clicks} 14 drag chroma`); await new Promise(r => setTimeout(r, 900)); }
await p.screenshot({ path: '/downloads/q2-designed.png' });
// top layer: duplicate the headline
await clickText('طبقات', '15 layers tab', 900);
const dup = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent).find(x => /تكرار/.test(x.textContent)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
if (dup) { await click(dup, '16 duplicate layer'); } else log.push('MISS duplicate');
await p.screenshot({ path: '/downloads/q3-top-layer.png' });
// export PNG through the menu
await p.click('#btn-menu'); clicks += 1; log.push(`#${clicks} 17 ☰`); await new Promise(r => setTimeout(r, 800));
await clickText('تصدير PNG', '18 export PNG', 1500);
await new Promise(r => setTimeout(r, 3500));
const files = fs.readdirSync(DL).map(f => ({ f, size: fs.statSync(DL + '/' + f).size }));
log.push('DOWNLOADS ' + JSON.stringify(files));
console.log(log.join('\n'));
await b.close();
