// Reference analysis (req. 4): a reference picture is measured and compared with the design on the
// numbers that can be measured; the actions move the design toward it, and the panel says whether
// the gap actually closed.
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

// The engine, on a reference whose answer is known: warm, high contrast, saturated.
const maths = await page.evaluate(async () => {
  const mod = await import(new URL('js/engines/reference-analysis.js', location.href).href);
  const ref = document.createElement('canvas'); ref.width = 100; ref.height = 100;
  const g = ref.getContext('2d');
  g.fillStyle = '#e8862a'; g.fillRect(0, 0, 100, 60);
  g.fillStyle = '#221a14'; g.fillRect(0, 60, 100, 30);
  g.fillStyle = '#ffffff'; g.fillRect(0, 90, 100, 10);
  const cur = document.createElement('canvas'); cur.width = 100; cur.height = 100;
  const g2 = cur.getContext('2d');
  g2.fillStyle = '#1e3a8a'; g2.fillRect(0, 0, 100, 100);
  const a = mod.analyseReference(ref);
  const b = mod.analyseReference(cur);
  const cmp = mod.compareWithReference(a, b);
  return {
    ok: cmp.ok,
    refSat: a.saturation,
    curSat: b.saturation,
    paletteScore: cmp.paletteScore,
    tempGap: cmp.temperatureGap,
    satGap: cmp.saturationGap,
    topMatch: cmp.palette[0],
    simSame: mod.colourSimilarity('#e8862a', '#e8862a'),
    simFar: mod.colourSimilarity('#e8862a', '#1e3a8a')
  };
});
check('المقارنة بترجّع نتيجة', maths.ok === true, String(maths.ok));
check('تشابه اللون بنفسه ١٠٠٪ وبين لونين مختلفين أقل بكتير', maths.simSame === 100 && maths.simFar < 60, `${maths.simSame} / ${maths.simFar}`);
check('فجوة الحرارة موجبة (المرجع دافي والتصميم بارد)', maths.tempGap > 60, String(maths.tempGap));
check('فجوة التشبع = فرق القياسين بالحساب', maths.satGap === maths.refSat - maths.curSat && Math.abs(maths.satGap) > 0, `${maths.refSat} - ${maths.curSat} = ${maths.satGap}`);
check('أقرب لون للبرتقالي مش الأزرق', maths.topMatch.nearHex === '#1e3a8a' && maths.topMatch.similarity < 60, JSON.stringify(maths.topMatch));

// The panel: open it, load a reference through the file input the way a person does.
const panel = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const cv = document.createElement('canvas'); cv.width = 400; cv.height = 400;
  const g = cv.getContext('2d');
  g.fillStyle = '#1e3a8a'; g.fillRect(0, 0, 400, 400);
  store.addImageLayer(cv.toDataURL('image/png'), 400, 400, 'blue');
  store.commit('ref-setup');
  await new Promise((r) => setTimeout(r, 500));
  window.__pixexls.shell.ui.openSheet('reference');
  await new Promise((r) => setTimeout(r, 900));
  const body = document.querySelector('.sheet-body');
  const ref = document.createElement('canvas'); ref.width = 200; ref.height = 200;
  const rg = ref.getContext('2d');
  rg.fillStyle = '#e8862a'; rg.fillRect(0, 0, 200, 120);
  rg.fillStyle = '#221a14'; rg.fillRect(0, 120, 200, 60);
  rg.fillStyle = '#ffffff'; rg.fillRect(0, 180, 200, 20);
  const blob = await new Promise((res) => ref.toBlob(res, 'image/png'));
  const file = new File([blob], 'ref.png', { type: 'image/png' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const input = body.querySelector('#ref-file');
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 1200));
  const rows = [...body.querySelectorAll('#ref-rows li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  const score = body.querySelector('#ref-score')?.textContent?.replace(/\s+/g, ' ').trim() || '';
  const swatchCount = body.querySelectorAll('#ref-palettes span[style*="background"]').length;
  const blocks = body.querySelector('#ref-palettes')?.children?.length || 0;
  const preview = !!body.querySelector('#ref-preview img');
  return { rows, score, swatchCount, blocks, preview, state: body.querySelector('#ref-state')?.textContent?.trim() || '' };
});
check('المرجع بيتحمّل من اختيار ملف وبيتعرض', panel.preview === true && /ref\.png/.test(panel.state), panel.state);
check('وفيه تشابه بالِت بالنسبة', /%/.test(panel.score) && /تشابه|similarity/.test(panel.score), panel.score);
check('وفيه البالِتين جنب بعض (المرجع وتصميمك)', panel.blocks === 2 && panel.swatchCount >= 4, `${panel.blocks} blocks · ${panel.swatchCount} colours`);
check('والفرق معروض بالرقم (حرارة/تشبع/إضاءة)', panel.rows.some((r) => /الحرارة|Temperature/.test(r) && /[-+]?\d/.test(r)) && panel.rows.some((r) => /التشبع|Saturation/.test(r)), panel.rows.slice(-2).join(' | '));

const acted = await page.evaluate(async () => {
  const body = document.querySelector('.sheet-body');
  body.querySelector('#ref-temp')?.click();
  await new Promise((r) => setTimeout(r, 1200));
  const result = body.querySelector('#ref-result')?.textContent?.replace(/\s+/g, ' ').trim() || '';
  const store = window.__pixexls.store;
  const layer = store.doc.layers.find((l) => l.name === 'blue') || store.doc.layers[store.doc.layers.length - 1];
  const hue = layer.adjust?.hue || 0;
  body.querySelector('#ref-save')?.click();
  await new Promise((r) => setTimeout(r, 500));
  const saved = body.querySelector('#ref-result')?.textContent?.trim() || '';
  const palette = await import(new URL('js/engines/palette.js', location.href).href);
  return { result, hue, saved, count: palette.readPalette().length };
});
check('زرار الحرارة بيعدّل الطبقة فعلًا', acted.hue !== 0, String(acted.hue));
check('وبيقول الفجوة قربت ولا لأ بالرقم', /الفجوة/.test(acted.result) && /\d/.test(acted.result), acted.result.slice(0, 150));
check('وحفظ بالِت المرجع شغال', acted.count > 0 && /اتحفظ|saved/.test(acted.saved), `${acted.count} · ${acted.saved}`);

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'مرجع';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«مرجع» في البحث بيلاقي اللوحة', search.some((l) => /المرجع/.test(l)), search.join(' | '));

const dupes = await page.evaluate(() => {
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
});
check('مفيش معرّفات مكرّرة', dupes.length === 0, dupes.slice(0, 4).join(','));
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
