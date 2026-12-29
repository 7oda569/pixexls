// Big preview: the animation full screen, playing, pausable, closable.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await wait(700);

// Three frames whose designs are visibly different, so "is it playing" is a pixel question.
const setup = await page.evaluate(() => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(1080, 1080);
  store.doc.background = 'color';
  store.doc.backgroundColor = '#101820';
  store.doc.frames = [];
  for (let i = 0; i < 3; i++) store.addFrame();
  store.doc.frames = [];
  store.addFrame();
  const l = store.addLayer('shape', { name: 'c', shape: 'circle' });
  store.updateLayer(l.id, { x: 120, y: 300, w: 420, h: 420, fill: '#e2603a' }, { label: 'c1', coalesce: false });
  store.saveCurrentFrame();
  store.addFrame();
  store.updateLayer(l.id, { x: 520, fill: '#4fd1c5' }, { label: 'c2', coalesce: false });
  store.saveCurrentFrame();
  store.addFrame();
  store.updateLayer(l.id, { x: 760, fill: '#f0c040' }, { label: 'c3', coalesce: false });
  store.saveCurrentFrame();
  store.frames().forEach((f) => { f.duration = 1200; });
  const frames = store.frames();
  return { frames: frames.length, w: store.doc.width };
});
check('٣ إطارات بتصاميم مختلفة', setup.frames === 3, JSON.stringify(setup));

await page.evaluate(() => { window.__pixexls.shell.setBottomTab('timeline'); });
await wait(300);
const hasBtn = await page.evaluate(() => {
  const b = document.querySelector('#bp-open');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { visible: !!r.width, reachable: hit === b || b.contains(hit) };
});
check('زرار المعاينة ظاهر ومش متغطّي بحاجة', !!hasBtn && hasBtn.visible && hasBtn.reachable, JSON.stringify(hasBtn));
await page.click('#bp-open');
await wait(700);

const box = await page.evaluate(() => {
  const cv = document.querySelector('#big-preview canvas');
  const r = cv?.getBoundingClientRect();
  return { exists: !!cv, w: r?.width || 0, h: r?.height || 0, vw: innerWidth, vh: innerHeight, time: document.querySelector('#bp-time')?.textContent || '' };
});
check('المعاينة فتحت والكانفس كبير', box.exists && box.w > box.vw * 0.4 && box.h > box.vh * 0.55, `${Math.round(box.w)}×${Math.round(box.h)} في شاشة ${box.vw}×${box.vh}`);

const grab = () => page.evaluate(() => {
  const cv = document.querySelector('#big-preview canvas');
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  c.getContext('2d').drawImage(cv, 0, 0, 64, 64);
  return c.toDataURL('image/png').length + ':' + c.toDataURL('image/png').slice(-120);
});
const a = await grab();
await wait(700);
const b = await grab();
const t1 = await page.evaluate(() => document.querySelector('#bp-time')?.textContent);
check('الأنيميشن بيتحرك لوحده (البكسلات بتتغير)', a !== b, `${box.time} → ${t1}`);

await page.click('#bp-play');
await wait(120);
const p1 = await grab();
await wait(600);
const p2 = await grab();
check('الإيقاف المؤقت بيوقف الحركة', p1 === p2, '');

await page.keyboard.press('Escape');
await wait(300);
const closed = await page.evaluate(() => !document.querySelector('#big-preview'));
check('Esc بيقفل المعاينة', closed, '');

// again, for the screenshot the report carries
await page.click('#bp-open');
await wait(900);
await page.screenshot({ path: '/tmp/e2e231-preview.png' });
const small = await browser.newPage();
await small.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await small.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await small.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(600);
const mobile = await small.evaluate(async () => {
  const { openPreview } = await import(new URL('js/ui/preview.js', document.baseURI).href);
  const { store } = window.__pixexls;
  store.doc.frames = []; store.addFrame(); store.addFrame();
  openPreview(store);
  await new Promise((r) => setTimeout(r, 500));
  const cv = document.querySelector('#big-preview canvas');
  const r = cv?.getBoundingClientRect();
  return { w: Math.round(r?.width || 0), h: Math.round(r?.height || 0), vw: innerWidth, vh: innerHeight, fits: !!r && r.width <= innerWidth && r.height <= innerHeight };
});
check('على الموبايل الكانفس جوه الشاشة', mobile.fits && mobile.w > 200, `${mobile.w}×${mobile.h} في ${mobile.vw}×${mobile.vh}`);
await small.screenshot({ path: '/tmp/e2e231-mobile.png' });

if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
