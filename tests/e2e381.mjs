// Every chunk the published index.html and main.js point at must exist. A build shipped with a stale
// chunk list once: index.html asked for files that 404'd and the app never booted, while every other
// test failed with a confusing "undefined is not an object" instead of naming the missing file.
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const text = async (p) => (await fetch(`${BASE}/${p}`, { cache: 'no-cache' })).text();
const html = await text('index.html');
const main = await text('js/build/main.js');
const refs = new Set();
for (const m of html.matchAll(/(js\/build\/[A-Za-z0-9._-]+\.js)/g)) refs.add(m[1]);
for (const m of main.matchAll(/["']\.\/([A-Za-z0-9._-]+\.js)["']/g)) refs.add('js/build/' + m[1]);
check('the page and the entry reference some chunks', refs.size > 5, `${refs.size} references`);
const missing = [];
let checked = 0;
for (const ref of refs) {
  checked++;
  const res = await fetch(`${BASE}/${ref}`, { method: 'GET', cache: 'no-cache' });
  if (res.status !== 200) missing.push(`${ref} ${res.status}`);
}
check('every referenced chunk exists on the server', missing.length === 0, missing.length ? missing.slice(0, 5).join(' · ') : `${checked} files, all 200`);
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
process.exit(pass === results.length ? 0 : 1);
