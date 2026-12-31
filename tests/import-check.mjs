// Every named import must exist as an export. This is how `documentIsBlank` (0.148.75) and
// `exportContrastRisk` (0.148.76) were found: the store imported them, they were missing, and a bare
// catch swallowed the TypeError so the warning never fired. Run: node tests/import-check.mjs
import fs from 'fs';
import path from 'path';

import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'build') walk(p); }
    else if (e.name.endsWith('.js')) files.push(p);
  }
})(root);

const exportsOf = new Map();
const readExports = (file) => {
  if (exportsOf.has(file)) return exportsOf.get(file);
  let s = '';
  try { s = fs.readFileSync(file, 'utf8'); } catch { exportsOf.set(file, new Set()); return exportsOf.get(file); }
  const set = new Set();
  for (const m of s.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/g)) set.add(m[1]);
  for (const m of s.matchAll(/export\s+(?:const|let|var)\s+([A-Za-z0-9_$]+)/g)) set.add(m[1]);
  for (const m of s.matchAll(/export\s+class\s+([A-Za-z0-9_$]+)/g)) set.add(m[1]);
  for (const m of s.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) set.add(name);
    }
  }
  if (/export\s+default/.test(s)) set.add('default');
  exportsOf.set(file, set);
  return set;
};

const problems = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const target = m[2];
    if (!target.startsWith('.')) continue;
    const resolved = path.resolve(path.dirname(file), target);
    if (!fs.existsSync(resolved)) { problems.push({ file, target, why: 'module missing', names: m[1].trim() }); continue; }
    const ex = readExports(resolved);
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/)[0].trim();
      if (!name) continue;
      if (!ex.has(name)) problems.push({ file: path.relative(root, file), target, name, why: 'not exported' });
    }
  }
  // dynamic imports with destructuring: await import('x') then const { a } = ...
  for (const m of src.matchAll(/const\s*\{([^}]+)\}\s*=\s*await\s+import\(['"]([^'"]+)['"]\)/g)) {
    const target = m[2];
    if (!target.startsWith('.')) continue;
    const resolved = path.resolve(path.dirname(file), target);
    if (!fs.existsSync(resolved)) { problems.push({ file: path.relative(root, file), target, why: 'dynamic module missing', names: m[1].trim() }); continue; }
    const ex = readExports(resolved);
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s*:\s*/)[0].trim();
      if (!name) continue;
      if (!ex.has(name)) problems.push({ file: path.relative(root, file), target, name, why: 'dynamic: not exported' });
    }
  }
}
console.log('files', files.length, 'problems', problems.length);
for (const p of problems.slice(0, 25)) console.log(JSON.stringify(p));

process.exit(problems.length ? 1 : 0);
