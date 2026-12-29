// Install a plugin from a link. The panel already took pasted JSON; a link makes a plugin
// shareable without a marketplace account. Every failure has to name its own reason — a silent
// no-op or a generic "failed" is exactly what the golden rule forbids.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile200-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1440, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.ui, { timeout: 20000 });
await wait(900);

const openPlugins = async () => {
  await page.evaluate(() => window.__pixexls.ui.openSheet('plugins'));
  await wait(600);
};
const logText = async () => page.evaluate(() => document.querySelector('#pl-log')?.textContent || '');
const installFrom = async (url) => {
  await page.evaluate((u) => { document.querySelector('#pl-url').value = u; }, url);
  await page.click('#pl-fetch');
  await wait(1200);
};

await openPlugins();

// the panel has the field and the button
const ui = await page.evaluate(() => {
  const i = document.querySelector('#pl-url'), b = document.querySelector('#pl-fetch');
  return { input: !!i, button: !!b, placeholder: i?.getAttribute('placeholder') || '', label: b?.textContent || '' };
});
check('فيه خانة لينك وزرار تثبيت', ui.input && ui.button, `${ui.placeholder} · ${ui.label.trim()}`);

// --- happy path: a real JSON plugin served next to the app ---
await installFrom(`${BASE}/tests/fixtures/plugin-link.json`);
const log1 = await logText();
check('التثبيت من لينك نجح', /اتثبتت من لينك/.test(log1) && /إضافة من لينك/.test(log1), log1.split('\n').filter(Boolean).slice(-1)[0] || '');
const listed = await page.evaluate(() => !!document.querySelector('[data-plugin="link-demo"]'));
check('الإضافة ظهرت في القائمة المتثبتة', listed, String(listed));

// --- run it: it adds a layer, so the document has to change ---
const before = await page.evaluate(() => window.__pixexls.store.doc.layers.length);
await page.evaluate(() => document.querySelector('[data-run="link-demo"]').click());
await wait(400);
const asked = await page.evaluate(() => {
  const ask = document.querySelector('#pl-ask');
  return { visible: !!ask && !ask.hidden, text: ask?.querySelector('#pl-ask-text')?.textContent || '' };
});
if (asked.visible) { await page.click('#pl-allow'); await wait(900); }
const after = await page.evaluate(() => ({
  layers: window.__pixexls.store.doc.layers.length,
  names: window.__pixexls.store.doc.layers.map((l) => l.name)
}));
check('الإضافة طلبت صلاحية قبل ما تشتغل', asked.visible === true, asked.text.slice(0, 40));
check('بعد السماح الإضافة ضافت الطبقة', after.layers === before + 1 && after.names.includes('من اللينك'), `${before} → ${after.layers}`);

// --- failure paths, each with its own reason ---
await openPlugins();
await installFrom(`${BASE}/tests/fixtures/does-not-exist.json`);
const log404 = await logText();
check('لينك مقطوع (404) بيقول رقم الخطأ', /404/.test(log404), log404.split('\n').filter(Boolean).slice(-1)[0] || '');

await openPlugins();
await installFrom(`${BASE}/index.html`);
const logHtml = await logText();
check('صفحة HTML بدل JSON بتقول السبب صريح', /مش JSON/.test(logHtml), logHtml.split('\n').filter(Boolean).slice(-1)[0] || '');

await openPlugins();
await installFrom('ftp://example.com/plugin.json');
const logProto = await logText();
check('بروتوكول غير http/https مرفوض برسالة', /مش صالح/.test(logProto), logProto.split('\n').filter(Boolean).slice(-1)[0] || '');

// --- the panel as the user sees it ---
await openPlugins();
await page.evaluate(() => { document.querySelector('#pl-url').value = 'https://example.com/plugin.json'; });
await wait(200);
await page.screenshot({ path: '/downloads/plugin-link-200.png' });

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
