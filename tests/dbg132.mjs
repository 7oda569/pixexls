import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'dbg132-')) });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0,200)));
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2' });
await p.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await new Promise(r=>setTimeout(r,600));
const out = await p.evaluate(async () => {
  const s = window.__pixexls.store;
  s.doc.layers = [];
  s.addLayer('text', { text: 'عنوان كبير', x: 80, y: 90, w: 700, h: 140, size: 96, color: '#111111' });
  s.addLayer('text', { text: 'سطر تاني أصغر', x: 80, y: 260, w: 520, h: 60, size: 36, color: '#444444' });
  s.addLayer('shape', { shape: 'rect', x: 80, y: 700, w: 320, h: 60, fill: '#d92b2b' });
  s.addLayer('shape', { shape: 'rect', x: 640, y: 700, w: 320, h: 60, fill: '#2b4bd9' });
  s.commit('x');
  const ar = await import('/js/engines/analysis-runner.js');
  const li = await import('/js/engines/layout-intelligence.js');
  const a = await ar.runAnalysis(s.doc, { force: true });
  const rep = li.layoutReport({ doc: s.doc, analysis: a.result, type: 'poster', goal: 'attention' });
  return {
    geo: { boxes: a.result.geometry.boxes, align: Object.fromEntries(Object.entries(a.result.geometry.alignments).map(([k,v])=>[k,v.length])), margins: a.result.geometry.margins },
    contrast: a.result.colors?.contrast,
    dims: rep.dimensions.map(d => ({ id: d.id, s: d.score, m: d.measured })),
    total: rep.total
  };
});
console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await b.close();
