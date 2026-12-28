import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5a E2E: the desktop shell from the mockup + honest "coming soon" states.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const SHOTS = '/workspace/pixexls/tests/shots';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p, detail: d }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile26-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

// ---------- desktop ----------
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const shell = await page.evaluate(() => ({
  menus: [...document.querySelectorAll('[data-menu]')].map((b) => b.dataset.menu),
  menusDisabled: [...document.querySelectorAll('[data-menu][disabled]')].map((b) => b.dataset.menu),
  rail: document.querySelectorAll('#toolbar [data-tool]').length,
  railVertical: document.querySelector('#toolbar').getBoundingClientRect().height > document.querySelector('#toolbar').getBoundingClientRect().width,
  dockLayers: document.querySelectorAll('#side-body .layer-item').length,
  quick: [...document.querySelectorAll('.qt')].map((b) => ({ label: b.textContent.trim().slice(0, 20), disabled: b.disabled })),
  aiDisabled: document.querySelector('#ai-input').disabled,
  statusBar: !!document.querySelector('.statusbar'),
  exportBtn: !!document.querySelector('#btn-export'),
  tabs: [...document.querySelectorAll('#side-tabs .ptab')].map((b) => b.textContent),
  scrollW: document.documentElement.scrollWidth,
  clientW: document.documentElement.clientWidth
}));
check('menu bar has every menu from the mockup', ['file', 'edit', 'image', 'layer', 'select', 'filter', 'view', 'plugins', 'ai', 'help'].every((m) => shell.menus.includes(m)), shell.menus.join(','));
check('menus from the mockup all open something real', shell.menusDisabled.length === 0, shell.menusDisabled.join(','));
check('left rail is vertical on desktop and holds the tools', shell.rail >= 10 && shell.railVertical, `${shell.rail} tools`);
check('layers are docked in the right panel', shell.dockLayers >= 1, `${shell.dockLayers} rows`);
// every quick tool is real now (3D Model and Edit Video included), so none is disabled or says «قريبًا»
check('quick tools grid has 8 entries and all of them are real', shell.quick.length === 8 && shell.quick.filter((q) => q.disabled).length === 0, JSON.stringify(shell.quick));
check('the AI card offers a working entry point', shell.aiDisabled !== true, String(shell.aiDisabled));
check('status bar, export button and panel tabs exist', shell.statusBar && shell.exportBtn && shell.tabs.length === 3, shell.tabs.join(','));
check('desktop has no horizontal scroll', shell.scrollW === shell.clientW, `${shell.scrollW}/${shell.clientW}`);
await page.screenshot({ path: `${SHOTS}/310-desktop-shell.png` });

// a menu opens and its items run real actions
await page.click('[data-menu="file"]');
await wait(400);
const menuItems = await page.evaluate(() => [...document.querySelectorAll('.menu-pop .mi')].map((b) => b.textContent.trim()));
check('the File menu lists real commands', menuItems.length >= 8 && menuItems.some((l) => l.includes('PNG')), menuItems.slice(0, 4).join(' | '));
await page.keyboard.press('Escape');
await page.evaluate(() => window.__pixexls.shell.closeMenu());

// the export button opens a working export sheet
await page.click('#btn-export');
await wait(600);
const exportSheet = await page.evaluate(() => ({
  title: (document.querySelector('#sheet-title') || {}).textContent || '',
  hasPng: !!document.querySelector('#ex-png'),
  hasPsd: !!document.querySelector('#ex-psd')
}));
check('Export opens a real export panel', exportSheet.hasPng && exportSheet.hasPsd && exportSheet.title.length > 0, JSON.stringify(exportSheet));
await page.evaluate(() => window.__pixexls.ui.closeSheet());
await wait(300);

// a quick tool that is built really runs
await page.evaluate(() => {
  const store = window.__pixexls.store;
  const l = store.addLayer('raster');
  store.updateLayer(l.id, { name: 'للتحسين' }, { label: 'setup', coalesce: false });
});
await wait(400);
const clarityBefore = await page.evaluate(() => window.__pixexls.store.active.filters?.clarity || 0);
await page.evaluate(() => document.querySelectorAll('.qt')[1].click());
await wait(600);
const clarityAfter = await page.evaluate(() => window.__pixexls.store.active.filters?.clarity || 0);
check('the "enhance image" quick tool really changes the layer', clarityAfter > clarityBefore, `${clarityBefore} → ${clarityAfter}`);

// the bottom panel switches between real tabs
await page.evaluate(() => document.querySelector('[data-btab="swatches"]').click());
await wait(400);
const swatches = await page.evaluate(() => document.querySelectorAll('#bottom-body .swatch').length);
check('the swatches tab shows usable colour swatches', swatches >= 12, `${swatches} swatches`);
await page.evaluate(() => document.querySelector('[data-btab="timeline"]').click());
await wait(400);
const timelineUi = await page.evaluate(() => ({
  frames: document.querySelectorAll('.tl-frame').length,
  note: document.querySelector('#bottom-body').textContent || ''
}));
check('the timeline tab shows real frames and says video export is not built',
  timelineUi.frames >= 1 && /فيديو/.test(timelineUi.note), `${timelineUi.frames} frames`);

// ---------- mobile ----------
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await wait(900);
const mobile = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  clientW: document.documentElement.clientWidth,
  bodyW: document.body.scrollWidth,
  railBottom: getComputedStyle(document.querySelector('#toolbar')).flexDirection,
  sideHidden: getComputedStyle(document.querySelector('#sidepanel')).display === 'none',
  aiHidden: getComputedStyle(document.querySelector('#aipanel')).display === 'none',
  undoVisible: document.querySelector('#btn-undo').getBoundingClientRect().width > 0,
  stageH: Math.round(document.querySelector('#stage').getBoundingClientRect().height)
}));
check('mobile has no horizontal scroll', mobile.scrollW === mobile.clientW && mobile.bodyW === mobile.clientW, `${mobile.scrollW}/${mobile.clientW}/${mobile.bodyW}`);
check('mobile keeps the canvas as the main area', mobile.stageH > 320, `${mobile.stageH}px tall`);
check('mobile uses the vertical tool rail and hides the docks', mobile.railBottom === 'column' && mobile.sideHidden && mobile.aiHidden, JSON.stringify(mobile));
check('undo stays reachable on mobile', mobile.undoVisible);
await page.screenshot({ path: `${SHOTS}/311-mobile-shell.png` });

// the phone menu still opens the full command sheet
await page.click('#btn-menu');
await wait(700);
const menuSheet = await page.evaluate(() => !!document.querySelector('#sheet') && !document.querySelector('#sheet').hidden);
check('the phone menu opens the command sheet', menuSheet);
await page.evaluate(() => window.__pixexls.ui.closeSheet());

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed\n`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
