// Full-suite runner: runs every tests/e2e*.mjs file with a small concurrency, records X/Y for each,
// and exits before the caller's time budget so progress is never lost between runs.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const OUT = getArg('out', '/tmp/sweep-all.jsonl');
const CONCURRENCY = Number(getArg('concurrency', '3'));
const BUDGET = Number(getArg('budget', '100')) * 1000;
const startedAt = Date.now();

const dir = path.resolve('tests');
const files = fs.readdirSync(dir)
  .filter((f) => /^e2e.*\.mjs$/.test(f))
  .sort((a, b) => {
    const na = Number((a.match(/^e2e(\d+)/) || [])[1] || 0);
    const nb = Number((b.match(/^e2e(\d+)/) || [])[1] || 0);
    return na - nb || a.localeCompare(b);
  });

const done = new Set();
if (fs.existsSync(OUT)) {
  for (const line of fs.readFileSync(OUT, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { done.add(JSON.parse(line).file); } catch { /* skip bad line */ }
  }
}
const todo = files.filter((f) => !done.has(f));

function runOne(file) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [path.join('tests', file)], { cwd: process.cwd(), env: process.env });
    let out = '';
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } }, 90000);
    child.stdout.on('data', (d) => { out += d.toString(); });
    child.stderr.on('data', (d) => { out += d.toString(); });
    child.on('close', () => {
      clearTimeout(timer);
      const m = out.match(/(\d+)\/(\d+)\s+(?:checks\s+)?passed/);
      const fails = (out.match(/^FAIL\s+.*$/gm) || []).map((l) => l.replace(/^FAIL\s+/, '').slice(0, 90));
      const record = {
        file,
        passed: m ? Number(m[1]) : 0,
        total: m ? Number(m[2]) : 0,
        ok: !!m && Number(m[1]) === Number(m[2]) && Number(m[2]) > 0,
        ms: Date.now() - started,
        fails: fails.slice(0, 6)
      };
      fs.appendFileSync(OUT, `${JSON.stringify(record)}\n`);
      resolve(record);
    });
  });
}

let index = 0;
const results = [];
async function worker() {
  while (index < todo.length && Date.now() - startedAt < BUDGET) {
    const file = todo[index];
    index += 1;
    const record = await runOne(file);
    results.push(record);
    process.stdout.write(`${record.ok ? 'OK  ' : 'FAIL'} ${record.file} ${record.passed}/${record.total}\n`);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
const remaining = todo.length - results.length;
console.log(`\nthis run: ${results.length} files · ${results.filter((r) => r.ok).length} ok · remaining ${remaining}`);
process.exit(0);
