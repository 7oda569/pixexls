import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8124/tests/photopea-probe.html', { waitUntil: 'domcontentloaded' });
const t0 = Date.now();
let ready = false;
for (let i = 0; i < 80; i += 1) { await new Promise((r) => setTimeout(r, 500)); ready = await p.evaluate(() => window.__got.ready); if (ready) break; }
const bootMs = Date.now() - t0;
console.log('READY', ready, 'boot ms', bootMs);
if (!ready) { await b.close(); process.exit(1); }
const b64 = fs.readFileSync(process.env.PSD || '/downloads/clean-check.psd').toString('base64');
const size = fs.statSync(process.env.PSD || '/downloads/clean-check.psd').size;
const t1 = Date.now();
await p.evaluate((x) => window.__open(x), b64);
let opened = false;
for (let i = 0; i < 120; i += 1) { await new Promise((r) => setTimeout(r, 250)); opened = await p.evaluate(() => window.__got.opened); if (opened) break; }
const openMs = Date.now() - t1;
const t2 = Date.now();
await p.evaluate(() => window.__ask());
let ret = 0;
for (let i = 0; i < 200; i += 1) { await new Promise((r) => setTimeout(r, 250)); ret = await p.evaluate(() => window.__got.returned); if (ret) break; }
const backMs = Date.now() - t2;
console.log(JSON.stringify({ sentBytes: size, opened, openMs, returnedBytes: ret, backMs }));
await b.close();
