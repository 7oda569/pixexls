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
