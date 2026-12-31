// Every export button in the panel makes a promise, and each promise is checked here by reading the
// bytes that come out — not by looking at the button. A WebP that is really a PNG, or a "print PDF"
// that is still DeviceRGB, would look identical in the interface.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

const out = await p.evaluate(async () => {
  const ex = await import('./js/engines/export-engine.js');
  const st = window.__pixexls.store;
  const doc = {
    width: 800, height: 600, name: 'probe', layers: [
      { id: 'a', type: 'shape', x: 40, y: 40, w: 300, h: 200, fill: '#e23', visible: true, name: 'شكل' },
      { id: 'b', type: 'text', x: 60, y: 300, w: 600, h: 80, size: 48, color: '#111', text: 'مرحبا بيك', visible: true, name: 'نص' }
    ]
  };
  const bytesOf = async (res) => new Uint8Array(await (res.blob || res).arrayBuffer());
  const timed = async (fn) => { const t0 = performance.now(); const v = await fn(); return { ms: Math.round(performance.now() - t0), v }; };

  const png = await timed(() => ex.exportImage(doc, 'png').then(bytesOf));
  const jpg = await timed(() => ex.exportImage(doc, 'jpeg', 0.92).then(bytesOf));
  const webp = await timed(() => ex.exportImage(doc, 'webp', 0.92).then(bytesOf));
  const svg = await timed(() => ex.exportSvg(doc).then(bytesOf));
  const pdf = await timed(() => ex.exportPdf(doc).then(bytesOf));
  const cmyk = await timed(() => ex.exportPdf(doc, 0.92, { cmyk: true }).then(bytesOf));
  const vtext = await timed(() => ex.exportVectorPdf(doc, 0.92, {}).then(bytesOf));
  // The vector-text PDF loads the font and the shaper on first use, so the cold number and the warm
  // number are different things and both get reported.
  const vtextWarm = await timed(() => ex.exportVectorPdf(doc, 0.92, {}).then(bytesOf));
  const psd = await timed(() => ex.exportPsd(doc).then(bytesOf));

  const ascii = (u8) => [...u8.slice(0, 16)].map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('');
  const latin = (u8) => new TextDecoder('latin1').decode(u8);

  // A phone photo: 4000×3000, the size a camera actually produces.
  const c = document.createElement('canvas');
  c.width = 4000; c.height = 3000;
  const cx = c.getContext('2d');
  const g = cx.createLinearGradient(0, 0, 4000, 3000);
  g.addColorStop(0, '#123'); g.addColorStop(1, '#fa0');
  cx.fillStyle = g; cx.fillRect(0, 0, 4000, 3000);
  const big = c.toDataURL('image/jpeg', 0.85);
  const addT = await timed(async () => { const l = st.addImageLayer(big, 4000, 3000, 'صورة كبيرة'); await new Promise((r) => requestAnimationFrame(r)); return l; });
  const layer = addT.v;

  return {
    magic: { png: ascii(png.v), jpg: [...jpg.v.slice(0, 3)], webp: ascii(webp.v), svg: ascii(svg.v), pdf: ascii(pdf.v), psd: ascii(psd.v) },
    sizes: { png: png.v.length, jpg: jpg.v.length, webp: webp.v.length, svg: svg.v.length, pdf: pdf.v.length, cmyk: cmyk.v.length, vtext: vtext.v.length, psd: psd.v.length },
    times: { png: png.ms, jpg: jpg.ms, webp: webp.ms, svg: svg.ms, pdf: pdf.ms, cmyk: cmyk.ms, vtext: vtext.ms, vtextWarm: vtextWarm.ms, psd: psd.ms },
    cmykIsCmyk: latin(cmyk.v).includes('DeviceCMYK') && !latin(cmyk.v).includes('DeviceRGB'),
    vectorHasFont: /\/FontFile[23]?/.test(latin(vtext.v)) && /\/BaseFont\s*\/[A-Za-z0-9+\-]*Amiri/.test(latin(vtext.v)),
    vectorHasText: (latin(vtext.v).match(/Tj|TJ/g) || []).length >= 5,
    bigImage: { addMs: addT.ms, w: layer && layer.w, h: layer && layer.h, docW: st.doc.width, docH: st.doc.height }
  };
});

check('PNG is a PNG', out.magic.png.startsWith('.PNG'), out.magic.png);
check('JPEG starts with the JPEG marker', out.magic.jpg.join(',') === '255,216,255', out.magic.jpg.join(','));
check('WebP is a real WebP (RIFF/WEBP), not a PNG with a new name', out.magic.webp.startsWith('RIFF') && out.magic.webp.includes('WEBP'), out.magic.webp);
check('SVG is SVG', out.magic.svg.includes('svg') || out.magic.svg.startsWith('<?xml'), out.magic.svg);
check('PDF is a PDF', out.magic.pdf.startsWith('%PDF'), out.magic.pdf);
check('PSD is a PSD', out.magic.psd.startsWith('8BPS'), out.magic.psd);
check('the print PDF really is DeviceCMYK, and not still RGB', out.cmykIsCmyk, `${out.sizes.cmyk} bytes`);
check('the vector-text PDF embeds the Amiri font', out.vectorHasFont, `${out.sizes.vtext} bytes`);
check('the vector-text PDF carries real text operators', out.vectorHasText);
check('WebP is smaller than PNG at the same content', out.sizes.webp < out.sizes.png, `webp ${out.sizes.webp} · png ${out.sizes.png}`);
const warmOnly = Object.entries(out.times).filter(([k]) => k !== 'vtext');
check('every format comes out in under a second once its pieces are loaded', warmOnly.every(([, ms]) => ms < 1000), warmOnly.map(([k, v]) => `${k} ${v}ms`).join(' · '));
check('the vector-text PDF is slow on first use and fast after — and that is stated, not hidden', out.times.vtext > out.times.vtextWarm && out.times.vtextWarm < 900, `cold ${out.times.vtext}ms · warm ${out.times.vtextWarm}ms`);
check('a 4000×3000 photo lands in the document fitted, quickly', out.bigImage.addMs < 400 && out.bigImage.w === st_width(out), `add ${out.bigImage.addMs}ms · layer ${out.bigImage.w}×${out.bigImage.h}`);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

function st_width(o) { return o.bigImage.docW; }

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
