// Every toast the code asks for must exist in the translation table. A raw key that is not there
// shows the user an English identifier ("templatesLoaded") instead of a sentence, and coverage()
// never sees it because it only counts the keys that are in the table.
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const src = fs.readFileSync('js/core/i18n.js', 'utf8').replace(/^import .*$/gm, '');
const mod = await import('data:text/javascript;base64,' + Buffer.from(src + '\nexport const __ar=dict.ar,__en=dict.en;').toString('base64'));
const keys = new Set([...Object.keys(mod.__ar), ...Object.keys(mod.__en)]);

const files = execSync("find js -name '*.js' -not -path 'js/build/*'").toString().trim().split('\n');
const missing = [];
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    for (const m of line.matchAll(/toast\(\s*'([A-Za-z][A-Za-z0-9_]*)'/g)) {
      if (!keys.has(m[1])) missing.push(`${f}:${i + 1} ${m[1]}`);
    }
  });
}
check('every toast key exists in the translation table', missing.length === 0, missing.slice(0, 6).join(' | '));

// And the two that were leaking must now say a sentence in both languages.
const both = ['templatesLoaded', 'noDoc'].map((k) => ({ k, ar: mod.__ar[k], en: mod.__en[k] }));
check('the two leaked toasts now have Arabic and English text', both.every((b) => b.ar && b.en), JSON.stringify(both));


// The wider sweep: any Arabic literal at a place the user reads (toast, title, placeholder, confirm)
// must carry an English twin through L(ar, en) or a getLang() ternary. A bare Arabic literal there is
// text a non-Arabic reader can never see translated.
const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((line) => {
  let quote = null;
  let out = '';
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) { out += c; if (c === quote && line[i - 1] !== '\\') quote = null; }
    else if (c === "'" || c === '"' || c === '`') { quote = c; out += c; }
    else if (c === '/' && line[i + 1] === '/') break;
    else out += c;
  }
  return out;
}).join('\n');
const bare = [];
for (const f of files) {
  if (f.endsWith('i18n.js')) continue;
  const text = strip(fs.readFileSync(f, 'utf8'));
  text.split('\n').forEach((line, i) => {
    if (!/toast\(|confirm\(|alert\(|title=|placeholder=/.test(line)) return;
    for (const m of line.matchAll(/'([^'\n]*[\u0600-\u06FF][^'\n]*)'/g)) {
      const before = line.slice(Math.max(0, m.index - 6), m.index);
      if (/L\($/.test(before)) continue;
      if (/\?\s*$|:\s*$/.test(before)) continue;
      bare.push(`${f}:${i + 1} ${m[0].slice(0, 40)}`);
    }
  });
}
check('no Arabic-only text at a place the user reads', bare.length === 0, bare.slice(0, 5).join(' | '));

const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
