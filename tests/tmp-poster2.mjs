import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const log = [];
const click = async (sel, label) => {
  const box = await p.evaluate((sel) => {
    const el = typeof sel === 'string' ? document.querySelector(sel) : null;
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (el.textContent || '').trim().slice(0, 24) };
  }, sel);
  if (!box) { log.push(`MISS ${label}`); return false; }
  await p.mouse.click(box.x, box.y);
  log.push(`CLICK ${label} («${box.t}»)`);
  await new Promise(r => setTimeout(r, 600));
  return true;
};
const clickText = async (text, label) => {
  const box = await p.evaluate((text) => {
    const el = [...document.querySelectorAll('button, .chip, .mnav, .mep-tab, .tool, .mqt')].filter(x => x.offsetParent)
      .find(x => (x.textContent || '').trim().includes(text));
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: (el.textContent || '').trim().slice(0, 24) };
  }, text);
  if (!box) { log.push(`MISS ${label} (${text})`); return false; }
  await p.mouse.click(box.x, box.y);
  log.push(`CLICK ${label} («${box.t}»)`);
  await new Promise(r => setTimeout(r, 700));
  return true;
};
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
await clickText('متشوقهاش', 'dismiss first run');
await clickText('1080×1080', 'pick 1080 square');
await p.screenshot({ path: '/downloads/u2-after-size.png' });
// what is on screen now
const state = await p.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height, layers: window.__pixexls.store.doc.layers.length, tab: document.querySelector('.mep-tab.active')?.textContent?.trim() }));
log.push('STATE ' + JSON.stringify(state));
await click('#btn-menu', 'open ☰ menu');
await p.screenshot({ path: '/downloads/u3-menu.png' });
const menu = await p.evaluate(() => [...document.querySelectorAll('#btn-menu, .menu-panel button, .m-menu button, [data-menu]')].filter(x => x.offsetParent).map(x => ({ t: (x.textContent || '').trim().slice(0, 20), id: x.id, cls: (x.className||'').slice(0,24) })).slice(0, 40));
log.push('MENU ' + JSON.stringify(menu));
console.log(log.join('\n'));
await b.close();
