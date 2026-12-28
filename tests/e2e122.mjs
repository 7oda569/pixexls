import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 11d E2E: idea → prompt → image in one flow. The builder hands its prompt, ratio, seed
// and negative straight to the generator, so the picture is the one the brief described.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile122-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);

// the URL carries size, seed and the negative prompt
const url = await page.evaluate(async () => {
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  const withNeg = A.freeImageUrl('a cup of coffee', { width: 819, height: 1024, seed: 12345, negative: 'cartoon, cgi' });
  const without = A.freeImageUrl('a cup of coffee', { width: 1024, height: 1024 });
  return { withNeg, without };
});
check('الرابط بياخد المقاس والبذرة', /width=819/.test(url.withNeg) && /height=1024/.test(url.withNeg) && /seed=12345/.test(url.withNeg), url.withNeg.slice(-60));
check('والنيجاتيف بيتبعت لما يكون موجود', /negative_prompt=cartoon%2C%20cgi/.test(url.withNeg), url.withNeg.slice(-45));
check('ومن غير نيجاتيف الرابط نضيف', !/negative_prompt/.test(url.without), url.without.slice(-30));

// the builder button hands everything to the AI panel
await page.evaluate(() => window.__pixexls.ui.openSheet('prompt'));
await wait(500);
const wired = await page.evaluate(() => {
  const idea = document.querySelector('#pb-idea');
  idea.value = 'كوب قهوة على طاولة خشب، غروب';
  idea.dispatchEvent(new Event('input', { bubbles: true }));
  const story = [...document.querySelectorAll('[data-opt-key="design"]')].find((b) => b.dataset.optVal === 'story');
  if (story) story.click();
  document.querySelector('#pb-build').click();
  const built = document.querySelector('#pb-out').value;
  document.querySelector('#pb-generate').click();
  return built;
});
await wait(600);
const panel = await page.evaluate(() => ({
  title: (document.getElementById('sheet-title') || {}).textContent || '',
  prompt: (document.querySelector('#ai-prompt') || {}).value || '',
  note: (document.getElementById('ai-from-builder') || {}).textContent || ''
}));
check('زرار «ولّد صورة» بيفتح لوحة التوليد', /AI|توليد/.test(panel.title), panel.title.trim());
check('والبرومبت المبني وصل زي ما هو', panel.prompt.length > 60 && panel.prompt.includes('--ar 9:16') && panel.prompt === wired.split('\n')[0], panel.prompt.slice(0, 60));
check('والمقاس جاي من النسبة (٩:١٦ → ٥٧٦×١٠٢٤)', /576×1024/.test(panel.note), panel.note.slice(0, 70));

// generating uses that size and sends the negative too
const gen = await page.evaluate(async () => {
  const seen = [];
  const realFetch = window.fetch;
  window.fetch = async (u) => { seen.push(String(u)); return { ok: true, status: 200, blob: async () => new Blob([new Uint8Array([255, 216, 255, 0])], { type: 'image/jpeg' }) }; };
  const A = await import(new URL('js/engines/ai-engine.js', location.href).href + '?t=' + Date.now());
  const r = await A.generateImage('a cup of coffee', { width: 576, height: 1024, seed: 7, negative: 'cartoon' });
  window.fetch = realFetch;
  return { r, seen };
});
check('التوليد بيستخدم نفس المقاس والبذرة والنيجاتيف', /width=576/.test(gen.seen[0] || '') && /height=1024/.test(gen.seen[0] || '') && /seed=7/.test(gen.seen[0] || '') && /negative_prompt=cartoon/.test(gen.seen[0] || ''), (gen.seen[0] || '').slice(-70));
check('وبيرجّع صورة صالحة للعرض', gen.r.ok === true && String(gen.r.dataUrl).startsWith('data:image/jpeg'), String(gen.r.dataUrl || '').slice(0, 24));

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
