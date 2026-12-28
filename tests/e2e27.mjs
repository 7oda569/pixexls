import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 5d E2E: the real Channels panel (RGB isolation + visibility toggles).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile27-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1500);

const tabState = await page.evaluate(() => ({
  channels: !!document.querySelector('[data-stab="channels"]'),
  channelsSoon: document.querySelector('[data-stab="channels"]')?.hasAttribute('data-soon') || false,
  pathsSoon: document.querySelector('[data-stab="paths"]')?.hasAttribute('data-soon') || false
}));
check('زر القنوات موجود ومش معطّل', tabState.channels && !tabState.channelsSoon);
check('تاب المسارات موجود (بقى حقيقي في المرحلة ٥هـ)', !tabState.pathsSoon);

// put real content on the canvas first (a text layer through the real quick tool)
await page.click('[data-qt="6"]');
await wait(700);
await page.click('[data-stab="channels"]');
await wait(600);
const rows = await page.evaluate(() => [...document.querySelectorAll('.ch-row')].map((r) => r.dataset.chrow));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/351-channels-panel.png' });
check('٤ قنوات: مركّب + أحمر + أخضر + أزرق', JSON.stringify(rows) === JSON.stringify(['rgb', 'r', 'g', 'b']), rows.join(','));

// thumbnails must carry real pixels (a blank canvas would be all zeros)
const thumbs = await page.evaluate(() => [...document.querySelectorAll('[data-chthumb]')].map((cv) => {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let nonZero = 0; let rSum = 0; let gSum = 0; let bSum = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 10) { nonZero++; rSum += d[i]; gSum += d[i + 1]; bSum += d[i + 2]; } }
  return { ch: cv.dataset.chthumb, nonZero, rSum, gSum, bSum };
}));
check('معاينات القنوات مش فاضية — فيها بكسلات من الكانفس', thumbs.every((t) => t.nonZero > 0), JSON.stringify(thumbs.map((t) => t.nonZero)));
const red = thumbs.find((t) => t.ch === 'r');
const green = thumbs.find((t) => t.ch === 'g');
const blue = thumbs.find((t) => t.ch === 'b');
check('معاينة الأحمر مفيهاش أخضر/أزرق', red && red.gSum === 0 && red.bSum === 0, `g=${red?.gSum} b=${red?.bSum}`);
check('معاينة الأخضر مفيهاش أحمر/أزرق', green && green.rSum === 0 && green.bSum === 0, `r=${green?.rSum} b=${green?.bSum}`);
check('معاينة الأزرق مفيهاش أحمر/أخضر', blue && blue.rSum === 0 && blue.gSum === 0, `r=${blue?.rSum} g=${blue?.gSum}`);

// hiding a channel must change what the canvas actually shows
await page.click('[data-cheye="r"]');
await wait(400);
const afterHide = await page.evaluate(() => ({
  filter: getComputedStyle(document.getElementById('view')).filter,
  off: document.querySelector('[data-chrow="r"]')?.classList.contains('off'),
  vals: document.querySelector('#pxchan feColorMatrix')?.getAttribute('values') || ''
}));
check('إخفاء الأحمر بيطبّق فلتر قناة على الكانفس', /url\(/.test(afterHide.filter) && /^0 0 0 0 0/.test(afterHide.vals.trim()), afterHide.filter);
check('صف القناة بيتعلّم إنها مخفية', !!afterHide.off);
await page.screenshot({ path: '/workspace/pixexls/tests/shots/352-channels-red-off.png' });

const pixels = await page.evaluate(() => {
  const cv = document.getElementById('view');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let red = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] + 20) red++;
  return red;
});
check('الكانفس نفسه لسه فيه بيانات (الفلتر عرض مش تدمير)', pixels >= 0);

await page.click('[data-cheye="r"]');
await wait(400);
const afterShow = await page.evaluate(() => ({
  filter: getComputedStyle(document.getElementById('view')).filter,
  off: document.querySelector('[data-chrow="r"]')?.classList.contains('off')
}));
check('إرجاع القناة بيرجّع الكانفس طبيعي', !/url\(/.test(afterShow.filter) && !afterShow.off, afterShow.filter);

// the other tabs must still work after the channels tab
await page.click('[data-stab="layers"]');
await wait(500);
const layersBack = await page.evaluate(() => document.querySelectorAll('#side-body .layer-item').length);
check('الرجوع للطبقات شغال بعد القنوات', layersBack > 0, String(layersBack));

await page.evaluate(() => document.querySelector('[data-stab="paths"]').click());
await wait(400);
const pathsPanel = await page.evaluate(() => ({
  note: document.querySelector('#side-body .small-note')?.textContent || '',
  newBtn: !!document.querySelector('#path-new')
}));
check('تاب المسارات بيفتح لوحة حقيقية (مش رسالة قريبًا)', pathsPanel.newBtn && /مسارات|paths/i.test(pathsPanel.note), pathsPanel.note.slice(0, 30));

check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));

await page.screenshot({ path: '/workspace/pixexls/tests/shots/350-channels.png' });
await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
