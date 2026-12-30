// The full motion job from a phone: Arabic text + audio + three frames, exported as MP4 with a real
// tap. The download is kept so the frames can be looked at, because Arabic letter joining is a thing
// only eyes (or a shaped-text engine) can confirm.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const DL = process.env.DL || '/tmp/pixexls-mp4';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
const cdp = await page.createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));
const dismiss = await page.evaluate(() => {
  const b = [...document.querySelectorAll('#first-run button')].find((x) => /متشوفهاش|don't show|never/i.test(x.textContent));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
if (dismiss) { await page.mouse.click(dismiss.x, dismiss.y); await new Promise(r => setTimeout(r, 600)); }
const tab = await page.evaluate(() => {
  const b = document.querySelector('[data-mtab="timeline"]');
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await page.mouse.click(tab.x, tab.y);
await new Promise(r => setTimeout(r, 700));

// A real design: background, an Arabic title, and three frames of movement.
const built = await page.evaluate(() => {
  const s = window.__pixexls.store;
  s.doc.width = 1080; s.doc.height = 1080;
  s.doc.background = 'color'; s.doc.backgroundColor = '#101827';
  const id = s.addLayer('text');
  const layer = s.doc.layers.find((l) => l.id === (id && id.id ? id.id : id)) || s.active;
  layer.text = 'بيكسلز — تصميم عربي';
  layer.x = 120; layer.y = 420; layer.w = 840; layer.h = 200;
  layer.fontSize = 96; layer.color = '#ffffff'; layer.align = 'center';
  layer.rev = (layer.rev || 0) + 1;
  s.commit('text');
  return { layers: s.doc.layers.length, text: layer.text };
});
check('an Arabic text layer is in the document', built.layers >= 1 && /بيكسلز/.test(built.text || ''), JSON.stringify(built));

// audio
const audioInput = await page.$('#mtl-audio-file');
if (audioInput) { await audioInput.uploadFile('/tmp/tone.wav'); await new Promise(r => setTimeout(r, 1200)); }
const audio = await page.evaluate(() => ({ tracks: window.__pixexls.store.audioTracks().length }));
check('an audio track is attached', audio.tracks === 1, JSON.stringify(audio));

// three frames, each with a key so the export has something to animate
await page.evaluate(() => {
  const s = window.__pixexls.store;
  const l = s.active;
  s.keyTimeMs = 0; s.addLayerKey(null, null, 'ease-in-out', null);
  s.saveCurrentFrame();
  for (let i = 1; i <= 2; i++) {
    s.addFrame();
    s.keyTimeMs = i * 500;
    s.updateLayer(l.id, { x: 120 + i * 120 }, { label: 'move' });
    s.addLayerKey(null, null, 'ease-in-out', null);
    s.saveCurrentFrame();
  }
  window.__pixexls.mobile.renderEditorTab();
});
await new Promise(r => setTimeout(r, 800));
const frames = await page.evaluate(() => window.__pixexls.store.frames().length);
check('three frames are in the timeline', frames === 3, String(frames));

// real tap on MP4
const btn = await page.evaluate(() => {
  const b = document.getElementById('mtl-mp4');
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)) };
});
check('the MP4 button is reachable on the phone', btn.onTop, JSON.stringify(btn));
await page.mouse.click(btn.x, btn.y);

let note = '';
const deadline = Date.now() + 170000;
while (Date.now() < deadline) {
  await new Promise(r => setTimeout(r, 3000));
  note = await page.evaluate(() => { const el = document.getElementById('mtl-note'); return el ? el.textContent.trim() : ''; });
  if (/KB|فاضي|فشل/.test(note)) break;
}
console.log('note:', note);
check('the export reports a finished file', /KB/.test(note), note);
check('the MP4 is at the document size', /1080×1080/.test(note), note);
const files = fs.existsSync(DL) ? fs.readdirSync(DL).filter((f) => !f.endsWith('.crdownload')) : [];
const size = files.length ? fs.statSync(`${DL}/${files[0]}`).size : 0;
check('a file landed on disk', size > 1000, `${files.join(',')} · ${size} bytes`);
if (files.length) fs.copyFileSync(`${DL}/${files[0]}`, '/tmp/pixexls-mp4/out.mp4');

// The duration must match what the frames asked for: a lost frame is a lost scene, not a detail.
const expected = await page.evaluate(() => window.__pixexls.store.frames().reduce((sum, f) => sum + Math.max(20, Number(f.duration) || 200), 0));
let probed = null;
try {
  probed = execSync(`/opt/instinct/media/bin/ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 /tmp/pixexls-mp4/out.mp4`, { encoding: 'utf8' }).trim();
} catch (e) { probed = null; }
const seconds = probed ? Number(probed) : 0;
// The concat list holds the last frame one period past the timeline, so the file may run up to a
// couple of frames long — but it must never be SHORTER than the frames asked for, which is how a
// scene went missing.
const ms = Math.round(seconds * 1000);
check('the file lasts at least as long as the frames asked for, and not more than two frames longer',
  !!probed && ms >= expected - 10 && ms <= expected + 100,
  `frames ${expected}ms · file ${ms}ms`);
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
