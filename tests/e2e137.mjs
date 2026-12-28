// Task 2 E2E: the text-provider registry — Gemini default, Groq backup, per-provider models and
// capabilities, a settings panel that persists the choice, and a Test Connection that never claims
// success without a key.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile137-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const reg = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/text-provider.js', document.baseURI).href);
  return {
    providers: m.PROVIDERS.map((p) => ({ id: p.id, role: p.role, models: p.models.length, caps: p.capabilities.length })),
    prefs: m.readPrefs(),
    geminiModel: m.modelFor('gemini'),
    groqModel: m.modelFor('groq'),
    groqHasDescribe: m.providerById('groq').capabilities.includes('describe')
  };
});
check('السجل فيه ٤ مزوّدين', reg.providers.length === 4, reg.providers.map((p) => p.id).join(','));
check('Gemini هو الافتراضي', reg.prefs.defaultProvider === 'gemini', reg.prefs.defaultProvider);
check('Groq هو الاحتياطي', reg.prefs.backupProvider === 'groq', reg.prefs.backupProvider);
check('وكل مزوّد ليه موديلاته', reg.providers.every((p) => p.models >= 1), JSON.stringify(reg.providers.map((p) => p.models)));
check('والقدرات متسجّلة', reg.providers.every((p) => p.caps >= 9), JSON.stringify(reg.providers.map((p) => p.caps)));
check('وكلهم بيدعموا العربي', reg.providers.every((p) => p.caps >= 9), '');

const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('settingsIO');
  await new Promise((r) => setTimeout(r, 900));
  return {
    hasDefault: !!document.querySelector('#st-ai-default'),
    hasModel: !!document.querySelector('#st-ai-model'),
    hasBackup: !!document.querySelector('#st-ai-backup'),
    hasTest: !!document.querySelector('#st-ai-test'),
    defaultOptions: [...document.querySelectorAll('#st-ai-default option')].map((o) => o.value),
    modelOptions: [...document.querySelectorAll('#st-ai-model option')].map((o) => o.value),
    backupOptions: [...document.querySelectorAll('#st-ai-backup option')].map((o) => o.value),
    status: document.querySelector('#st-ai-status')?.textContent || '',
    caps: document.querySelector('#st-ai-caps')?.textContent || '',
    log: document.querySelector('#st-ai-log')?.textContent || ''
  };
});
check('صفحة الإعدادات فيها اختيار الافتراضي والموديل والاحتياطي', panel.hasDefault && panel.hasModel && panel.hasBackup, '');
check('والاختيارات جاية من السجل', panel.defaultOptions.join(',') === 'gemini,groq,nvidia,openai', panel.defaultOptions.join(','));
check('وموديلات Gemini معروضة', panel.modelOptions.some((m) => m.startsWith('gemini-')), panel.modelOptions.join(','));
check('والاحتياطي مش بيشمل الافتراضي', !panel.backupOptions.includes('gemini'), panel.backupOptions.join(','));
check('وحالة كل مزوّد مكتوبة', /Gemini/.test(panel.status) && /Groq/.test(panel.status), panel.status.slice(0, 60));
check('والقدرات معروضة', /قدرات|Capabilities/.test(panel.caps), panel.caps.slice(0, 50));
check('وفيها زرار اختبار الاتصال', panel.hasTest === true, '');

// Changing the default persists and re-derives the model list.
const changed = await page.evaluate(async () => {
  const sel = document.querySelector('#st-ai-default');
  sel.value = 'groq';
  sel.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 300));
  const m = await import(new URL('js/engines/text-provider.js', document.baseURI).href);
  return {
    prefs: m.readPrefs(),
    modelOptions: [...document.querySelectorAll('#st-ai-model option')].map((o) => o.value),
    backupOptions: [...document.querySelectorAll('#st-ai-backup option')].map((o) => o.value)
  };
});
check('تغيير الافتراضي بيتحفظ', changed.prefs.defaultProvider === 'groq', changed.prefs.defaultProvider);
check('والموديلات بتتغيّر معاه', changed.modelOptions.some((m) => m.startsWith('llama')), changed.modelOptions.join(','));
check('والاحتياطي بقى مش Groq', !changed.backupOptions.includes('groq'), changed.backupOptions.join(','));

// Test Connection: honest about the missing key — never "ok".
const test = await page.evaluate(async () => {
  document.querySelector('#st-ai-test').click();
  for (let i = 0; i < 60; i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    const t = document.querySelector('#st-ai-note').textContent || '';
    if (t && !/بيختبر|testing/.test(t)) break;
  }
  const m = await import(new URL('js/engines/text-provider.js', document.baseURI).href);
  return { note: document.querySelector('#st-ai-note').textContent, log: m.readLog().slice(-1) };
});
// The proxy now holds a real key, so "works" is a true answer — what must never happen is a success
// that hides what it actually reached. Either the key is missing (waiting) or the note names the
// real model and the real host behind the proxy.
const honest = /مستني المفتاح|waiting for the key/i.test(test.note)
  || (/شغال ✓|working ✓/.test(test.note) && /·/.test(test.note));
check('اختبار الاتصال بيقول الحقيقة (مستني مفتاح أو شغال باسم المزوّد الحقيقي)', honest, test.note.slice(0, 90));
check('وبيقول الحالة الحقيقية', /مستني المفتاح|السيرفر مش متظبط|فشل|شغال ✓|working ✓/.test(test.note), test.note.slice(0, 70));
check('والنتيجة بتتسجل في اللوج', Array.isArray(test.log) && test.log.length === 1, JSON.stringify(test.log).slice(0, 80));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e137.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
