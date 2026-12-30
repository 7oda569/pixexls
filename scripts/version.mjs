// One version, one source. `js/core/status.js` is the only place a human types a release number:
// the About sheet reads it, and the build copies it into sw.js here. Two hand-edited files drifted
// twice (0.147.97 vs 0.148.42, then 0.148.45 vs 0.148.47 on the published site), so from now on the
// build writes the worker's copy and refuses to finish if the two ever disagree.
// `node scripts/version.mjs --check <base>` compares the two files as published.
import { readFileSync, writeFileSync } from 'node:fs';

const STATUS = 'js/core/status.js';
const SW = 'sw.js';

export function readAppVersion() {
  const src = readFileSync(STATUS, 'utf8');
  const m = src.match(/VERSION\s*=\s*'([0-9][^']*)'/);
  if (!m) throw new Error(`no VERSION in ${STATUS}`);
  return m[1];
}

const args = process.argv.slice(2);
if (args[0] === '--check') {
  const base = (args[1] || 'https://7oda569.github.io/pixexls').replace(/\/$/, '');
  const get = async (p) => (await fetch(`${base}/${p}`, { cache: 'no-cache' })).text();
  const appV = ((await get(STATUS)).match(/VERSION\s*=\s*'([^']+)'/) || [])[1];
  const swV = ((await get(SW)).match(/VERSION\s*=\s*'pixexls-([^']+)'/) || [])[1];
  const ok = !!appV && appV === swV;
  console.log(`${ok ? 'PASS' : 'FAIL'}  the published version is one number — status.js ${appV || '?'} · sw.js ${swV || '?'}`);
  process.exit(ok ? 0 : 1);
}

const appV = readAppVersion();
const sw = readFileSync(SW, 'utf8');
const next = sw.replace(/const VERSION = 'pixexls-[^']*';/, `const VERSION = 'pixexls-${appV}';`);
if (next === sw && !sw.includes(`'pixexls-${appV}'`)) throw new Error('sw.js has no VERSION line to write');
writeFileSync(SW, next);
console.log(`version: ${appV} — written into sw.js from js/core/status.js`);
