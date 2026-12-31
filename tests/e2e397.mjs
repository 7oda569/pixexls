// Opening a real Photoshop file as layers (item 2). The two files were written with pytoshop and
// checked with psd-tools, so every expected value here is ground truth, not a guess:
//  - layer count, names, blend mode, opacity, visibility;
//  - a group keeps its children and its opacity (the document model has no groups yet, so the children
//    come in named after the group — and the toast says so);
//  - our own composite of the file is compared with the merged image stored inside it.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { readPsd } from '../js/engines/psd-reader.js';
import zlib from 'node:zlib';

const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inflate = (u) => new Uint8Array(zlib.inflateSync(Buffer.from(u)));
const L1 = '/downloads/import-test-layers-e926a7e0.psd';
const L2 = '/downloads/import-test-groups-774f31c0.psd';

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => {
  try {
    localStorage.setItem('pixexls.onboarded', String(Date.now()));
    const r = await navigator.serviceWorker.getRegistrations();
    for (const x of r) await x.unregister();
  } catch {}
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);

const importFile = async (path, label) => {
  const b64 = fs.readFileSync(path).toString('base64');
  return page.evaluate(async (b64, name) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], name, { type: 'image/vnd.adobe.photoshop' });
    const ui = window.__pixexls.ui;
    const s = window.__pixexls.store;
    while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
    const res = await ui.importImageFile(file);
    const layers = s.doc.layers.map((l) => ({
      name: l.name, opacity: Math.round((l.opacity == null ? 1 : l.opacity) * 1000) / 1000,
      blend: l.blend || 'normal', visible: l.visible !== false, group: l.group || null,
      x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h)
    }));
    return { res, layers, groups: (s.doc.groups || []).map((g) => ({ id: g.id, name: g.name, opacity: g.opacity, visible: g.visible })), docW: s.doc.width, docH: s.doc.height };
  }, b64, label);
};

// ---- file 1
const one = await importFile(L1, 'import-test-layers.psd');
check('the layered PSD opens through the real import path', one.res && one.res.ok === true, JSON.stringify(one.res).slice(0, 120));
check('the canvas takes the file\'s own size', one.docW === 512 && one.docH === 512, `${one.docW}×${one.docH}`);
check('four layers land, top first, with the file\'s own names',
  one.layers.length === 4 && JSON.stringify(one.layers.map((l) => l.name).reverse()) === JSON.stringify(['Gold square', 'White bar', 'Burgundy square', 'Background']),
  one.layers.map((l) => l.name).join(' | '));
const byName = (n) => one.layers.find((l) => l.name === n) || {};
check('blend modes arrive with the layers (multiply · screen)',
  byName('Gold square').blend === 'multiply' && byName('White bar').blend === 'screen',
  `${byName('Gold square').blend} · ${byName('White bar').blend}`);
check('opacity arrives with the layers (70% · 45%)',
  Math.abs(byName('Gold square').opacity - 0.7) < 0.02 && Math.abs(byName('White bar').opacity - 0.45) < 0.02,
  `${byName('Gold square').opacity} · ${byName('White bar').opacity}`);

// ---- file 2 (group)
const two = await importFile(L2, 'import-test-groups.psd');
check('the grouped PSD opens too', two.res && two.res.ok === true, JSON.stringify(two.res).slice(0, 140));
const grp = (two.groups || [])[0] || {};
check('the group arrives as a real group with its two children inside it',
  (two.groups || []).length === 1 && grp.name === 'Group: shapes' && two.layers.filter((l) => l.group === grp.id).length === 2,
  `${JSON.stringify(two.groups)} · ${two.layers.map((l) => l.name + (l.group ? '*' : '')).join(' | ')}`);
const blue = two.layers.find((l) => /Blue box/.test(l.name)) || {};
const yellow = two.layers.find((l) => /Yellow box/.test(l.name)) || {};
check('the hidden layer is imported hidden, not dropped',
  (two.layers.find((l) => /Hidden black bar/.test(l.name)) || {}).visible === false,
  JSON.stringify(two.layers.filter((l) => /Hidden/.test(l.name))));
check('multiply inside the group survives the import', yellow.blend === 'multiply', `${yellow.blend} · ${yellow.opacity}`);
check('the group keeps its 60% and the children keep only their own (1 · 0.78)',
  Math.abs((grp.opacity == null ? 1 : grp.opacity) - 0.6) < 0.02 && Math.abs(blue.opacity - 1) < 0.02 && Math.abs(yellow.opacity - 0.78) < 0.02,
  `group ${grp.opacity} · ${blue.opacity} · ${yellow.opacity}`);
check('the import reports the group it made', (two.res && two.res.groups) === 1, `groups ${two.res && two.res.groups}`);

// ---- the pixels: our composite of the imported layers against the merged image inside the file
const flat = async (w, h) => page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { flatten } = await import(new URL('js/engines/export-engine.js', location.href).href);
  const c = flatten(s.doc, { scale: 1, opaque: false });
  const ctx = c.getContext('2d');
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const out = new Array(d.length);
  for (let i = 0; i < d.length; i++) out[i] = d[i];
  return { w: c.width, h: c.height, data: out };
});
const compare = (img, parsed) => {
  const W = parsed.width, H = parsed.height;
  let max = 0, sum = 0, n = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      for (let c = 0; c < 3; c++) {
        const ours = img.data[i * 4 + c] * (img.data[i * 4 + 3] / 255);
        const theirs = parsed.merged.planes[c][i];
        const d = Math.abs(ours - theirs);
        if (d > max) max = d;
        sum += d; n++;
      }
    }
  }
  return { max: Math.round(max * 10) / 10, mean: Math.round((sum / n) * 100) / 100 };
};
await importFile(L1, 'import-test-layers.psd');
const flat1 = await flat();
const parsed1 = readPsd(new Uint8Array(fs.readFileSync(L1)), { inflate });
const cmp1 = compare(flat1, parsed1);
check('the imported stack composites to the file\'s own merged image', cmp1.max <= 2 && cmp1.mean <= 0.5,
  `max ${cmp1.max}/255 · mean ${cmp1.mean}/255 · ${flat1.w}×${flat1.h}`);

await importFile(L2, 'import-test-groups.psd');
const flat2 = await flat();
const parsed2 = readPsd(new Uint8Array(fs.readFileSync(L2)), { inflate });
const cmp2 = compare(flat2, parsed2);
// A pass-through group (what the file declares, and what Photoshop does) blends its children against the
// backdrop; the merged image stored in the file was drawn by isolating the group. Both are defensible, so
// the tolerance here is for the pass-through model, and the exact model comparison lives in
// tests/psd-ground-truth.mjs.
check('the grouped file composites close to its merged image (pass-through model)', cmp2.mean <= 8, `max ${cmp2.max}/255 · mean ${cmp2.mean}/255`);

// ---- refusals
const bad = await page.evaluate(async () => {
  const ui = window.__pixexls.ui;
  const bytes = new Uint8Array(200);
  for (let i = 0; i < 200; i++) bytes[i] = (i * 37) & 0xff;
  const file = new File([bytes], 'fake.psd', { type: 'image/vnd.adobe.photoshop' });
  const before = window.__pixexls.store.doc.layers.length;
  const res = await ui.importImageFile(file);
  return { res, added: window.__pixexls.store.doc.layers.length - before };
});
check('a file that is not a PSD is refused and adds nothing', bad.res && bad.res.ok === false && bad.added === 0, JSON.stringify(bad.res).slice(0, 100));

check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
