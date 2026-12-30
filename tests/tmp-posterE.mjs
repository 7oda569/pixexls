import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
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
await clickText('1080×1080', '1 size square');
await clickText('تمام', '2 dismiss toast');
await p.click('#btn-menu'); clicks += 1; log.push(`#${clicks} 3 ☰`); await new Promise(r => setTimeout(r, 800));
const chooser = p.waitForFileChooser({ timeout: 8000 }).catch(() => null);
await clickText('فتح صورة', '4 menu image');
const fc = await chooser; if (fc) { await fc.accept(['/downloads/stadium.jpg']); log.push('   file ok'); } else log.push('   NO CHOOSER');
await new Promise(r => setTimeout(r, 2000));
// headline
await clickText('نص', '5 text tool');
await p.mouse.click(195, 240); clicks += 1; log.push(`#${clicks} 6 tap canvas`);
await new Promise(r => setTimeout(r, 1500));
const closeSel = await p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && /✕|×|✖|إغلاق|close/i.test(x.textContent + (x.getAttribute('aria-label')||'') + x.id)).map(x => ({ id: x.id, t: x.textContent.trim().slice(0,10), cls: x.className.slice(0,20) }));
  return b.slice(0, 6);
});
log.push('CLOSE BUTTONS ' + JSON.stringify(closeSel));
await p.evaluate(() => document.getElementById('txt-value')?.scrollIntoView({ block: 'center' }));
await p.evaluate(() => { const i = document.getElementById('txt-value'); i.focus(); i.value = ''; });
await p.type('#txt-value', 'الأهلي × الزمالك', { delay: 8 });
await p.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 1000));
await p.evaluate(() => { const x = document.querySelector('#sheet-close, .sheet-head .icon-btn, .mep-head .icon-btn'); if (x) x.click(); });
await new Promise(r => setTimeout(r, 800));
const sheetStill = await p.evaluate(() => { const el = document.getElementById('txt-value'); return el ? !!el.offsetParent : false; });
log.push('TEXT SHEET STILL OPEN ' + sheetStill);
// shape by dragging
await clickText('أشكال', '7 shapes tool');
await p.mouse.move(150, 420); await p.mouse.down();
await p.mouse.move(330, 470, { steps: 10 }); await p.mouse.up();
clicks += 1; log.push(`#${clicks} 8 drag a rectangle`);
await new Promise(r => setTimeout(r, 1200));
const shape = await p.evaluate(() => { const s = window.__pixexls.store; const l = s.doc.layers.find(x => x.type === 'shape'); return l ? { x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h), fill: l.fill } : null; });
log.push('SHAPE ' + JSON.stringify(shape));
await p.screenshot({ path: '/downloads/q1-shape.png' });
console.log(log.join('\n'));
await b.close();
