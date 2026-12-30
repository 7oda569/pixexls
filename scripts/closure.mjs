// Prints the entry closure of the published build: every js/build/*.js reachable
// from index.html, following both "./name.js" imports and bare "name-HASH.js"
// references (main.js loads three lazy chunks that way; the deploy gate caught
// them 404 on 0.148.46 because the old scanner only followed "./name.js").
import { readFileSync, existsSync } from 'node:fs';
const seen = new Set();
const queue = ['js/build/main.js'];
const html = readFileSync('index.html', 'utf8');
for (const m of html.matchAll(/js\/build\/[A-Za-z0-9._-]+\.js/g)) queue.push(m[0]);
while (queue.length) {
  const f = queue.pop();
  if (seen.has(f) || !existsSync(f)) continue;
  seen.add(f);
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/["'`]\.?\/?([A-Za-z0-9._-]+\.js)["'`]/g)) queue.push('js/build/' + m[1]);
}
process.stdout.write([...seen].sort().join('\n') + '\n');
