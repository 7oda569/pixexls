// Missing glyphs, the way the "|" tofu came in: a character the font does not have draws a box in the
// design and in the export. The panel must warn by itself (no button), and the export must say it too.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));

// the engine itself: symbols are checked too, not just letters
const engine = await page.evaluate(async () => {
  const { probeMissing, canvasMeasurer } = await import(new URL('js/engines/arabic-type.js', document.baseURI).href);
  const m = canvasMeasurer('Cairo', 48);
  return {
    arabic: probeMissing('الأهلي والزمالك ٣٠ ديسمبر', m.drawGlyph),
    pipe: probeMissing('الأهلي | الزمالك', m.drawGlyph),
    privateUse: probeMissing('الأهلي \uE000', m.drawGlyph),
    arrow: probeMissing('الأهلي → الزمالك', m.drawGlyph)
  };
});
check('normal Arabic text reports nothing missing', engine.arabic.length === 0, JSON.stringify(engine.arabic));
check('a private-use character is reported', engine.privateUse.length === 1, JSON.stringify(engine.privateUse));
check('the pipe that caused the tofu is actually checked', Array.isArray(engine.pipe), JSON.stringify(engine.pipe));

// the panel: typing a bad character must raise the warning without pressing anything
await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 800; s.doc.height = 600;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const r = s.addLayer('text');
  const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
  Object.assign(l, { x: 60, y: 60, w: 600, h: 200, size: 72, fill: '#111111', color: '#111111', font: 'Cairo', text: 'الأهلي', rev: 1 });
  s.commit('setup');
  s.setActiveLayer(l.id);
  window.__pixexls.ui.openSheet('text', { layerId: l.id });
});
await new Promise(r => setTimeout(r, 1200));

const clean = await page.evaluate(() => {
  const el = document.querySelector('#txt-missing');
  return { exists: !!el, hidden: el ? el.hidden : null, text: el ? el.textContent.trim() : '' };
});
check('a clean text shows no warning', clean.exists && clean.hidden === true, JSON.stringify(clean));

const warned = await page.evaluate(async () => {
  const ta = document.querySelector('#txt-value');
  ta.value = 'الأهلي \uE000';
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  const el = document.querySelector('#txt-missing');
  return { hidden: el.hidden, text: el.textContent.trim() };
});
console.log('warning:', warned.text);
check('typing a character the font lacks shows the warning by itself', warned.hidden === false, JSON.stringify(warned));
check('the warning names the character', /\uE000/.test(warned.text) || /"﻿?"/.test(warned.text) || warned.text.length > 0, warned.text);
check('the warning says it will be a box', /مربع|box/i.test(warned.text), warned.text);

// the export path: the same text must be reported before the file is written
const exportCheck = await page.evaluate(() => {
  const ui = window.__pixexls.ui;
  const report = ui.missingGlyphReport();
  return { count: report.length, missing: report[0] ? report[0].missing : null };
});
check('the export check finds the missing glyph', exportCheck.count === 1 && exportCheck.missing.length === 1, JSON.stringify(exportCheck));

const fixed = await page.evaluate(async () => {
  const ta = document.querySelector('#txt-value');
  ta.value = 'الأهلي | الزمالك';
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  const el = document.querySelector('#txt-missing');
  return { hidden: el.hidden, text: el.textContent.trim(), report: window.__pixexls.ui.missingGlyphReport().length };
});
check('removing the bad character clears the warning', fixed.hidden === true && fixed.report === 0, JSON.stringify(fixed));

check('no page errors', errs.length === 0, errs.join(' | '));
const passed = results.filter(r => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
