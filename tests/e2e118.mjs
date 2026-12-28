// Phase 10d E2E: a new release must reach a returning visitor. GitHub Pages serves JS and HTML
// with `cache-control: max-age=600`, so a plain fetch() inside the service worker can be answered
// from the browser's HTTP cache for ten minutes after a deploy — the page then runs the previous
// version. This test serves the app with the same header and changes a file between loads.
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = process.cwd();
const PORT = 8137;
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const live = { body: 'export const MARK = "v1";' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const rel = url.pathname === '/' ? '/index.html' : url.pathname;
  const send = (body, type) => {
    res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=600' }); // what GitHub Pages sends
    res.end(body);
  };
  if (rel === '/tests/fixture-live.js') return send(live.body, TYPES['.js']);
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'cache-control': 'max-age=600' }); return res.end('not found');
  }
  send(fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${PORT}`;

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile118-')) });
const page = await browser.newPage();
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await page.evaluate(() => navigator.serviceWorker.ready);
await wait(600);
await page.reload({ waitUntil: 'networkidle2' }); // second load runs under the worker
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
check('الصفحة بقت متحكم فيها بالـService Worker', controlled === true);

const first = await page.evaluate(() => fetch('tests/fixture-live.js').then((r) => r.text()));
check('الكود بيترد من الكاش أول مرة (ده اللي بيسمح بالاختبار)', first.includes('v1'), first.trim());

live.body = 'export const MARK = "v2";'; // the "deploy"
await wait(300);
const sameLoad = await page.evaluate(() => fetch('tests/fixture-live.js').then((r) => r.text()));
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
const second = await page.evaluate(() => fetch('tests/fixture-live.js').then((r) => r.text()));
check('بعد النشر، التحميل اللي بعده بياخد النسخة الجديدة مش نسخة الكاش', second.includes('v2'), `same-load=${sameLoad.trim().slice(0, 24)} reload=${second.trim().slice(0, 24)}`);

await page.setOfflineMode(true);
await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
await wait(1500);
const offline = await page.evaluate(() => !!(window.__pixexls && window.__pixexls.store && window.__pixexls.store.doc)).catch(() => false);
check('وأوفلاين لسه بيفتح من الكاش', offline === true);
await page.setOfflineMode(false);

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
