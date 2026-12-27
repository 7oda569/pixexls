// Runs a list of E2E suites in parallel, each on its own port and profile, and
// prints a compact summary. Usage: node tests/run-batch.mjs e2e.mjs e2e2.mjs ...
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const files = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CONCURRENCY = Number(process.env.CONC || 4);

const serve = (port) => new Promise((resolve) => {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.statusCode = 404; return res.end('not found'); }
      const ext = path.extname(file);
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }[ext] || 'application/octet-stream';
      res.setHeader('content-type', type);
      res.end(data);
    });
  });
  server.listen(port, '127.0.0.1', () => resolve(server));
});

const runOne = async (file, i) => {
  const port = 9100 + (i % 400);
  const server = await serve(port);
  const profile = `/tmp/pxbatch-${port}`;
  fs.rmSync(profile, { recursive: true, force: true });
  return new Promise((resolve) => {
    const child = spawn('node', [path.join('tests', file)], {
      cwd: root,
      env: { ...process.env, BASE: `http://127.0.0.1:${port}` },
      timeout: 120000
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => {
      server.close();
      const summary = (/^(\d+)\/(\d+) checks passed/m.exec(out) || [])[0] || 'NO SUMMARY';
      const fails = out.split('\n').filter((l) => l.startsWith('FAIL')).slice(0, 3);
      resolve({ file, code, summary, fails });
    });
  });
};

const queue = files.map((f, i) => ({ f, i }));
const results = [];
const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
  while (queue.length) {
    const job = queue.shift();
    results.push(await runOne(job.f, job.i));
  }
});
await Promise.all(workers);
results.sort((a, b) => a.file.localeCompare(b.file, undefined, { numeric: true }));
let bad = 0;
for (const r of results) {
  if (r.code !== 0) bad += 1;
  console.log(`${r.code === 0 ? 'OK  ' : 'BAD '} ${r.file.padEnd(12)} ${r.summary}${r.fails.length ? ' | ' + r.fails.join(' ; ') : ''}`);
}
console.log(`\n${results.length - bad}/${results.length} suites green`);
process.exit(bad ? 1 : 0);
