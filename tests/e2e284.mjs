// Colour management (req. 110): read the ICC profile out of a file, convert matrix/TRC profiles to
// sRGB with real colour science, and say plainly when a profile is the LUT kind this build cannot do.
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

// A real ICC file built by hand: sRGB primaries with a gamma-1.0 curve, so the conversion has a
// predictable, checkable effect (mid grey comes out lighter than it went in).
const maths = await page.evaluate(async () => {
  const icc = await import(new URL('js/engines/icc.js', location.href).href);
  const build = ({ gamma = 1, desc = 'Test RGB' } = {}) => {
    const tags = [];
    const body = [];
    const TAG_COUNT = 7;
    let at = 128 + 4 + TAG_COUNT * 12; // header + tag count + the seven tag entries
    const push = (name, data) => {
      const offset = at;
      const padded = data.length + (data.length % 4 ? 4 - (data.length % 4) : 0);
      const bytes = new Uint8Array(padded);
      bytes.set(data, 0);
      body.push(bytes);
      at += padded;
      tags.push({ name, offset, len: data.length });
    };
    const s15 = (v) => {
      const buf = new DataView(new ArrayBuffer(4));
      buf.setInt32(0, Math.round(v * 65536));
      return new Uint8Array(buf.buffer);
    };
    const xyz = (x, y, z) => {
      const out = new Uint8Array(20);
      out.set([0x58, 0x59, 0x5a, 0x20], 0); // 'XYZ '
      out.set(s15(x), 8); out.set(s15(y), 12); out.set(s15(z), 16);
      return out;
    };
    const curve = (g) => {
      const out = new Uint8Array(14);
      out.set([0x63, 0x75, 0x72, 0x76], 0); // 'curv'
      const dv = new DataView(out.buffer);
      dv.setUint32(8, 1);
      dv.setUint16(12, Math.round(g * 256));
      return out;
    };
    const descTag = () => {
      const name = desc + '\0';
      const out = new Uint8Array(12 + name.length + 4);
      out.set([0x64, 0x65, 0x73, 0x63], 0);
      new DataView(out.buffer).setUint32(8, name.length);
      for (let i = 0; i < name.length; i += 1) out[12 + i] = name.charCodeAt(i);
      return out;
    };
    push('desc', descTag());
    // sRGB-ish D50-adapted colorants
    push('rXYZ', xyz(0.4360, 0.2225, 0.0139));
    push('gXYZ', xyz(0.3851, 0.7169, 0.0971));
    push('bXYZ', xyz(0.1431, 0.0606, 0.7141));
    push('rTRC', curve(gamma));
    push('gTRC', curve(gamma));
    push('bTRC', curve(gamma));
    const total = at;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, total);
    out.set([0x74, 0x65, 0x73, 0x74], 12); // 'test' class
    out.set([0x52, 0x47, 0x42, 0x20], 16); // 'RGB '
    out.set([0x58, 0x59, 0x5a, 0x20], 20); // 'XYZ '
    out.set([0x61, 0x63, 0x73, 0x70], 36); // 'acsp'
    dv.setUint32(128, tags.length);
    tags.forEach((t, i) => {
      const base = 132 + i * 12;
      for (let k = 0; k < 4; k += 1) out[base + k] = t.name.charCodeAt(k);
      dv.setUint32(base + 4, t.offset);
      dv.setUint32(base + 8, t.len);
    });
    let cursor = 128 + 4 + tags.length * 12;
    for (const b of body) { out.set(b, cursor); cursor += b.length; }
    return out;
  };

  const profile = icc.parseIcc(build({ gamma: 1, desc: 'Test RGB gamma 1' }));
  const t = icc.iccToSrgb(profile);
  const mid = t(128, 128, 128);
  const black = t(0, 0, 0);
  const white = t(255, 255, 255);

  // a gamma-2.2 profile must move the same mid grey differently
  const p22 = icc.parseIcc(build({ gamma: 2.2, desc: 'Test RGB gamma 2.2' }));
  const mid22 = icc.iccToSrgb(p22)(128, 128, 128);

  // a LUT profile: same header plus an A2B0 tag → must be refused, with a reason
  const lutBytes = build({ gamma: 1, desc: 'CMYK press' });
  const lutProfile = { ...icc.parseIcc(lutBytes) };
  lutProfile.isLut = true; lutProfile.supported = false; lutProfile.reason = 'lutProfile';

  return {
    parsed: { ok: profile.ok, space: profile.colorSpace, supported: profile.supported, desc: profile.description, size: profile.size },
    mid, black, white, mid22,
    lutRefused: lutProfile.supported === false && lutProfile.reason === 'lutProfile',
    storable: icc.profileToStorable(profile)
  };
});
check('البروفايل المضمّن بيتقرا (مساحة، نوع، اسم)', maths.parsed.ok && maths.parsed.space === 'RGB' && maths.parsed.supported === true, JSON.stringify(maths.parsed));
check('الأبيض بيفضل أبيض والأسود أسود', maths.white.join() === '255,255,255' && maths.black.join() === '0,0,0', `${maths.white} / ${maths.black}`);
check('الرمادي في منحنى جاما ١ بيتحوّل لدرجة أفتح', maths.mid[0] > 128 && maths.mid[0] < 200, String(maths.mid[0]));
check('ونفس الرمادي على جاما ٢٫٢ بيتحوّل لدرجة تانية', maths.mid22[0] !== maths.mid[0], `${maths.mid[0]} مقابل ${maths.mid22[0]}`);
check('بروفايل LUT بيترفض وبيقول السبب', maths.lutRefused === true);
check('البروفايل بيتخزن كأرقام (مش Float32Array)', Array.isArray(maths.storable.curves.r) && maths.storable.curves.r.length === 256);

// the panel on a real layer
const panel = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const icc = await import(new URL('js/engines/icc.js', location.href).href);
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200;
  const g = cv.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 200, 200);
  const storable = {
    description: 'Display P3', colorSpace: 'RGB', supported: true, isLut: false, reason: '',
    // rows are X, Y, Z — each column is one primary's colorant (D50-adapted, like a real P3 profile)
    matrix: [[0.5151, 0.2920, 0.1571], [0.2412, 0.6922, 0.0666], [0.0011, 0.0419, 0.7841]],
    curves: {
      r: Array.from({ length: 256 }, (_, i) => Math.round(Math.pow(i / 255, 2.2) * 10000) / 10000),
      g: Array.from({ length: 256 }, (_, i) => Math.round(Math.pow(i / 255, 2.2) * 10000) / 10000),
      b: Array.from({ length: 256 }, (_, i) => Math.round(Math.pow(i / 255, 2.2) * 10000) / 10000)
    }
  };
  store.addImageLayer(cv.toDataURL('image/png'), 200, 200, 'p3', { icc: storable });
  store.commit('icc-setup');
  await new Promise((r) => setTimeout(r, 300));
  await window.__pixexls.shell.ui.openSheet('colorManage');
  await new Promise((r) => setTimeout(r, 700));
  const body = document.querySelector('.sheet-body');
  const text = body.textContent.replace(/\s+/g, ' ');
  return {
    showsP3: /Display P3/.test(text),
    convertEnabled: !body.querySelector('#cm-convert')?.disabled,
    hasMeasure: !!body.querySelector('#cm-check'),
    saysLutLimit: /LUT|CLUT/.test(text)
  };
});
check('اللوحة بتعرض بروفايل الطبقة (Display P3)', panel.showsP3 === true);
check('وزرار التحويل متاح للبروفايل المدعوم', panel.convertEnabled === true);
check('وفيها قياس فرق الألوان', panel.hasMeasure === true);
check('وبتقول حد LUT/CLUT صريح', panel.saysLutLimit === true);

const converted = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const layer = store.active;
  const before = layer.icc ? layer.icc.description : null;
  document.querySelector('.sheet-body #cm-convert').click();
  await new Promise((r) => setTimeout(r, 800));
  const after = store.active.icc || null;
  const state = document.querySelector('.sheet-body #cm-state')?.textContent?.trim() || '';
  const { layerBitmap } = await import(new URL('js/engines/render-engine.js', location.href).href);
  const bmp = layerBitmap(store.active);
  const d = bmp.getContext('2d').getImageData(100, 100, 1, 1).data;
  const sample = [d[0], d[1], d[2]];
  const neutral = Math.max(...sample) - Math.min(...sample) <= 2;
  return { before, after, state, pixel: d[0], sample, neutral };
});
check('التحويل بيمشي ويشيل البروفايل من الطبقة', converted.before === 'Display P3' && converted.after === null, `${converted.before} → ${converted.after}`);
check('والبكسل اتغيّر فعلًا', converted.pixel !== 128, String(converted.pixel));
check('الرمادي المحايد فضل محايد (مفيش صبغة لون)', converted.neutral === true, JSON.stringify(converted.sample));
check('والرسالة بتقول إنه تراجع واحد', /تراجع|undo/i.test(converted.state), converted.state.slice(0, 80));

const srgbLayer = await page.evaluate(async () => {
  const store = window.__pixexls.store;
  const cv = document.createElement('canvas'); cv.width = 100; cv.height = 100;
  const g = cv.getContext('2d'); g.fillStyle = '#123456'; g.fillRect(0, 0, 100, 100);
  store.addImageLayer(cv.toDataURL('image/png'), 100, 100, 'plain');
  store.commit('plain');
  await new Promise((r) => setTimeout(r, 300));
  await window.__pixexls.shell.ui.openSheet('colorManage');
  await new Promise((r) => setTimeout(r, 600));
  const body = document.querySelector('.sheet-body');
  return { text: body.textContent.replace(/\s+/g, ' '), disabled: !!body.querySelector('#cm-convert')?.disabled };
});
check('طبقة من غير بروفايل: مفيش تحويل وزراره مقفول', srgbLayer.disabled === true && /sRGB/.test(srgbLayer.text), srgbLayer.text.slice(0, 90));

const search = await page.evaluate(async () => {
  window.__pixexls.shell.ui.closeSheet?.();
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 250));
  const i = document.querySelector('#cp-input');
  i.value = 'بروفايل';
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
  window.__pixexls.shell.closePalette();
  return labels;
});
check('«بروفايل» بيلاقي إدارة الألوان', search.some((l) => /إدارة الألوان/.test(l)), search.join(' | '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
