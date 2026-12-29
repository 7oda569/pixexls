// Colour and lighting analysis (req. 3): the palette, the light distribution, temperature, contrast
// and hue relationship are measured from the pixels — checked against a picture whose answer is known.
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
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

// A picture with a known answer: 60% red, 30% white, 10% black.
const maths = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/colour-analysis.js', location.href).href);
  const c = document.createElement('canvas'); c.width = 100; c.height = 100;
  const g = c.getContext('2d');
  g.fillStyle = '#ff0000'; g.fillRect(0, 0, 100, 60);
  g.fillStyle = '#ffffff'; g.fillRect(0, 60, 100, 30);
  g.fillStyle = '#000000'; g.fillRect(0, 90, 100, 10);
  const a = m.analyseImage(c, { paletteSize: 4 });
  const find = (hex) => a.palette.find((p) => p.hex === hex);
  return {
    ok: a.ok,
    sampled: a.sampled,
    red: find('#ff0000')?.share ?? 0,
    white: find('#ffffff')?.share ?? 0,
    black: find('#000000')?.share ?? 0,
    lighting: a.lighting,
    temperature: a.temperatureVerdict,
    saturation: a.saturation,
    range: a.contrast.range,
    harmony: a.harmony,
    hues: a.hues.map((h) => h.hue)
  };
});
check('التحليل بيرجّع نتيجة', maths.ok === true && maths.sampled > 100, String(maths.sampled));
check('البالِت فيه التلات ألوان بنسبها', Math.abs(maths.red - 60) <= 3 && Math.abs(maths.white - 30) <= 3 && Math.abs(maths.black - 10) <= 3, `${maths.red}/${maths.white}/${maths.black}`);
check('توزيع الإضاءة صح (ظل ١٠ · وسط ٠ · ضوء ٣٠)', maths.lighting.shadows >= 8 && maths.lighting.shadows <= 12 && maths.lighting.highlights >= 27 && maths.lighting.highlights <= 33, JSON.stringify(maths.lighting));
check('الحرارة دافية (أحمر)', maths.temperature === 'warm', maths.temperature);
check('التشبع المتوسط ٦٠٪ (٦٠٪ أحمر مشبع + رمادي)', maths.saturation >= 55 && maths.saturation <= 65, String(maths.saturation));
check('أقصى مدى تباين ٢١:١ (أبيض/أسود)', Math.abs(maths.range - 21) < 0.2, String(maths.range));
check('علاقة اللون اتحددت (لون واحد)', maths.harmony === 'monochrome' || maths.harmony === 'analogous', `${maths.harmony} · ${maths.hues.join(',')}`);

// a cool, two-hue picture should read differently
const cool = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/colour-analysis.js', location.href).href);
  const c = document.createElement('canvas'); c.width = 80; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#1e40af'; g.fillRect(0, 0, 80, 40);
  g.fillStyle = '#0ea5e9'; g.fillRect(0, 40, 80, 40);
  const a = m.analyseImage(c, { paletteSize: 4 });
  return { temperature: a.temperature, verdict: a.temperatureVerdict, harmony: a.harmony, detail: a.harmonyDetail };
});
check('صورة باردة بأزرقين متجاورين بتتقري صح', cool.verdict === 'cool' && (cool.harmony === 'analogous' || cool.harmony === 'monochrome'), JSON.stringify(cool));

// the panel, on a real design
const panel = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const cv = document.createElement('canvas'); cv.width = 300; cv.height = 300;
  const g = cv.getContext('2d');
  g.fillStyle = '#0f172a'; g.fillRect(0, 0, 300, 300);
  g.fillStyle = '#e8b464'; g.fillRect(40, 40, 220, 90);
  g.fillStyle = '#7c3aed'; g.fillRect(40, 160, 220, 100);
  store.addImageLayer(cv.toDataURL('image/png'), 300, 300, 'poster');
  store.commit('ca');
  await new Promise((r) => setTimeout(r, 400));
  const image = [...document.querySelectorAll('[data-menu]')].find((b) => /صورة|Image/.test(b.textContent));
  image.click();
  await new Promise((r) => setTimeout(r, 200));
  const row = [...document.querySelectorAll('.menu-pop button, .menu-pop [data-mi]')].find((b) => /تحليل الألوان/.test(b.textContent));
  const had = !!row;
  row?.click();
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const swatches = [...body.querySelectorAll('#ca-palette > div')].map((d) => d.textContent.replace(/\s+/g, ' ').trim());
  const facts = [...body.querySelectorAll('#ca-facts li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  return { had, title: document.querySelector('#sheet-title')?.textContent?.trim() || '', swatches, facts, light: body.querySelector('#ca-light')?.textContent?.replace(/\s+/g, ' ').trim() || '' };
});
check('اللوحة موجودة في قائمة «صورة» وبفتح', panel.had && /تحليل الألوان/.test(panel.title), panel.title);
check('وفيها البالِت بنسبه', panel.swatches.length >= 2 && /%/.test(panel.swatches[0]), panel.swatches.slice(0, 3).join(' | '));
check('وفيها الإضاءة والحرارة والتباين', /ظل|Shadow/.test(panel.light) && panel.facts.some((f) => /حرارة|Temperature/.test(f)) && panel.facts.some((f) => /تباين|contrast/i.test(f)), panel.facts.slice(0, 2).join(' | '));

const saved = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  body.querySelector('#ca-save').click();
  await new Promise((r) => setTimeout(r, 400));
  const state = body.querySelector('#ca-state')?.textContent?.trim() || '';
  const palette = await import(new URL('js/engines/palette.js', location.href).href);
  return { state, count: palette.readPalette().length };
});
check('وحفظ البالِت في العينات شغال', saved.count > 0 && /اتحفظ|saved/.test(saved.state), `${saved.count} · ${saved.state}`);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'بالِت';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«بالِت» بيلاقي تحليل الألوان', search.some((l) => /تحليل الألوان/.test(l)), search.join(' | '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
