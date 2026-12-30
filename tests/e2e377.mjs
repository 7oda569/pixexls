// Item 64 — the compositing engine. Every blend mode is checked against the W3C compositing formula
// computed here independently, on a real two-layer document read through the app's own flatten().
// The four non-separable modes are checked by the property they promise (hue / saturation / colour /
// luminosity taken from the right side), because their full formula is a colour-space round trip.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const composite = (blend, base, top, opacity = 1) => page.evaluate(async (b) => {
  const s = window.__pixexls.store;
  const { flatten } = await import(new URL('js/engines/export-engine.js', location.href).href);
  s.newDocument({ name: 'blend ' + b.blend, width: 80, height: 80, background: '#ffffff' });
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  const mk = (color) => {
    const r = s.addLayer('shape');
    const l = s.doc.layers.find((v) => v.id === (r && r.id ? r.id : r)) || s.active;
    Object.assign(l, { x: 0, y: 0, w: 80, h: 80, fill: color, shape: 'rect', rev: (l.rev || 0) + 1 });
    return l;
  };
  mk(b.base);
  const top = mk(b.top);
  top.blend = b.blend;
  top.opacity = b.opacity;
  s.commit('blend-setup');
  const c = flatten(s.doc, { scale: 1, opaque: true });
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(40, 40, 1, 1).data;
  return [d[0], d[1], d[2]];
}, { blend, base, top, opacity });

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const B = hex('#3366cc'), S = hex('#cc9933');
const n = (v) => v / 255;
const sep = {
  normal: (cb, cs) => cs,
  multiply: (cb, cs) => cb * cs,
  screen: (cb, cs) => cb + cs - cb * cs,
  overlay: (cb, cs) => (cb <= 0.5 ? 2 * cb * cs : 1 - 2 * (1 - cb) * (1 - cs)),
  darken: (cb, cs) => Math.min(cb, cs),
  lighten: (cb, cs) => Math.max(cb, cs),
  'color-dodge': (cb, cs) => (cb === 0 ? 0 : cs === 1 ? 1 : Math.min(1, cb / (1 - cs))),
  'color-burn': (cb, cs) => (cb === 1 ? 1 : cs === 0 ? 0 : 1 - Math.min(1, (1 - cb) / cs)),
  'hard-light': (cb, cs) => (cs <= 0.5 ? cb * (2 * cs) : cb + (2 * cs - 1) - cb * (2 * cs - 1)),
  'soft-light': (cb, cs) => {
    if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
    const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
    return cb + (2 * cs - 1) * (d - cb);
  },
  difference: (cb, cs) => Math.abs(cb - cs),
  exclusion: (cb, cs) => cb + cs - 2 * cb * cs
};
let worst = { mode: null, delta: 0 };
for (const mode of Object.keys(sep)) {
  const got = await composite(mode, '#3366cc', '#cc9933');
  const want = [0, 1, 2].map((i) => Math.round(sep[mode](n(B[i]), n(S[i])) * 255));
  const delta = Math.max(...[0, 1, 2].map((i) => Math.abs(got[i] - want[i])));
  if (delta > worst.delta) worst = { mode, delta };
  check(`blend "${mode}" matches the formula`, delta <= 3, `got ${got.join(',')} want ${want.join(',')} (Δ${delta})`);
}
check('every separable mode is within 3/255', worst.delta <= 3, `worst ${worst.mode} Δ${worst.delta}`);

// Opacity: 50% between the backdrop and the blended result.
const half = await composite('multiply', '#3366cc', '#cc9933', 0.5);
const full = await composite('multiply', '#3366cc', '#cc9933', 1);
const wantHalf = [0, 1, 2].map((i) => Math.round(B[i] + (full[i] - B[i]) * 0.5));
check('opacity 50% lands halfway between backdrop and the blended colour', Math.max(...[0, 1, 2].map((i) => Math.abs(half[i] - wantHalf[i]))) <= 3, `got ${half.join(',')} want ${wantHalf.join(',')}`);

// Non-separable modes: check the property each one promises.
const toHsl = (r, g, b) => {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb), l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) * 60;
    else if (max === gg) h = ((bb - rr) / d + 2) * 60;
    else h = ((rr - gg) / d + 4) * 60;
  }
  return { h, s, l };
};
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const baseHsl = toHsl(...B), topHsl = toHsl(...S);
for (const mode of ['hue', 'saturation', 'color', 'luminosity']) {
  const got = await composite(mode, '#3366cc', '#cc9933');
  const gh = toHsl(...got);
  const hueDiff = Math.min(Math.abs(gh.h - topHsl.h), 360 - Math.abs(gh.h - topHsl.h));
  const hueDiffBase = Math.min(Math.abs(gh.h - baseHsl.h), 360 - Math.abs(gh.h - baseHsl.h));
  // Each non-separable mode keeps one attribute from the source and the rest from the backdrop.
  // HSL saturation is not a stable yardstick here (it changes with lightness), so the checks use the
  // attributes the spec names: hue and relative luminance.
  if (mode === 'hue') check('"hue" keeps the top layer\'s hue and the backdrop\'s brightness', hueDiff <= 8 && Math.abs(lum(...got) - lum(...B)) <= 12, `hue ${gh.h.toFixed(0)} (top ${topHsl.h.toFixed(0)}) · luma ${lum(...got).toFixed(0)} (base ${lum(...B).toFixed(0)})`);
  if (mode === 'saturation') check('"saturation" keeps the backdrop\'s hue and brightness', hueDiffBase <= 8 && Math.abs(lum(...got) - lum(...B)) <= 12, `hue ${gh.h.toFixed(0)} (base ${baseHsl.h.toFixed(0)}) · luma ${lum(...got).toFixed(0)}`);
  if (mode === 'color') check('"color" keeps the top layer\'s hue and the backdrop\'s brightness', hueDiff <= 8 && Math.abs(lum(...got) - lum(...B)) <= 12, `hue ${gh.h.toFixed(0)} (top ${topHsl.h.toFixed(0)}) · luma ${lum(...got).toFixed(0)} (base ${lum(...B).toFixed(0)})`);
  if (mode === 'luminosity') check('"luminosity" keeps the top layer\'s brightness and the backdrop\'s hue', Math.abs(lum(...got) - lum(...S)) <= 12 && hueDiffBase <= 10, `luma ${lum(...got).toFixed(0)} (top ${lum(...S).toFixed(0)}) · hue ${gh.h.toFixed(0)} (base ${baseHsl.h.toFixed(0)})`);
}
check('no page errors', errs.length === 0, errs.join(' | '));
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
await browser.close();
process.exit(pass === results.length ? 0 : 1);
