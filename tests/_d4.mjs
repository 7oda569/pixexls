import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const b = await puppeteer.launch({ executablePath:'/opt/google/chrome/chrome', headless:'new', args:['--no-sandbox'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(),'pxd4-')) });
const p = await b.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0,200)));
p.on('console', m => { if (m.type()==='error') errs.push('console: '+m.text().slice(0,200)); });
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil:'networkidle2' });
await new Promise(r=>setTimeout(r,1500));
console.log(JSON.stringify(await p.evaluate(() => {
  const s = window.__pixexls?.store;
  return { hasStore: !!s, layers: s?.doc?.layers?.length, activeType: s?.active?.type, activeKeys: s?.active ? Object.keys(s.active).slice(0,12) : null, ops: Array.isArray(s?.active?.ops) };
}), null, 1));
console.log('ERRORS', JSON.stringify(errs.slice(0,4)));
await b.close();
