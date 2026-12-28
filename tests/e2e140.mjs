// Arabic typography E2E: the browser already shapes Arabic, so this covers what it does not do —
// letter spacing is blocked on Arabic, lines break on words, justification uses kashida, the font's
// coverage is tested against real glyphs, digits convert, and Latin runs get bidi isolates.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile140-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const eng = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/arabic-type.js', document.baseURI).href);
  const measure = (t) => [...String(t)].length * 10;
  return {
    isArabic: [m.isArabic('مرحبا'), m.isArabic('hello')],
    positions: m.kashidaPositions('مرحبا بكم'),
    noPositions: m.kashidaPositions('و د ر'),
    justified: m.justifyKashida('مرحبا بكم', 160, measure),
    wrapped: m.wrapLines('مرحبا بكم في بيكسلز', 120, measure),
    arabicDigits: m.toArabicDigits('2026'),
    western: m.toWesternDigits('٢٠٢٦'),
    isolated: m.isolateLtrRuns('استخدم Pixexls الآن'),
    sameCoverage: m.probeMissing('اب', () => 'same'),
    missing: m.probeMissing('اب', (c) => (c === '\uFFFF' || c === 'ب' ? 'TOFU' : 'REAL'))
  };
});
check('بيكتشف العربي', eng.isArabic[0] === true && eng.isArabic[1] === false, JSON.stringify(eng.isArabic));
check('بيلاقي مواضع الكشيدة الصح', eng.positions.length === 2, JSON.stringify(eng.positions));
check('ومابيحطش كشيدة بعد حرف مش موصول', eng.noPositions.length === 0, JSON.stringify(eng.noPositions));
check('التساوي بيستخدم كشيدة مش مسافات', eng.justified.text.includes('\u0640') && eng.justified.width > 100, `${eng.justified.text} · ${eng.justified.width}`);
check('والسطور بتتقسم على الكلمات', eng.wrapped.length === 2 && !eng.wrapped[0].endsWith(' '), JSON.stringify(eng.wrapped));
check('الأرقام بتتحول للعربي-الهندي وبترجع', eng.arabicDigits === '٢٠٢٦' && eng.western === '2026', `${eng.arabicDigits} / ${eng.western}`);
check('واللاتيني بيتعزل بـbidi', /\u2066/.test(eng.isolated) && /\u2069/.test(eng.isolated), eng.isolated);
check('فحص التغطية بيكشف الحرف الناقص', eng.missing.length === 1 && eng.missing[0] === 'ب', JSON.stringify(eng.missing));

// The renderer refuses letter spacing on Arabic and keeps it for Latin.
const spacing = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  const ctx = document.createElement('canvas').getContext('2d');
  const ar = m.applyLetterSpacing(ctx, { text: 'مرحبا', letterSpacing: 6 });
  const lat = m.applyLetterSpacing(ctx, { text: 'hello', letterSpacing: 6 });
  return { ar, lat };
});
check('تباعد الحروف بيتقفل على العربي', spacing.ar === 0, String(spacing.ar));
check('وبيفضل شغال على اللاتيني', spacing.lat === 6, String(spacing.lat));

// The panel: Arabic layer disables the slider, and the four tools act through the edit engine.
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('text', { text: 'مرحبا بكم في بيكسلز محرر التصميم العربي', x: 60, y: 60, w: 420, h: 200, size: 48, font: 'Cairo', color: '#111111', direction: 'rtl' });
  s.commit('setup');
  window.__pixexls.ui.openSheet('text');
});
await wait(700);
const panel = await page.evaluate(() => ({
  hasBlock: !!document.querySelector('#ar-type'),
  note: document.querySelector('#ar-note')?.textContent || '',
  trackDisabled: document.querySelector('#txt-track')?.disabled === true,
  buttons: ['ar-justify', 'ar-check', 'ar-digits', 'ar-isolate'].map((id) => !!document.querySelector('#' + id))
}));
check('لوحة النص فيها قسم التايبوجرافي العربي', panel.hasBlock === true, '');
check('وبيقول إن التباعد اتقفل', /تباعد الحروف بيتقفل|letter spacing is forced/.test(panel.note), panel.note.slice(0, 50));
check('وسلايدر التباعد متقفل فعلًا', panel.trackDisabled === true, '');
check('والأدوات الأربعة موجودة', panel.buttons.every(Boolean), JSON.stringify(panel.buttons));

const justify = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const before = s.doc.layers[0].text;
  const h0 = s.history.stack.length;
  document.querySelector('#ar-justify').click();
  await new Promise((r) => setTimeout(r, 500));
  const after = s.doc.layers[0].text;
  return { before, after, added: after.includes('\u0640'), steps: s.history.stack.length - h0, out: document.querySelector('#ar-out').textContent };
});
check('التساوي بيحط كشيدة في الطبقة', justify.added === true, justify.after.slice(0, 40));
check('وخطوة واحدة في التاريخ', justify.steps === 1, String(justify.steps));
check('وبيقول عدد الكشائد', /كشيدة/.test(justify.out), justify.out.slice(0, 50));

const coverage = await page.evaluate(async () => {
  document.querySelector('#ar-check').click();
  await new Promise((r) => setTimeout(r, 600));
  return document.querySelector('#ar-out').textContent;
});
check('فحص التغطية بيرد بحقيقة عن الخط', /الخط/.test(coverage), coverage.slice(0, 60));

const digits = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.layers[0].text = 'سنة 2026';
  s.commit('reset');
  document.querySelector('#ar-digits').click();
  await new Promise((r) => setTimeout(r, 500));
  return s.doc.layers[0].text;
});
check('تحويل الأرقام بيغيّر الطبقة', digits === 'سنة ٢٠٢٦', digits);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
fs.writeFileSync('tests/shots/e2e140.json', JSON.stringify({ results, errors }, null, 2));
process.exit(passed === results.length ? 0 : 1);
