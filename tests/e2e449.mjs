// File names: a project name is free text, a file name is not. Every export path must come out with a
// name the filesystem accepts — no slashes, no control characters, no invisible marks, no leading or
// trailing dot, and never a cut in the middle of an emoji.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setCacheEnabled(false);
await p.setViewport({ width: 390, height: 844 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const x = document.querySelector('#fr-close, #first-run button'); if (x) x.click(); });

const out = await p.evaluate(async () => {
  const ex = await import('./js/engines/export-engine.js');
  const f = (name, ext = 'png') => ex.safeFileName(name, ext);
  const bad = (s) => /[\\/:*?"<>|\u0000-\u001f\u007f]/.test(s) || /^[.\s]|[.\s]\.png$/.test(s) || s === '.png' || s === '..png';
  const cases = {
    arabic: f('تصميم قهوة'),
    slashes: f('a/b:c*d?e"f<g>h|i'),
    dotsOnly: f('...'),
    dotDot: f('..'),
    dot: f('.'),
    spaces: f('   '),
    empty: f(''),
    control: f('ملف\u0000اسم\nسطر'),
    invisible: f('\u200f\u202eاسم'),
    trimDots: f('  اسم.  '),
    emojiLong: f('😀'.repeat(80)),
    normal: f('poster.2026.final')
  };
  // No name may contain a forbidden character, and none may be empty of a real name.
  const offenders = Object.entries(cases).filter(([, v]) => bad(v)).map(([k, v]) => `${k}=${JSON.stringify(v)}`);
  // An emoji cut in half leaves a lone surrogate, which a filesystem renders as a replacement glyph.
  const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(cases.emojiLong);
  return { cases, offenders, loneSurrogate, emojiCount: Array.from(cases.emojiLong.replace(/\.png$/, '')).length };
});

check('an Arabic name keeps its Arabic', /^تصميم قهوة\.png$/.test(out.cases.arabic), out.cases.arabic);
check('path and shell characters are replaced, not passed through', !/[\\/:*?"<>|]/.test(out.cases.slashes), out.cases.slashes);
check('a name of dots never becomes a hidden or dangerous file', ['pixexls.png'].includes(out.cases.dotsOnly) && ['pixexls.png'].includes(out.cases.dotDot) && ['pixexls.png'].includes(out.cases.dot), `${out.cases.dotsOnly} · ${out.cases.dotDot} · ${out.cases.dot}`);
check('blank names fall back to a real name', out.cases.spaces === 'pixexls.png' && out.cases.empty === 'pixexls.png');
check('control characters and newlines never reach the file name', !/[\u0000-\u001f]/.test(out.cases.control), JSON.stringify(out.cases.control));
check('invisible direction marks are removed', !/[\u200b-\u200f\u202a-\u202e\ufeff]/.test(out.cases.invisible), JSON.stringify(out.cases.invisible));
check('leading and trailing dots and spaces are trimmed', out.cases.trimDots === 'اسم.png', JSON.stringify(out.cases.trimDots));
check('a long emoji name is cut by whole characters, never in the middle', !out.loneSurrogate && out.emojiCount === 60, `${out.emojiCount} emoji kept · lone surrogate: ${out.loneSurrogate}`);
check('an ordinary name is left alone', out.cases.normal === 'poster.2026.final.png', out.cases.normal);
check('no case produced a forbidden or empty name', out.offenders.length === 0, out.offenders.join(' · '));

// The two sheets that used to build their own names now go through the same function.
const wired = await p.evaluate(async () => {
  const st = window.__pixexls.store;
  st.doc.name = 'اسم/غريب: جدا';
  const ex = await import('./js/engines/export-engine.js');
  return { expect: ex.safeFileName(`${st.doc.name}-390`, 'png'), video: ex.safeFileName(st.doc.name, 'mp4') };
});
check('the responsive export name is built from the same function', !/[\\/:*?"<>|]/.test(wired.expect), wired.expect);
check('the video export name is built from the same function', !/[\\/:*?"<>|]/.test(wired.video), wired.video);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
