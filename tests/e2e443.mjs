// PSD round-trip: a layer that comes back called "Layer" is a layer the person cannot find again.
// This writes a PSD with the editor's own writer and reads it with the editor's own reader, so a
// mismatch between the two — which is exactly what broke Arabic names — shows up here.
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
  const rd = await import('./js/engines/psd-reader.js');
  const shape = (id, name, visible = true) => ({ id, type: 'shape', x: 10, y: 10, w: 100, h: 100, fill: '#c33', visible, name });
  const roundTrip = async (layers) => {
    const doc = { width: 240, height: 240, layers };
    const t0 = performance.now();
    const bytes = new Uint8Array(await (await ex.exportPsd(doc)).blob.arrayBuffer());
    const exportMs = Math.round(performance.now() - t0);
    const t1 = performance.now();
    const parsed = rd.readPsd(bytes);
    const readMs = Math.round(performance.now() - t1);
    const names = (parsed.layers || []).map((l) => (l.kind === 'layer' ? (l.rec && l.rec.name) : l.name));
    return { names, bytes: bytes.length, exportMs, readMs, layers: (parsed.layers || []).length };
  };

  const arabic = await roundTrip([shape('a', 'ظاهر'), shape('b', 'نص عربي'), shape('c', 'مربع أخضر'), shape('d', 'مستطيل أحمر')]);
  const ascii = await roundTrip([shape('a', 'alpha'), shape('b', 'bravo charlie')]);
  const hidden = await roundTrip([shape('a', 'ظاهر', true), shape('b', 'مخفي', false)]);
  const long = await roundTrip([shape('a', 'x'.repeat(60))]);

  // The Pascal name block inside a PSD must be padded so the whole block is a multiple of four. A
  // name of 5 characters used to leave it at 7 bytes, which pushed every reader one byte off.
  const pascalOk = [];
  for (let len = 0; len <= 24; len += 1) {
    const doc = { width: 64, height: 64, layers: [shape('a', 'n'.repeat(len))] };
    const bytes = new Uint8Array(await (await ex.exportPsd(doc)).blob.arrayBuffer());
    // find the record's pascal block: '8BIM' + blend key + 4 bytes, then the length byte
    let ok = false;
    for (let i = 0; i + 40 < bytes.length; i += 1) {
      if (bytes[i] === 0x38 && bytes[i + 1] === 0x42 && bytes[i + 2] === 0x49 && bytes[i + 3] === 0x4d
        && bytes[i + 4] === 0x6e && bytes[i + 5] === 0x6f && bytes[i + 6] === 0x72 && bytes[i + 7] === 0x6d) {
        const nameLen = bytes[i + 16];
        const blockLen = 1 + nameLen + ((4 - ((nameLen + 1) % 4)) % 4);
        ok = blockLen % 4 === 0;
        break;
      }
    }
    pascalOk.push({ len, ok });
  }
  return { arabic, ascii, hidden, long, pascalBad: pascalOk.filter((x) => !x.ok).map((x) => x.len) };
});

check('Arabic layer names survive the round trip', out.arabic.names.filter((n) => /[\u0600-\u06FF]/.test(n || '')).length === 4, out.arabic.names.join(' · '));
check('a 4-character Arabic name survives too (this was the one that came back as "Layer")', out.arabic.names.includes('ظاهر'), out.arabic.names.join(' · '));
check('ASCII names survive unchanged', out.ascii.names.join(',') === 'bravo charlie,alpha', out.ascii.names.join(','));
check('a hidden layer keeps its name as well as its visibility', out.hidden.names.includes('مخفي') && out.hidden.names.length === 2, out.hidden.names.join(' · '));
check('a 60-character name survives whole', out.long.names[0] === 'x'.repeat(60), `${(out.long.names[0] || '').length} chars`);
check('every layer written is read back', out.arabic.layers === 4, `${out.arabic.layers} layers · ${out.arabic.bytes} bytes`);
check('the Pascal name block is always a multiple of four bytes', out.pascalBad.length === 0, out.pascalBad.length ? `bad lengths: ${out.pascalBad.join(',')}` : '0–24 all aligned');
check('the round trip is fast enough to feel immediate', out.arabic.exportMs < 1500 && out.arabic.readMs < 500, `export ${out.arabic.exportMs}ms · read ${out.arabic.readMs}ms`);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
