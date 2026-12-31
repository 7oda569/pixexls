// PSD import against real files with known contents (written with pytoshop, checked with psd-tools).
// Node only: the parser is pure, so the numbers here are the parser's numbers with no browser in
// between. Every assertion is ground truth the file was built to contain.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { readPsd, compositePsd, compareWithMerged, layerToRgba } from '../js/engines/psd-reader.js';

const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const inflate = (u) => new Uint8Array(zlib.inflateSync(Buffer.from(u)));
const read = (path) => readPsd(new Uint8Array(fs.readFileSync(path)), { inflate });
const names = (nodes) => nodes.map((n) => (n.kind === 'group' ? `[${n.name}]` : n.rec.name));
const inkBounds = (rec) => {
  const rgba = layerToRgba(rec);
  let l = 1e9, t = 1e9, r = -1, b = -1;
  for (let y = 0; y < rec.height; y++) {
    for (let x = 0; x < rec.width; x++) {
      if (rgba[(y * rec.width + x) * 4 + 3] < 8) continue;
      if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
    }
  }
  return r < 0 ? null : { left: rec.rect.left + l, top: rec.rect.top + t, right: rec.rect.left + r + 1, bottom: rec.rect.top + b + 1 };
};

const L1 = '/downloads/import-test-layers-e926a7e0.psd';
const L2 = '/downloads/import-test-groups-774f31c0.psd';

// ---- file 1: four plain layers, screen and multiply at layer level
const a = read(L1);
check('the layered file opens as a PSD', a.ok === true, a.ok ? `${a.width}×${a.height}` : a.reason);
check('it has exactly 4 layers, top first, names letter-perfect',
  JSON.stringify(names(a.layers)) === JSON.stringify(['Gold square', 'White bar', 'Burgundy square', 'Background']),
  JSON.stringify(names(a.layers)));
const [gold, white, burgundy, bg] = a.layers.map((n) => n.rec);
check('blend modes match the file (multiply · screen · normal · normal)',
  gold.blend === 'multiply' && white.blend === 'screen' && burgundy.blend === 'normal' && bg.blend === 'normal',
  [gold.blend, white.blend, burgundy.blend, bg.blend].join(' · '));
check('opacity matches the file (70% · 45% · 100% · 100%)',
  Math.abs(gold.opacity - 0.7) < 0.01 && Math.abs(white.opacity - 0.45) < 0.01 && burgundy.opacity === 1 && bg.opacity === 1,
  [gold.opacity, white.opacity, burgundy.opacity, bg.opacity].join(' · '));
check('every layer is visible', a.layers.every((n) => n.rec.visible));
// The file stores canvas-sized layers; the ink is where the shapes are, and that is what has to match.
const b1 = inkBounds(burgundy), b2 = inkBounds(gold), b3 = inkBounds(white);
check('the burgundy square\'s ink sits at (100,100)-(300,300)', b1 && b1.left === 100 && b1.top === 100 && b1.right === 300 && b1.bottom === 300, JSON.stringify(b1));
check('the gold square\'s ink sits at (220,180)-(420,380)', b2 && b2.left === 220 && b2.top === 180 && b2.right === 420 && b2.bottom === 380, JSON.stringify(b2));
check('the white bar\'s ink sits at (40,60)-(470,110)', b3 && b3.left === 40 && b3.top === 60 && b3.right === 470 && b3.bottom === 110, JSON.stringify(b3));
const cmp1 = compareWithMerged(a, compositePsd(a));
check('our composite matches the merged image stored in the file', cmp1 && cmp1.max <= 1 && cmp1.mean <= 0.2,
  cmp1 ? `max ${cmp1.max}/255 · mean ${cmp1.mean}/255 · per channel ${cmp1.maxPerChannel.join('/')}` : 'no merged image');

// ---- file 2: a group with opacity and pass-through, a hidden layer, multiply inside the group
const b = read(L2);
check('the grouped file opens as a PSD', b.ok === true, b.ok ? `${b.width}×${b.height}` : b.reason);
check('it has 4 top-level nodes, the group kept as a group',
  JSON.stringify(names(b.layers)) === JSON.stringify(['Purple corner', 'Hidden black bar', '[Group: shapes]', 'Background']),
  JSON.stringify(names(b.layers)));
const group = b.layers.find((n) => n.kind === 'group');
check('the group holds exactly its two children, in order',
  group && JSON.stringify(names(group.children)) === JSON.stringify(['Blue box', 'Yellow box']),
  group ? JSON.stringify(names(group.children)) : 'no group');
check('the group keeps its 60% opacity and pass-through',
  group && Math.abs(group.opacity - 0.6) < 0.01 && group.passThrough === true,
  group ? `${group.opacity} · passThrough ${group.passThrough}` : 'no group');
const hidden = b.layers.find((n) => n.kind === 'layer' && n.rec.name === 'Hidden black bar');
check('the hidden layer is read as hidden, not dropped', hidden && hidden.rec.visible === false);
const yellow = group && group.children.find((n) => n.rec.name === 'Yellow box');
check('the multiply inside the group survives', yellow && yellow.rec.blend === 'multiply' && Math.abs(yellow.rec.opacity - 0.8) < 0.02,
  yellow ? `${yellow.rec.blend} ${yellow.rec.opacity}` : 'missing');
// A pass-through group (what the file declares) and an isolated group are two different, both defensible
// models. Photoshop does pass-through; the tool that wrote this file's merged image isolated the group.
// Compare both and say which one the stored merged image was drawn with — do not pick silently.
const cmpPass = compareWithMerged(b, compositePsd(b, { isolateGroups: false }));
const cmpIso = compareWithMerged(b, compositePsd(b, { isolateGroups: true }));
const best = cmpPass.mean <= cmpIso.mean ? { model: 'pass-through', cmp: cmpPass } : { model: 'isolated', cmp: cmpIso };
check('our composite of the grouped file is close to the merged image', best.cmp.mean <= 1,
  `${best.model} matches best · max ${best.cmp.max}/255 · mean ${best.cmp.mean}/255 · per channel ${best.cmp.maxPerChannel.join('/')} (pass-through mean ${cmpPass.mean} · isolated mean ${cmpIso.mean})`);

// ---- refusals: a file that only looks like a PSD must say so, never open as blank
const notPsd = new Uint8Array(64);
check('a file that is not a PSD is refused by name', readPsd(notPsd).reason === 'notPsd');
const deep = new Uint8Array(fs.readFileSync(L1));
deep[23] = 16; // depth = 16 bits
check('a 16-bit PSD is refused by name, not read as mud', readPsd(deep, { inflate }).reason === 'psdDepth', readPsd(deep, { inflate }).reason);
const cmyk = new Uint8Array(fs.readFileSync(L1));
cmyk[25] = 4; // colour mode = CMYK
check('a CMYK PSD is refused by name', readPsd(cmyk, { inflate }).reason === 'psdColorMode', readPsd(cmyk, { inflate }).reason);

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
process.exit(passed === results.length ? 0 : 1);
