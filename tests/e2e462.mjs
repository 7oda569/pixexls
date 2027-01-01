// A small picture on a big artboard should cost a small rectangle, not a whole artboard. This writes a
// PSD, reads it back, and checks three things: the layer's rectangle in the file is its own box, the
// merged picture in the file matches a fresh composite of its layers (nothing lost or shifted), and a
// 200×200 picture on 1080² comes out far smaller than the same picture filling the artboard.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

const out = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(500);
  const store = window.__pixexls.store;
  // Resolved against the page itself, so the same test runs on the local server and on the published
  // site (which serves the app from a subfolder, not from the domain root).
  const base = new URL('.', location.href).href;
  const { exportPsd } = await import(`${base}js/engines/export-engine.js`);
  const { readPsd, compositePsd, compareWithMerged } = await import(`${base}js/engines/psd-reader.js`);

  const paint = (size) => {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const x = c.getContext('2d');
    for (let i = 0; i < size; i += 12) { x.fillStyle = `hsl(${(i * 3) % 360},70%,50%)`; x.fillRect(0, i, size, 12); }
    x.fillStyle = '#000'; x.fillRect(0, 0, size / 2, size / 2);
    return c.toDataURL('image/png');
  };

  // 1) a 200×200 picture dropped on a 1080² artboard
  const small = store.addImageLayer(paint(200), 200, 200, 'صغيرة');
  small.x = 100; small.y = 120;
  store.commit('setup', { coalesce: false }); await w(700);
  const smallBlob = (await exportPsd(store.doc, { compressed: false })).blob;
  const smallBytes = smallBlob.size;
  const parsed = readPsd(await smallBlob.arrayBuffer());
  const entries = parsed.layers.filter((z) => z.kind === 'layer').map((z) => z.rec);
  const rec = entries.find((r) => r.name === 'صغيرة') || entries[0];
  const inside = compareWithMerged(parsed, compositePsd(parsed));
  const smallRect = { w: rec.width, h: rec.height, left: rec.rect.left, top: rec.rect.top, artW: parsed.width, artH: parsed.height };

  // 2) four small pictures on the artboard against four that fill it — the same number of layers and
  // the same kind of content, so the only difference is the rectangle each layer occupies.
  const four = async (size, at) => {
    const doc = { ...store.doc, layers: store.doc.layers.filter((l) => l.id !== small.id) };
    const extra = [];
    for (let i = 0; i < 4; i += 1) {
      const l = { ...small, id: `probe-${size}-${i}`, x: at(i), y: at(i), w: size, h: size, name: `طبقة ${i}`, ops: [{ type: 'image', src: paint(size), x: 0, y: 0, w: size, h: size }] };
      delete l.canvas;
      extra.push(l);
    }
    const d2 = { ...doc, layers: [...doc.layers, ...extra] };
    return (await exportPsd(d2, { compressed: false })).blob.size;
  };
  const fullBytes = await four(1080, () => 0);
  const smallFour = await four(300, (i) => 60 + i * 200);
  return { smallRect, smallBytes, smallFour, fullBytes, inside, layersInFile: entries.length };
});

check('1 · مستطيل الطبقة في الملف هو صندوقها مش اللوحة', out.smallRect.w <= 210 && out.smallRect.h <= 210 && out.smallRect.w > 0, JSON.stringify(out.smallRect));
check('2 · والمكان محفوظ (١٠٠، ١٢٠)', Math.abs(out.smallRect.left - 100) <= 1 && Math.abs(out.smallRect.top - 120) <= 1, `left ${out.smallRect.left} · top ${out.smallRect.top}`);
check('3 · الصورة المدموجة في الملف مطابقة لإعادة تركيب طبقاته', out.inside && (out.inside.ok !== false), JSON.stringify(out.inside).slice(0, 140));
check('3b · الفرق بين الصورة المدموجة وإعادة التركيب صغير ومقيس', out.inside && out.inside.mean <= 6, `متوسط ${out.inside && out.inside.mean} مستوى من ٢٥٥`);
check('4 · أربع صور صغيرة بتعمل ملف أصغر بكتير من أربع صور بمقاس اللوحة', out.smallFour < out.fullBytes * 0.6, `${Math.round(out.smallFour / 1024)}KB مقابل ${Math.round(out.fullBytes / 1024)}KB`);
check('5 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
