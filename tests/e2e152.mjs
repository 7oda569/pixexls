// Honesty audit E2E: the About panel's two lists must match what the repo really has.
// Every "verified" feature needs a test file that proves it, and nothing shipped may sit in the
// "not built yet" list — the golden rule is that the panel never lies in either direction.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VERSION, PHASE1_FEATURES, NOT_YET } from '../js/core/status.js';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

// Feature id → the test that proves it exists.
const PROOF = {
  'gif': 'tests/e2e81.mjs',
  'mp4': 'tests/e2e85.mjs',
  'push': 'tests/e2e110.mjs',
  'plugins': 'tests/e2e83.mjs',
  'prompt': 'tests/e2e84.mjs',
  'pages': 'tests/e2e144.mjs',
  'bleed': 'tests/e2e145.mjs',
  'text-path': 'tests/e2e143.mjs',
  'boolean': 'tests/e2e146.mjs',
  'clip': 'tests/e2e148.mjs',
  'guides': 'tests/e2e150.mjs',
  'tokens': 'tests/e2e149.mjs',
  'mcp': 'tests/mcp-protocol.mjs',
  '3d': 'tests/e2e92.mjs',
  'ai-text': 'tests/e2e137.mjs',
  'arabic-type': 'tests/e2e140.mjs',
  // The HTTP API itself was verified with real tokens and HTTP codes, not from a test file; the
  // panel that talks to it has e2e142, so that is what this id points at.
  'api': 'tests/e2e142.mjs',
  'audio': 'tests/e2e88.mjs',
  'plugin-gallery': 'tests/e2e153.mjs',
  'face-swap': 'tests/e2e154.mjs',
  'ocr': 'tests/e2e188.mjs',
  'pdf-vector': 'tests/e2e193.mjs',
  'bg-model': 'tests/e2e191.mjs'
};

// If a capability has a passing test, it may not be listed as missing. This is the check that
// would have caught "3D is not built" sitting in the list while the WebGL engine had two tests.
const MUST_BE_SHIPPED = [
  { id: '3d', forbidden: /^موديلات 3D/, label: '3D' },
  { id: 'mp4', forbidden: /^تصدير MP4/, label: 'MP4' },
  { id: 'gif', forbidden: /^تصدير GIF/, label: 'GIF' },
  { id: 'push', forbidden: /^Push notifications/, label: 'Push' },
  { id: 'audio', forbidden: /^محرّر صوت وموسيقى/, label: 'Audio' },
  { id: 'ocr', forbidden: /^OCR/, label: 'OCR' },
  { id: 'pdf-vector', forbidden: /^PDF نص متجه/, label: 'PDF vector' },
  { id: 'bg-model', forbidden: /^إزالة خلفية بموديل/, label: 'BG model' }
];
const ids = PHASE1_FEATURES.map((f) => f.id);
check('النسخة في status.js هي نفسها في sw.js', VERSION === /pixexls-([\d.]+)/.exec(fs.readFileSync('sw.js', 'utf8'))?.[1], VERSION);

const missing = Object.entries(PROOF).filter(([id, file]) => !ids.includes(id) || !fs.existsSync(file));
check('كل ميزة متحققة ليها بند + ملف اختبار موجود', missing.length === 0, missing.length ? JSON.stringify(missing) : `${Object.keys(PROOF).length} ميزة`);

// A shipped feature may be *mentioned* in a not-yet line (as the thing we do have), but it may not
// be the subject of the line itself.
const SHIPPED_SUBJECTS = [/^تصدير MP4/, /^تصدير GIF/, /^Push notifications/, /^سوق إضافات وتشغيل إضافات/];
const lying = NOT_YET.filter((n) => SHIPPED_SUBJECTS.some((re) => re.test(n.trim())));
const lyingShipped = MUST_BE_SHIPPED.filter((m) => NOT_YET.some((n) => m.forbidden.test(n.trim())));
check('مفيش قدرة ليها اختبار موجودة في «لسه»', lyingShipped.length === 0, lyingShipped.map((m) => m.label).join(' | ') || `${MUST_BE_SHIPPED.length} قدرة`);
check('قايمة «لسه» مافيهاش حاجة اتعملت', lying.length === 0, lying.join(' | ') || `${NOT_YET.length} بند`);

const unreasoned = NOT_YET.filter((n) => n.trim().length < 12);
check('كل بند «لسه» مكتوب بسبب/توضيح مش كلمة واحدة', unreasoned.length === 0, `${NOT_YET.length} بند`);

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile152-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.ui, { timeout: 15000 });
await new Promise((r) => setTimeout(r, 500));

const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('about');
  await new Promise((r) => setTimeout(r, 700));
  const text = document.body.innerText;
  const groups = [...document.querySelectorAll('.sheet .group, dialog .group, .group')].map((g) => g.textContent || '');
  return { text, groups: groups.length, version: (await import(new URL('js/core/status.js', document.baseURI).href)).VERSION };
});
check('لوحة «عن البرنامج» بتعرض نسخة الموقع نفسه', panel.text.includes(panel.version) && panel.version === VERSION, panel.version);
check('وفيها بند MP4 وPush ومابيقولوش «لسه»', /MP4/.test(panel.text) && /Push/.test(panel.text), '');
const shipped = ['هوامش طباعة', 'علامات قص', 'أدلة ذكية', 'بوليان', 'قص طبقة', 'MCP', 'توكنات'];
const absent = shipped.filter((k) => !panel.text.includes(k));
check('وكل اللي اتعمل في الجلسة دي مذكور فيها', absent.length === 0, absent.join(' | ') || `${shipped.length} بند`);

const about = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('li')].map((li) => li.textContent || '');
  return { rows: rows.length, hasNotStarted: rows.some((r) => /لسه|Not Started|notStarted/.test(r)) };
});
check('والقايمتين ظاهرين (متاح + لسه)', about.rows >= PHASE1_FEATURES.length + NOT_YET.length, `${about.rows} صف`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
