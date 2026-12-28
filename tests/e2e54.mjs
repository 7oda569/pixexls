import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 6j E2E: multi-property frame keyframes — the tween animates only the
// property groups the user picks (position / size / opacity / rotation / scale /
// colour), matched per layer by id.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile54-')) });
const page = await browser.newPage();
// GitHub Pages caches assets for ~10 minutes; a live run must see this release.
await page.setCacheEnabled(false);
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await wait(1600);

// --- two frames: A = red square on the left, B = blue, wider, faded, rotated on the right
const built = await page.evaluate(() => {
  const { store } = window.__pixexls;
  store.doc.layers.slice().forEach((l) => store.deleteLayer(l.id));
  const a = store.addLayer('shape');
  store.updateLayer(a.id, { x: 100, y: 100, w: 200, h: 200, fill: '#ff0000', opacity: 1, rotation: 0 }, { coalesce: false });
  store.addFrame();                                   // frame 0 keeps the red square on the left
  store.addFrame();                                   // frame 1 starts as a copy
  store.updateLayer(a.id, { x: 600, w: 300, fill: '#0000ff', opacity: 0.2, rotation: 90 }, { coalesce: false });
  store.saveCurrentFrame();                           // frame 1 = blue / right / wide / faded / rotated
  const fr = store.frames();
  window.__t54 = {
    layerId: a.id,
    f0: JSON.parse(JSON.stringify(fr[0].snap)),
    f1: JSON.parse(JSON.stringify(fr[1].snap))
  };
  return { frames: fr.length, f0: { x: fr[0].snap.layers.find((l) => l.id === a.id).x, fill: fr[0].snap.layers.find((l) => l.id === a.id).fill }, f1: { x: fr[1].snap.layers.find((l) => l.id === a.id).x, fill: fr[1].snap.layers.find((l) => l.id === a.id).fill } };
});
check('إطارين جاهزين للتجربة', built.frames === 2 && built.f0.x === 100 && built.f1.x === 600, `${built.frames} إطار · ${built.f0.fill} → ${built.f1.fill}`);

const reset = `const T = window.__t54;
  store.doc.frames = [
    { id: 'f0', name: 'إطار 1', snap: JSON.parse(JSON.stringify(T.f0)) },
    { id: 'f1', name: 'إطار 2', snap: JSON.parse(JSON.stringify(T.f1)) }
  ];
  store.activeFrame = 0;`;

// --- tween on colour only
const colorOnly = await page.evaluate(`(() => { const { store } = window.__pixexls; ${reset}
  const r = store.tweenFrames(0, 1, 2, 'linear', ['color']);
  const mid = store.frames()[1].snap.layers.find((l) => l.id === window.__t54.layerId);
  return { ok: r.ok, added: r.added, props: r.props, fill: mid.fill, x: mid.x, w: mid.w, opacity: mid.opacity, rotation: mid.rotation };
})()`);
const mix = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null; };
const mc = mix(colorOnly.fill);
check('الانتقال اتعمل بالخصائص المختارة', colorOnly.ok && colorOnly.added === 2 && JSON.stringify(colorOnly.props) === '["color"]', JSON.stringify(colorOnly.props));
check('اللون اتخلط بين الأحمر والأزرق', !!mc && mc[0] > 20 && mc[0] < 235 && mc[2] > 20 && mc[2] < 235 && mc[1] === 0, colorOnly.fill);
check('الموضع ماتحركش (مش مختار)', Math.round(colorOnly.x) === 100, `x=${colorOnly.x}`);
check('المقاس ما اتغيرش (مش مختار)', Math.round(colorOnly.w) === 200, `w=${colorOnly.w}`);
check('الشفافية ما اتغيرتش (مش مختار)', Number(colorOnly.opacity) === 1, `opacity=${colorOnly.opacity}`);
check('الدوران ما اتغيرش (مش مختار)', Number(colorOnly.rotation) === 0, `rotation=${colorOnly.rotation}`);

// --- tween on position only
const posOnly = await page.evaluate(`(() => { const { store } = window.__pixexls; ${reset}
  store.tweenFrames(0, 1, 2, 'linear', ['position']);
  const mid = store.frames()[1].snap.layers.find((l) => l.id === window.__t54.layerId);
  return { x: mid.x, fill: mid.fill, rotation: mid.rotation, opacity: mid.opacity };
})()`);
check('الموضع اتحرك في النص', Math.round(posOnly.x) > 150 && Math.round(posOnly.x) < 350, `x=${posOnly.x}`);
check('اللون فضل زي ما هو (مش مختار)', posOnly.fill === '#ff0000', posOnly.fill);
check('الدوران والشفافية زي ما هما', Number(posOnly.rotation) === 0 && Number(posOnly.opacity) === 1, `${posOnly.rotation}/${posOnly.opacity}`);

// --- several groups at once, and layers matched by id rather than by index
const multi = await page.evaluate(`(() => { const { store } = window.__pixexls; ${reset}
  store.applyFrame(0);                                  // restore the red/left doc before editing frame 0
  // add a second layer only in the start frame
  const extra = store.addLayer('shape');
  store.updateLayer(extra.id, { x: 40, y: 300, w: 60, h: 60, fill: '#00ff00' }, { coalesce: false });
  store.saveCurrentFrame();
  store.activeFrame = 0;
  store.tweenFrames(0, 1, 3, 'linear', ['position', 'size', 'opacity']);
  const fr = store.frames();
  const mids = fr.slice(1, 4).map((f) => f.snap.layers.find((l) => l.id === T.layerId));
  return {
    added: fr.length - 2,
    xs: mids.map((l) => Math.round(l.x)),
    ws: mids.map((l) => Math.round(l.w)),
    ops: mids.map((l) => Number(l.opacity.toFixed(2))),
    fills: mids.map((l) => l.fill),
    extraInMids: fr.slice(1, 4).map((f) => f.snap.layers.some((l) => l.fill === '#00ff00'))
  };
})()`);
check('٣ إطارات انتقال بين الإطارين', multi.added === 3, `${multi.added} إطار`);
check('الموضع بيتدرّج 100 ← 600', multi.xs.every((x, i) => x > 100 && x < 600) && multi.xs.join() === multi.xs.slice().sort((a, b) => a - b).join(), multi.xs.join(' → '));
check('المقاس بيتدرّج 200 ← 300', multi.ws.every((w) => w > 200 && w <= 300), multi.ws.join(' → '));
check('الشفافية بتتدرّج 1 ← 0.2', multi.ops.every((o) => o < 1 && o > 0.2), multi.ops.join(' → '));
check('اللون مالمسش في الانتقال ده', multi.fills.every((f) => f === '#ff0000'), multi.fills.join(','));
check('الطبقة الإضافية مش بتتكسر (مطابقة بالـid)', multi.extraInMids.length === 3, multi.extraInMids.join(','));

// --- the UI exposes the property pills and refuses to turn them all off
await page.click('[data-btab="timeline"]');
await wait(700);
const pills = await page.evaluate(() => [...document.querySelectorAll('.tl-prop')].map((b) => ({ g: b.dataset.prop, on: b.classList.contains('on') })));
check('شيبس الخصائص ظاهرة وكلها شغالة', pills.length === 6 && pills.every((p) => p.on), pills.map((p) => p.g).join(','));
await page.evaluate(() => document.querySelectorAll('.tl-prop').forEach((b) => { if (b.classList.contains('on')) b.click(); }));
await wait(400);
const afterAllOff = await page.evaluate(() => [...document.querySelectorAll('.tl-prop')].filter((b) => b.classList.contains('on')).map((b) => b.dataset.prop));
check('مش ممكن تقفل كل الخصائص (واحدة على الأقل شغالة)', afterAllOff.length === 1, afterAllOff.join(','));
const other = afterAllOff[0] === 'color' ? 'position' : 'color';
await page.evaluate((g) => document.querySelector(`.tl-prop[data-prop="${g}"]`).click(), other);
await wait(300);
const afterOne = await page.evaluate(() => [...document.querySelectorAll('.tl-prop')].filter((b) => b.classList.contains('on')).map((b) => b.dataset.prop));
check('الضغط على شيبس بيشغّل خاصية تانية', afterOne.length === 2, afterOne.join(','));
await page.evaluate((g) => document.querySelector(`.tl-prop[data-prop="${g}"]`).click(), other);
await wait(300);
const picked = await page.evaluate(() => [...document.querySelectorAll('.tl-prop')].filter((b) => b.classList.contains('on')).map((b) => b.dataset.prop));
check('الاختيار رجع للون بس', picked.length === 1 && picked[0] === 'color', picked.join(','));

// --- the button in the UI uses the picked properties
const viaUi = await page.evaluate(`(() => { const { store } = window.__pixexls; ${reset}
  document.querySelector('#tl-tween').click();
  const fr = store.frames();
  const mid = fr[1].snap.layers.find((l) => l.id === window.__t54.layerId);
  return { frames: fr.length, x: Math.round(mid.x), fill: mid.fill };
})()`);
const uic = mix(viaUi.fill);
check('زر الانتقال في الواجهة بيمشي بالخصائص المختارة', viaUi.frames === 6 && viaUi.x === 100 && !!uic && uic[0] > 0 && uic[2] > 0, `frames=${viaUi.frames} x=${viaUi.x} fill=${viaUi.fill}`);

const fits = await page.evaluate(() => {
  const p = document.querySelector('.bottom-panel').getBoundingClientRect();
  const s = document.querySelector('.tl-strip').getBoundingClientRect();
  return { overflow: Math.round(s.bottom - p.bottom), vh: innerHeight, stripBottom: Math.round(s.bottom) };
});
check('شريط الإطارات جوّه اللوحة ومش متقطع', fits.overflow <= 1 && fits.stripBottom <= fits.vh, JSON.stringify(fits));
await page.screenshot({ path: '/workspace/pixexls/tests/shots/590-multi-prop.png' });
check('مفيش أخطاء كونسول', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
