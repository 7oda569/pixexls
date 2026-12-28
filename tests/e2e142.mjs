// API keys panel E2E: the app explains the API, tests a pasted token against the live function, and
// never stores it. A bad token gets the real 401, not a friendly lie.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile142-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const open = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('apiKeys');
  await new Promise((r) => setTimeout(r, 800));
  return {
    endpoint: document.querySelector('#api-endpoint')?.value || '',
    hasToken: !!document.querySelector('#api-token'),
    hasCopy: !!document.querySelector('#api-copy-endpoint'),
    hasSql: /pixexls_api_make_hash/.test(document.querySelector('#api-sql')?.textContent || ''),
    providers: (document.querySelector('#api-providers')?.textContent || ''),
    hasProviderTest: !!document.querySelector('#api-provider-test')
  };
});
check('لوحة مفاتيح الـAPI بتفتح', open.hasToken === true, '');
check('وبتعرض عنوان الدالة الصح', /functions\/v1\/pixexls-api$/.test(open.endpoint), open.endpoint);
check('وفيها زرار نسخ للعنوان', open.hasCopy === true, '');
check('وفيها أمر إنشاء التوكن', open.hasSql === true, '');
check('وبتعرض الـ٤ مزوّدين', ['Gemini', 'Groq', 'NVIDIA', 'OpenAI'].every((n) => open.providers.includes(n)), open.providers.slice(0, 60));

const empty = await page.evaluate(async () => {
  document.querySelector('#api-token').value = '';
  document.querySelector('#api-test').click();
  await new Promise((r) => setTimeout(r, 400));
  return document.querySelector('#api-result').textContent;
});
check('من غير توكن بيقول محتاج توكن', /محتاج توكن/.test(empty), empty.slice(0, 40));

const bad = await page.evaluate(async () => {
  document.querySelector('#api-token').value = 'pxa_definitely_not_a_real_token_123';
  document.querySelector('#api-test').click();
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    const t = document.querySelector('#api-result').textContent || '';
    if (t && !/بيختبر|testing/.test(t)) break;
  }
  return document.querySelector('#api-result').textContent;
});
check('التوكن الغلط بياخد 401 حقيقي', /401/.test(bad) && /مرفوض|rejected/.test(bad), bad.slice(0, 70));
check('ومابيدّعيش نجاح', !/شغال ✓|Working ✓/.test(bad), '');

const stored = await page.evaluate(() => {
  const dump = JSON.stringify(localStorage);
  return { leaked: dump.includes('pxa_definitely_not_a_real_token_123'), keys: Object.keys(localStorage).length };
});
check('التوكن مابيتحفظش في المتصفح', stored.leaked === false, `${stored.keys} مفاتيح في localStorage`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: 'tests/shots/1420-api-keys.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e142.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
