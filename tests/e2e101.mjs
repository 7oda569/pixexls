import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 9f E2E: command history — real log behind the palette, and a file that merges.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile101-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// 1. running commands from the palette writes them into the log, newest first
await page.evaluate(() => { try { localStorage.removeItem('pixexls.commandlog.v1'); localStorage.removeItem('pixexls.recentCommands.v1'); } catch (e) {} });
const openPalette = async () => {
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await wait(350);
};
const runTwo = async (labels) => {
  for (const label of labels) {
    await openPalette();
    await page.type('#cp-input', label);
    await wait(260);
    await page.evaluate(() => {
      const first = document.querySelector('#cp-list .cp-item');
      if (first) first.click();
    });
    await wait(320);
  }
};
await runTwo(['لوحة الطبقات', 'لوحة الخصائص']);
const afterRun = await page.evaluate(async () => {
  const LOG = await import(new URL('js/engines/command-log.js', location.href).href);
  return LOG.readLog().map((e) => e.label);
});
check('الأوامر اللي اشتغلت اتسجلت', afterRun.length >= 2, JSON.stringify(afterRun.slice(0, 3)));
check('الأحدث الأول في السجل', afterRun[0] === 'لوحة الخصائص', String(afterRun[0]));

// 2. the palette opens on the same order (recents come from the log)
await openPalette();
const paletteFirst = await page.evaluate(() => (document.querySelector('#cp-list .cp-item .cp-label') || {}).textContent || '');
check('لوحة الأوامر بتفتح على الأحدث', paletteFirst === afterRun[0], `${paletteFirst} / ${afterRun[0]}`);
await page.keyboard.press('Escape');
await wait(200);

// 3. export carries the entries with timestamps
const exported = await page.evaluate(async () => {
  const LOG = await import(new URL('js/engines/command-log.js', location.href).href);
  const data = LOG.exportLog();
  return { kind: data.kind, count: data.entries.length, first: data.entries[0], file: LOG.logFileName() };
});
check('ملف السجل بيطلع بالنوع الصح', exported.kind === 'pixexls-commandlog', exported.kind);
check('وفيه الأوامر بتوقيتها', !!exported.first.at && exported.first.label === afterRun[0], JSON.stringify(exported.first));
check('واسم الملف واضح', /^pixexls-commandlog-\d{8}\.json$/.test(exported.file), exported.file);

// 4. import merges instead of replacing, and a duplicate label does not double
const merged = await page.evaluate(async () => {
  const LOG = await import(new URL('js/engines/command-log.js', location.href).href);
  const data = LOG.exportLog();
  const local = LOG.readLog();
  const older = { label: 'لوحة الألوان', group: 'لوحات', at: '2020-01-01T00:00:00.000Z' };
  const dup = { label: local[0].label, group: local[0].group, at: '2030-01-01T00:00:00.000Z' };
  const r = LOG.importLog(JSON.stringify({ kind: 'pixexls-commandlog', version: 1, entries: data.entries.concat([older, dup]) }));
  const after = LOG.readLog();
  return { ok: r.ok, added: r.added, total: r.total, labels: after.map((e) => e.label), newest: after[0] };
});
check('الاستيراد بيدمج مش بيمسح', merged.ok && merged.labels.includes(afterRun[1]), JSON.stringify(merged.labels.slice(0, 4)));
check('الأمر الجديد من الملف اتضاف', merged.labels.includes('لوحة الألوان'), String(merged.added));
check('نفس الأمر مرتين مايتكررش', merged.labels.filter((l) => l === merged.newest.label).length === 1, merged.newest.label);

// 5. a file that is not a command log is refused, not half-applied
const refused = await page.evaluate(async () => {
  const LOG = await import(new URL('js/engines/command-log.js', location.href).href);
  const before = LOG.readLog().length;
  const bad = LOG.importLog('{"kind":"something-else","entries":[]}');
  const broken = LOG.importLog('not json at all');
  return { badOk: bad.ok, badReason: bad.reason, brokenReason: broken.reason, unchanged: LOG.readLog().length === before };
});
check('ملف غلط بيترفض من غير ما يبوّظ السجل', refused.badOk === false && refused.brokenReason === 'notJson' && refused.unchanged, `${refused.badReason}/${refused.brokenReason}`);

// 6. the settings sheet really shows the three buttons and counts the log
await page.evaluate(() => window.__pixexls.ui.openSheet('settingsIO'));
await wait(400);
const sheet = await page.evaluate(() => ({
  hasExport: !!document.getElementById('st-log-export'),
  hasImport: !!document.getElementById('st-log-import'),
  hasClear: !!document.getElementById('st-log-clear'),
  note: (document.getElementById('st-log-note') || {}).textContent || ''
}));
check('اللوحة فيها نزّل/استورد/امسح للسجل', sheet.hasExport && sheet.hasImport && sheet.hasClear, sheet.note.trim());
await page.screenshot({ path: 'tests/shots/1060-command-log.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
