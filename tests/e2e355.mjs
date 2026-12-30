// Chrome treats a download started after an await as automatic, and the second one in a page can be
// blocked without a word — the user sees "exported" and finds nothing. So every export must also
// leave a link the person can press, and that link must actually put a file on disk.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const DL = '/downloads/e2e355';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const cdp = await page.createCDPSession();
// Browser-level, the way a real browser handles downloads: the page-level command blocks every
// download after the first, which is a harness artefact and was briefly mistaken for a product bug.
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: DL, eventsEnabled: true });
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));

const exportPng = async () => {
  const menu = await page.evaluate(() => { const b = document.getElementById('btn-menu'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(menu.x, menu.y);
  await new Promise(r => setTimeout(r, 800));
  const btn = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.offsetParent).find((x) => (x.textContent || '').trim().includes('تصدير PNG')); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(btn.x, btn.y);
  await new Promise(r => setTimeout(r, 2500));
};
const files = () => fs.readdirSync(DL).length;

await exportPng();
check('the first export lands a file', files() >= 1, String(files()));

const bar = await page.evaluate(() => {
  const el = document.getElementById('save-again');
  if (!el) return { shown: false };
  const link = document.getElementById('save-again-link');
  const r = link.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { shown: true, href: link.getAttribute('href').slice(0, 12), download: link.getAttribute('download'), onTop: hit === link || link.contains(hit), x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check('a save link is offered after the export', bar.shown === true, JSON.stringify(bar));
check('the link carries the file name', /\.png$/.test(bar.download || ''), JSON.stringify(bar.download));
check('the link is reachable by hit test', bar.onTop === true, JSON.stringify(bar));

// the second export in the same page: the automatic download is blocked, the link must still work
const before = files();
await exportPng();
const afterAuto = files();
check('the second export also lands a file in a real browser download path', afterAuto > before, `${before} → ${afterAuto} files`);
const secondBar = await page.evaluate(() => {
  const link = document.getElementById('save-again-link');
  if (!link) return null;
  const r = link.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check('the link is offered again after the second export', !!secondBar, JSON.stringify(secondBar));
// The link is the safety net for a browser whose setting blocks the second automatic download.
const secondLink = await page.evaluate(() => {
  const link = document.getElementById('save-again-link');
  const open = document.getElementById('save-again-open');
  return { save: !!link, open: !!open, openTarget: open ? open.getAttribute('target') : null };
});
check('the bar also offers to open the file in a tab', secondLink.open === true && secondLink.openTarget === '_blank', JSON.stringify(secondLink));
if (secondBar) {
  const n0 = files();
  await page.mouse.click(secondBar.x, secondBar.y);
  await new Promise(r => setTimeout(r, 2000));
  check('pressing the link also saves a copy', files() > n0, `${n0} → ${files()}`);
}


// The bar must not park on the phone panel: it once covered the tab row.
const cover = await page.evaluate(() => {
  const bar = document.getElementById('save-again');
  if (!bar) return { shown: false };
  const br = bar.getBoundingClientRect();
  const panel = document.getElementById('mobile-editor-panel');
  const pr = panel.getBoundingClientRect();
  const covered = [];
  for (const el of document.querySelectorAll('#mobile-editor-panel button, #mobile-editor-panel input')) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx >= br.left && cx <= br.right && cy >= br.top && cy <= br.bottom) covered.push((el.id || el.textContent || '').trim().slice(0, 14));
  }
  return { shown: true, barBottom: Math.round(br.bottom), panelTop: Math.round(pr.top), covered: covered.slice(0, 5) };
});
check('the save bar sits above the phone panel, covering no control', cover.shown && cover.barBottom <= cover.panelTop + 2 && cover.covered.length === 0, JSON.stringify(cover));

check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
