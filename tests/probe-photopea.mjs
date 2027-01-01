import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const frames = [];
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERR:', m.text().slice(0, 120)); });
await p.goto('https://7oda569.github.io/pixexls/tests/photopea-probe.html', { waitUntil: 'domcontentloaded' });
const b64 = fs.readFileSync('/downloads/clean-check.psd').toString('base64');
const t0 = Date.now();
// wait for Photopea to say it is ready
let ready = false;
for (let i = 0; i < 120; i += 1) {
  await new Promise((r) => setTimeout(r, 500));
  ready = await p.evaluate(() => window.__got.ready);
  if (ready) break;
}
for (let i = 0; i < 20 && !ready; i += 1) { await p.evaluate(() => window.__poke()); await new Promise((r) => setTimeout(r, 3000)); ready = await p.evaluate(() => window.__got.ready); }
const all = await p.evaluate(() => window.__all);
console.log('ALL MESSAGES:', JSON.stringify(all.slice(0, 8)));
const bootMs = Date.now() - t0;
console.log('READY:', ready, 'boot ms:', bootMs);
if (ready) {
  const t1 = Date.now();
  await p.evaluate((x) => window.__open(x), b64);
  let opened = false;
  for (let i = 0; i < 40; i += 1) { await new Promise((r) => setTimeout(r, 250)); opened = await p.evaluate(() => window.__got.opened); if (opened) break; }
  console.log('OPENED:', opened, 'open ms:', Date.now() - t1);
  const t2 = Date.now();
  await p.evaluate(() => window.__ask());
  let ret = null;
  for (let i = 0; i < 120; i += 1) { await new Promise((r) => setTimeout(r, 250)); ret = await p.evaluate(() => window.__got.returned); if (ret) break; }
  console.log('RETURNED bytes:', ret, 'roundtrip ms:', Date.now() - t2);
}
const log = await p.evaluate(() => window.__log);
console.log('LOG:', JSON.stringify(log.slice(0, 12)));
const frameList = await p.frames().map((f) => f.url());
console.log('FRAMES:', JSON.stringify(frameList.slice(0, 4)));
await b.close();
