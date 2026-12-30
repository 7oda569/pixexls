import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const DL = '/downloads/poster-out3';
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
await p.mouse.click(195, 240); clicks += 1; log.push(`#${clicks} 6 tap for headline`);
await new Promise(r => setTimeout(r, 1400));
await p.evaluate(() => document.getElementById('txt-value')?.scrollIntoView({ block: 'center' }));
await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 6 });
await p.keyboard.press('Enter'); await new Promise(r => setTimeout(r, 800));
await p.evaluate(() => document.querySelector('#sheet-close')?.click());
await new Promise(r => setTimeout(r, 700));
// timeline: two frames, moving the headline between them
await clickText('خط زمني', '7 timeline tab', 1000);
await clickText('حفظ الحالة', '8 save frame 1', 1200);
await clickText('+ إطار', '9 add frame', 1200);
await p.mouse.move(195, 250); await p.mouse.down(); await p.mouse.move(140, 250, { steps: 6 }); await p.mouse.up(); clicks += 1; log.push(`#${clicks} 10 drag the text to move it`);
await new Promise(r => setTimeout(r, 900));
await clickText('حفظ الحالة', '11 save frame 2', 1200);
const frames = await p.evaluate(() => window.__pixexls.store.frames().length);
log.push('FRAMES ' + frames);
await p.screenshot({ path: '/downloads/q7-timeline2.png' });
await clickText('تصدير MP4', '12 export MP4', 3000);
for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 3000)); const f = fs.readdirSync(DL); if (f.length) break; }
const files = fs.readdirSync(DL).map(f => ({ f, size: fs.statSync(DL + '/' + f).size }));
log.push('DOWNLOADS ' + JSON.stringify(files));
console.log(log.join('\n'));
await b.close();
