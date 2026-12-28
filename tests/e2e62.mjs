// Phase 6s E2E: the About sheet must tell the truth — every shipped feature is
// listed, nothing is claimed that does not exist, and the version matches.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const changelog = fs.readFileSync(new URL('../docs/CHANGELOG.md', import.meta.url), 'utf8');
const latestVersion = (/##\s*([0-9]+\.[0-9]+\.[0-9]+)/.exec(changelog) || [])[1] || '';

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile62-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

await page.evaluate(() => window.__pixexls.ui.openSheet('about'));
await wait(700);
const about = await page.evaluate(() => {
  const body = document.getElementById('sheet-body') || document.querySelector('.sheet-body');
  const text = body?.textContent || '';
  const rows = [...body.querySelectorAll('li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  return { text, rows, title: document.getElementById('sheet-title')?.textContent?.trim() || '' };
});

check('شيت «عن البرنامج» بيفتح', /Pixexls/.test(about.text), about.title);
check('الإصدار المعروض هو آخر إصدار في CHANGELOG', !!latestVersion && about.text.includes(latestVersion), `CHANGELOG ${latestVersion}`);

// features that really shipped must be listed
const shipped = ['خط زمني', 'تدرج', 'مسارات', 'لوحة أوامر', 'أوفلاين', 'PSD'];
const missing = shipped.filter((f) => !about.text.includes(f));
check('الميزات اللي اتبنت موجودة في القايمة', missing.length === 0, missing.length ? `ناقص: ${missing.join(', ')}` : 'كله موجود');

// nothing that ships may sit in the "not yet" list
const wrong = ['PSD / SVG / PDF export', 'Video, animation, 3D engines', 'Masks, smart objects, layer styles'];
const stillClaimed = wrong.filter((w) => about.text.includes(w));
check('مفيش حاجة اتبنت ولسه مكتوبة «مش موجودة»', stillClaimed.length === 0, stillClaimed.join(' | '));

// and the honest limits are still stated. 3D used to be one of them; it ships now (e2e92/e2e100), so
// the limits that must stay visible are the ones that are really missing: a model, and the cloud.
const limits = ['موديل', 'سحابية'];
const missingLimits = limits.filter((l) => !about.text.includes(l));
check('الحدود الحقيقية لسه مكتوبة', missingLimits.length === 0, missingLimits.join(' | '));

const count = await page.evaluate(() => {
  const body = document.getElementById('sheet-body') || document.querySelector('.sheet-body');
  return { features: body.querySelectorAll('.badge.ok').length, notYet: body.querySelectorAll('.badge:not(.ok)').length };
});
check('القايمة فيها ميزات Verified كتير', count.features >= 15, `${count.features} ميزة · ${count.notYet} لسه`);

await page.screenshot({ path: '/workspace/pixexls/tests/shots/670-about.png' });
check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
