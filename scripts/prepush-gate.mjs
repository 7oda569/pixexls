// Pre-push gate — the same questions the deploy gate asks, but against the build sitting on this
// disk, before anything reaches GitHub. A broken file must never get to the published site at all:
// tonight index.html was committed as 78907 zero bytes and the live site served an empty page for
// about five minutes while the post-push gate caught it. Catching it here costs 20 seconds and the
// site never breaks.
//
//   node scripts/prepush-gate.mjs            check the build on disk
//   node scripts/prepush-gate.mjs --self-test prove the gate fails on a zero-filled index.html
import { readFileSync, existsSync, writeFileSync, mkdtempSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';

const ROOT = process.cwd();
const fails = [];
const note = (ok, name, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fails.push(`${name}${detail ? ': ' + detail : ''}`);
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
};

// ---- 1. the built file itself, before any browser is involved -------------------------------
function htmlChecks(htmlPath = join(ROOT, 'index.html')) {
  const buf = readFileSync(htmlPath);
  const nul = buf.reduce((n, b) => (b === 0 ? n + 1 : n), 0);
  const text = buf.toString('utf8');
  note(buf.length > 10000, 'index.html is not empty', `${buf.length} bytes`);
  note(nul === 0, 'index.html has zero NUL bytes', `${nul} NUL`);
  note(/boot|بيتحمّل|Pixexls/i.test(text), 'index.html carries the boot skeleton', '');
  note(/<script[^>]+js\/build\/main\.js/.test(text), 'index.html loads the entry bundle', '');
  return text;
}

// ---- 2. one version in both files ------------------------------------------------------------
function versionChecks() {
  const appV = (readFileSync(join(ROOT, 'js/core/status.js'), 'utf8').match(/VERSION\s*=\s*'([^']+)'/) || [])[1];
  const swV = (readFileSync(join(ROOT, 'sw.js'), 'utf8').match(/VERSION\s*=\s*'pixexls-([^']+)'/) || [])[1];
  note(!!appV && appV === swV, 'status.js and sw.js carry one version', `status.js ${appV || '?'} · sw.js ${swV || '?'}`);
}

// ---- 3. every file the page will ask for exists on disk -------------------------------------
function closureFiles() {
  const seen = new Set();
  const queue = ['js/build/main.js'];
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/js\/build\/[A-Za-z0-9._-]+\.js/g)) queue.push(m[0]);
  while (queue.length) {
    const f = queue.pop();
    if (seen.has(f) || !existsSync(join(ROOT, f))) continue;
    seen.add(f);
    const src = readFileSync(join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/["'`]\.?\/?([A-Za-z0-9._-]+\.js)["'`]/g)) queue.push('js/build/' + m[1]);
  }
  const missing = [...seen].filter((f) => !existsSync(join(ROOT, f)));
  note(seen.size > 20 && missing.length === 0, 'every entry-closure file is on disk', `${seen.size} files${missing.length ? ' · missing ' + missing.slice(0, 3).join(', ') : ''}`);
  return [...seen];
}

// ---- 4. a clean browser against this disk, served over http ---------------------------------
async function browserChecks(files) {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const path = join(ROOT, url === '/' ? 'index.html' : url);
    if (!path.startsWith(ROOT) || !existsSync(path)) { res.writeHead(404); res.end('nope'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(path));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    // every closure file answers 200 over http, exactly as the browser will ask for it
    const bad = [];
    for (const f of files) {
      const r = await fetch(`${base}/${f}`);
      if (r.status !== 200) bad.push(`${f} ${r.status}`);
    }
    note(bad.length === 0, 'every entry-closure file returns 200 locally', `${files.length} files${bad.length ? ' · ' + bad.slice(0, 3).join(', ') : ''}`);

    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
    page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errs.push(`${r.status()} ${r.url().split('/').pop()}`); });
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(base + '/', { waitUntil: 'load', timeout: 45000 });
    await page.evaluate(async () => {
      try {
        localStorage.setItem('pixexls.onboarded', String(Date.now()));
        const r = await navigator.serviceWorker.getRegistrations();
        for (const x of r) await x.unregister();
      } catch {}
    });
    await page.reload({ waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 3000));
    const boot = await page.evaluate(() => ({
      app: !!window.__pixexls,
      screen: document.getElementById('app')?.dataset.screen || null,
      layers: window.__pixexls?.store?.doc?.layers?.length ?? null,
    }));
    note(boot.app && boot.screen === 'editor', 'the app boots from this disk', JSON.stringify(boot));
    note(boot.layers > 0, 'a document with layers is loaded', String(boot.layers));
    const tap = await page.evaluate(async () => {
      const btn = [...document.querySelectorAll('button')].find((b) => {
        const r = b.getBoundingClientRect();
        if (r.width < 24 || r.height < 24 || r.top < 0 || r.bottom > innerHeight) return false;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit && (hit === b || b.contains(hit));
      });
      if (!btn) return { ok: false, why: 'no reachable button' };
      const before = document.getElementById('sheet')?.getBoundingClientRect().height || 0;
      btn.click();
      for (let i = 0; i < 120; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const h = document.getElementById('sheet')?.getBoundingClientRect().height || 0;
        if (h > 80 && h !== before) return { ok: true, id: btn.id || btn.textContent.trim().slice(0, 14) };
      }
      return { ok: false, why: 'the button did nothing' };
    });
    note(tap.ok, 'one real button responds to a real tap', JSON.stringify(tap));
    note(errs.length === 0, 'no failed requests and no page errors', errs.slice(0, 3).join(' · '));
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv.includes('--self-test')) {
  // The incident this gate exists for: a zero-filled index.html. Prove the gate says no.
  const dir = mkdtempSync(join(tmpdir(), 'prepush-'));
  const zero = join(dir, 'index.html');
  const src = readFileSync(join(ROOT, 'index.html'));
  writeFileSync(zero, Buffer.alloc(src.length, 0));
  console.log('self-test: checking a zero-filled copy of index.html — the gate must fail');
  const before = fails.length;
  htmlChecks(zero);
  const detected = fails.length > before;
  console.log(detected ? '\nSELF-TEST PASSED — the gate rejects a zero-filled index.html' : '\nSELF-TEST FAILED — the gate would let this through');
  process.exit(detected ? 0 : 1);
}

htmlChecks();
versionChecks();
const files = closureFiles();
await browserChecks(files);

console.log(fails.length
  ? `\nPRE-PUSH GATE FAILED (${fails.length}) — do not push.`
  : '\nPRE-PUSH GATE PASSED — this build is safe to push.');
process.exit(fails.length ? 1 : 0);
