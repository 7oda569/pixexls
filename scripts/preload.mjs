// The entry's static imports are fetched in a chain: the browser only learns about chunk B after it
// parsed chunk A, so each hop costs a full round trip. On Fast 3G with 4x CPU that chain was most of
// the 2.2s before first paint. This walks the static import closure of the entry at build time and
// writes <link rel="modulepreload"> tags into index.html, so the browser fetches the whole closure in
// parallel with the entry instead of discovering it hop by hop.
import fs from 'fs';
import path from 'path';

const BUILD = 'js/build';
const entry = path.join(BUILD, 'main.js');
const htmlPath = 'index.html';
const seen = new Set();
const queue = [entry];
while (queue.length) {
  const file = queue.shift();
  if (!file || seen.has(file)) continue;
  seen.add(file);
  let src;
  try { src = fs.readFileSync(file, 'utf8'); } catch { continue; }
  // Static imports only: `from"./x.js"` and bare `import"./x.js"`. Dynamic `import(` stays lazy — those
  // are the panels and engines that should load when the user opens them.
  for (const m of src.matchAll(/(?:from|import)\s*"\.\/([A-Za-z0-9._-]+\.js)"/g)) {
    queue.push(path.join(BUILD, m[1]));
  }
}
const closure = [...seen].filter((f) => f !== entry).map((f) => f.split(path.sep).join('/'));
const tags = closure.map((f) => `    <link rel="modulepreload" href="${f}" />`).join('\n');
let html = fs.readFileSync(htmlPath, 'utf8');
const start = '<!-- preload:start -->';
const end = '<!-- preload:end -->';
if (!html.includes(start)) {
  html = html.replace('<script type="module" src="js/build/main.js"></script>', `${start}\n${end}\n    <script type="module" src="js/build/main.js"></script>`);
}
html = html.replace(new RegExp(`${start}[\\s\\S]*?${end}`), `${start}\n${tags}\n    ${end}`);
fs.writeFileSync(htmlPath, html);
console.log(`modulepreload: ${closure.length} files in the entry's static closure`);

// The stylesheet is only 15KB compressed, but on a slow link it queued behind 46 script requests and
// finished at ~1.1s, which pushed the first paint to 1.5s. Inlining it removes the request entirely:
// the frame can paint as soon as the HTML lands. fonts.css stays a separate link (2KB, and it is
// needed by the same rule that renders text).
const cssPath = 'css/app.css';
const css = fs.readFileSync(cssPath, 'utf8');
const cssStart = '<!-- css:start -->';
const cssEnd = '<!-- css:end -->';
let page = fs.readFileSync(htmlPath, 'utf8');
const linkRe = /<link rel="stylesheet" href="css\/app\.css"[^>]*>\n?/;
if (!page.includes(cssStart)) {
  page = page.replace(linkRe, `${cssStart}\n${cssEnd}\n`);
} else {
  page = page.replace(linkRe, '');
}
page = page.replace(new RegExp(`${cssStart}[\\s\\S]*?${cssEnd}`), `${cssStart}\n<style>\n${css}\n</style>\n${cssEnd}`);
fs.writeFileSync(htmlPath, page);
console.log(`inline css: ${(css.length / 1024).toFixed(1)}KB inlined, request removed`);

// Offline needs the real asset list, not just the shell: the build emits ~46 chunks and two fonts, and
// relying on the browser's HTTP cache for them means offline breaks the day that cache is evicted.
// Only what THIS build produced: js/build keeps every hashed chunk from previous releases, and listing
// them all put 3,541 files (89MB of stale chunks) into the offline cache. The metafile names the real ones.
let precache = [];
try {
  const meta = JSON.parse(fs.readFileSync('.build-meta.json', 'utf8'));
  precache = Object.keys(meta.outputs).map((k) => './' + k.split(path.sep).join('/'));
} catch { /* no metafile: fall back to the shell only, which still opens the app */ }
for (const f of fs.readdirSync('fonts')) if (f.endsWith('.woff2')) precache.push('./fonts/' + f);
// The list goes into sw.js itself: a separate precache.json was never committed (it is a build
// artefact, and `git add -A` over 3,000 build files is slow enough to miss it), which is exactly why
// the deployed worker could not find it and only cached the shell.
let sw = fs.readFileSync('sw.js', 'utf8');
const pStart = '/*precache:start*/';
const pEnd = '/*precache:end*/';
const block = `${pStart}\nconst PRECACHE = ${JSON.stringify(precache)};\n${pEnd}`;
if (sw.includes(pStart)) sw = sw.replace(new RegExp(`${pStart}[\\s\\S]*?${pEnd}`), block);
else sw = sw.replace('const SHELL = [', `${block}\n\nconst SHELL = [`);
fs.writeFileSync('sw.js', sw);
try { fs.unlinkSync('precache.json'); } catch { /* already gone */ }
console.log(`precache: ${precache.length} files written into sw.js`);
