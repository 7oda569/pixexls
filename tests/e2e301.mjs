// Upload checks (req. 336): the bytes decide the type, not the extension, and the size limits are the
// ones the panel states. A renamed HTML page must not pass as a picture.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const cases = await page.evaluate(async () => {
  const G = await import(new URL('js/engines/file-guard.js', location.href).href);
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const html = new TextEncoder().encode('<!doctype html><html><body><script>alert(1)</script></body></html>');
  const mp4 = Uint8Array.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
  const real = new File([png], 'صورة.png', { type: 'image/png' });
  const fake = new File([html], 'صورة.png', { type: 'image/png' });
  const empty = new File([], 'فاضي.png', { type: 'image/png' });
  const video = new File([mp4], 'مقطع.mp4', { type: 'video/mp4' });
  // A file-like object with a size over the image limit — no 40MB allocation needed.
  const huge = { size: 50 * 1024 * 1024, slice: () => new Blob([png]) };
  const out = {};
  out.real = await G.checkFile(real, { expect: 'image' });
  out.fake = await G.checkFile(fake, { expect: 'image' });
  out.empty = await G.checkFile(empty, { expect: 'image' });
  out.videoAsImage = await G.checkFile(video, { expect: 'image' });
  out.huge = await G.checkFile(huge, { expect: 'image' });
  out.video = await G.checkFile(video, { expect: 'video' });
  out.limits = G.LIMITS;
  out.accepted = G.ACCEPTED;
  out.text = { fake: G.reasonText('unknownType', true), big: G.reasonText('tooBig', true) };
  return out;
});
check('صورة حقيقية بتعدي', cases.real.ok && cases.real.kind === 'png', JSON.stringify(cases.real));
check('صفحة HTML اسمها .png بتترفض', cases.fake.ok === false && cases.fake.reason === 'unknownType', JSON.stringify(cases.fake));
check('ملف فاضي بيترفض', cases.empty.ok === false && cases.empty.reason === 'empty', JSON.stringify(cases.empty));
check('فيديو في مكان صورة بيترفض', cases.videoAsImage.ok === false && cases.videoAsImage.reason === 'wrongKind', JSON.stringify(cases.videoAsImage));
check('ملف أكبر من الحد بيترفض بالرقم', cases.huge.ok === false && cases.huge.reason === 'tooBig' && cases.huge.limit === cases.limits.image, `${cases.huge.size} > ${cases.huge.limit}`);
check('ونفس الفيديو في مكانه بيعدي', cases.video.ok && cases.video.kind === 'mp4', JSON.stringify(cases.video));
check('الرسائل بالعربي مفهومة', /مش عارف نوع الملف/.test(cases.text.fake) && /أكبر من الحد/.test(cases.text.big), `${cases.text.fake} · ${cases.text.big}`);

// The real import path refuses it too, not just the engine.
const ui = await page.evaluate(async () => {
  const ui = window.__pixexls.shell.ui;
  const html = new TextEncoder().encode('<html><body>not a picture</body></html>');
  const fake = new File([html], 'خلفية.png', { type: 'image/png' });
  const before = window.__pixexls.store.doc.layers.length;
  const res = await ui.importImageFile(fake, { name: 'خلفية' });
  return { ok: res.ok, reason: res.reason, before, after: window.__pixexls.store.doc.layers.length };
});
check('مسار الرفع في البرنامج بيرفض الملف المتنكّر', ui.ok === false && ui.reason === 'unknownType' && ui.after === ui.before, JSON.stringify(ui));

const panel = await page.evaluate(async () => {
  window.__pixexls.shell.ui.openSheet('security');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const rows = [...body.querySelectorAll('.list-plain li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  return { rows };
});
check('اللوحة بتقول الأنواع والحدود اللي مطبقة', panel.rows.some((r) => /png/.test(r) && /MB/.test(r)) && panel.rows.some((r) => /glb/.test(r)), panel.rows.slice(0, 4).join(' | ').slice(0, 180));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.join(',') || 'none');
check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');

console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
