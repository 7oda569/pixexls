import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6n E2E: the command palette (Ctrl/Cmd + K) — every row runs a real action.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile57-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

const open = async () => {
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await wait(400);
};

await open();
const first = await page.evaluate(() => {
  const box = document.querySelector('.cp-box');
  return {
    open: !!box,
    items: [...document.querySelectorAll('.cp-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
    focused: document.activeElement?.id || ''
  };
});
check('Ctrl+K بيفتح لوحة الأوامر', first.open, first.items.length + ' أمر');
check('المؤشر جوه خانة البحث', first.focused === 'cp-input', first.focused);
check('اللوحة فيها أوامر كتير (مش فاضية)', first.items.length >= 10, first.items.slice(0, 4).join(' | '));

// typing filters
await page.type('#cp-input', 'طبقات');
await wait(400);
const filtered = await page.evaluate(() => [...document.querySelectorAll('.cp-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
check('الكتابة بتفلتر النتايج', filtered.length > 0 && filtered.length < 12 && filtered.every((t) => /طبقات|الطبقات/.test(t)), filtered.join(' | '));

// Enter runs the first match (opens the layers sheet)
await page.keyboard.press('Enter');
await wait(700);
const ran = await page.evaluate(() => ({
  paletteGone: !document.querySelector('.cp-box'),
  sheetOpen: !!document.querySelector('.sheet.open, .sheet[style*="block"], #sheet') && (document.querySelector('.sheet, #sheet')?.getBoundingClientRect().height || 0) > 100
}));
check('Enter بينفّذ الأمر ويقفل اللوحة', ran.paletteGone, String(ran.paletteGone));
check('الأمر فتح لوحة حقيقية', ran.sheetOpen, String(ran.sheetOpen));
await page.keyboard.press('Escape');
await wait(400);

// filtering by group + arrow keys + Escape
await open();
await page.type('#cp-input', 'فرشاة');
await wait(400);
const brushRow = await page.evaluate(() => [...document.querySelectorAll('.cp-item')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
check('البحث بالعربي بيلاقي الأداة', brushRow.some((t) => /فرشاة/.test(t)), brushRow.join(' | '));
await page.keyboard.press('Enter');
await wait(500);
const tool = await page.evaluate(() => window.__pixexls.store.tool);
check('اختيار «أداة الفرشاة» بيغيّر الأداة فعلًا', tool === 'brush', tool);

await open();
await page.keyboard.press('Escape');
await wait(300);
const closed = await page.evaluate(() => !document.querySelector('.cp-box'));
check('Esc بيقفل اللوحة', closed, String(closed));

// no dead rows: every command has a handler, and clicking one works
const dead = await page.evaluate(() => {
  const { shell } = window.__pixexls;
  const cmds = shell.paletteCommands();
  return { total: cmds.length, dead: cmds.filter((c) => typeof c.run !== 'function' || !c.label).length };
});
check('مفيش أمر من غير تنفيذ', dead.dead === 0 && dead.total >= 30, `${dead.total} أمر · ${dead.dead} ميت`);

await open();
await page.type('#cp-input', 'الخط');
await wait(400);
const clicked = await page.evaluate(() => {
  const row = [...document.querySelectorAll('.cp-item')].find((b) => /الخط الزمني|Timeline/.test(b.textContent));
  if (!row) return { found: false };
  row.click();
  return { found: true };
});
await wait(700);
const tabState = await page.evaluate(() => {
  const tab = document.querySelector('[data-btab="timeline"]');
  return { exists: !!tab, active: tab?.classList.contains('active') || tab?.getAttribute('aria-selected') === 'true' };
});
check('الضغط بالماوس بينفّذ الأمر', clicked.found && tabState.active, JSON.stringify(tabState));

await open();
await page.type('#cp-input', 'zzzznothing');
await wait(400);
const empty = await page.evaluate(() => document.querySelector('.cp-empty')?.textContent?.trim() || '');
check('بحث من غير نتيجة بيقول كده صريح', /مفيش|No command/.test(empty), empty);

await page.keyboard.press('Escape');
await wait(300);
await open();
await page.type('#cp-input', 'أوامر');
await wait(300);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/620-palette.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
