import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const DL = '/downloads/mp4time';
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const BASE = 'https://7oda569.github.io/pixexls';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
const cdp = await p.createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const log = [];
const setup = async () => {
  await p.goto(BASE + '/', { waitUntil: 'load' });
  await p.evaluate(() => { try { localStorage.setItem('pixexls.onboarded', String(Date.now())); } catch {} });
  await p.reload({ waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 2600));
  await p.evaluate(() => {
    const s = window.__pixexls.store;
    s.doc.width = 540; s.doc.height = 540;
    const id = s.addLayer('shape');
    const l = s.doc.layers.find(x => x.id === (id && id.id ? id.id : id)) || s.active;
    l.x = 80; l.y = 80; l.w = 380; l.h = 380; l.fill = '#e11d48'; l.shape = 'rect'; l.rev = (l.rev||0)+1;
    s.commit('shape');
    s.saveCurrentFrame(); s.addFrame(); s.updateLayer(l.id, { x: 140 }, { label: 'move' }); s.saveCurrentFrame();
    window.__pixexls.mobile.renderEditorTab();
  });
  await new Promise(r => setTimeout(r, 800));
  const tab = await p.evaluate(() => { const t = [...document.querySelectorAll('.mep-tab')].find(x => (x.textContent||'').trim() === 'خط زمني'); const r = t.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
  await p.mouse.click(tab.x, tab.y);
  await new Promise(r => setTimeout(r, 900));
};
const runMp4 = async (label) => {
  const before = fs.readdirSync(DL).length;
  const btn = await p.evaluate(() => { const b = document.getElementById('mtl-mp4'); const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
  const t0 = Date.now();
  await p.mouse.click(btn.x, btn.y);
  let done = 0;
  for (let i = 0; i < 150; i++) {
    await new Promise(r => setTimeout(r, 1000));
    if (fs.readdirSync(DL).length > before) { done = Date.now() - t0; break; }
  }
  const note = await p.evaluate(() => (document.getElementById('mtl-note') || {}).textContent || '');
  log.push(`${label}: ${done ? done + 'ms' : 'no file in 150s'} · note: ${note.slice(0, 60)}`);
  return done;
};
await setup();
const cold = await runMp4('cold MP4 (2 frames)');
// second run in the same profile: the engine is cached now
await setup();
const warm = await runMp4('warm MP4 (2 frames)');
const files = fs.readdirSync(DL).map(f => ({ f, size: fs.statSync(DL + '/' + f).size }));
log.push('FILES ' + JSON.stringify(files));
console.log(log.join('\n'));
await b.close();
