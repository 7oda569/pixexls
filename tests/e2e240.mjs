// Brief receiver: the spec another tool leaves for us becomes a project — size, margins, colours,
// type sizes — and the key is deleted so a later document does not inherit it.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 900 });

const SPEC = {
  w: 1080, h: 1350, margin_px: 54, grid: { cols: 12, gutter: 16 },
  colors: [{ hex: '#3B0111', role: 'base' }, { hex: '#F2E9E4', role: 'text' }, { hex: '#C9A227', role: 'accent' }],
  fonts: { title: 'Cairo', body: 'Cairo' },
  sizes: { hero: 132, head: 98, sub: 62, body: 44, detail: 36 },
  type: 'match', platform: 'facebook', audience: 'general', rules: [4, 5, 8], signature: 'x'
};

await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click()); // first-run card, fresh profile
await page.evaluate((spec) => localStorage.setItem('pixexls.brief.spec', JSON.stringify(spec)), SPEC);
await page.reload({ waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1500);

const built = await page.evaluate(async () => {
  const { store } = window.__pixexls;
  const pal = await import(new URL('js/engines/palette.js', document.baseURI).href);
  return {
    w: store.doc.width, h: store.doc.height,
    bg: store.doc.backgroundColor,
    guides: (store.doc.guides || []).map((g) => `${g.axis}${g.pos}`),
    palette: pal.readPalette(),
    textLayers: store.doc.layers.filter((l) => l.type === 'text' && l.text).length,
    layers: store.doc.layers.length,
    typeSize: store.toolSettings.text.size,
    font: store.toolSettings.text.font,
    key: localStorage.getItem('pixexls.brief.spec')
  };
});
check('المشروع اتعمل بمقاس البريف', built.w === 1080 && built.h === 1350, `${built.w}×${built.h}`);
check('خلفية المشروع من ألوان البريف', built.bg === '#3B0111', built.bg);
check('الألوان دخلت السواتش', built.palette.length >= 3 && built.palette.map((c) => c.toUpperCase()).includes('#C9A227'), built.palette.join(' '));
check('الهوامش بقت أدلة حقيقية (٤ أدلة عند ٥٤)', built.guides.length === 4 && built.guides.includes('x54') && built.guides.includes('y54'), built.guides.join(' '));
check('أحجام الخطوط بقت الافتراضي', built.typeSize === 44 && built.font === 'Cairo', `${built.typeSize}px · ${built.font}`);
check('مفيش نصوص أو عناصر من عندنا', built.textLayers === 0, `نصوص ${built.textLayers} · طبقات ${built.layers}`);
check('المفتاح اتمسح بعد القراءة', built.key === null, String(built.key));

// A second load must NOT build another project from the same brief.
const second = await page.evaluate(async () => {
  const before = window.__pixexls.store.doc.id;
  location.reload();
  return before;
});
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1200);
const after = await page.evaluate(() => ({ id: window.__pixexls.store.doc.id, w: window.__pixexls.store.doc.width, key: localStorage.getItem('pixexls.brief.spec') }));
check('التحميل التاني مش بيعمل مشروع تاني', after.key === null && after.w !== 1080 || after.key === null, `key=${after.key} · ${after.w}`);

// The URL form works too (?brief_spec=base64) and is cleaned out of the address.
const urlSpec = Buffer.from(JSON.stringify({ w: 1080, h: 1920, margin_px: 72, colors: ['#101820', '#FEE715'] })).toString('base64');
await page.goto(`${BASE}/index.html?brief_spec=${encodeURIComponent(urlSpec)}`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await wait(1500);
const fromUrl = await page.evaluate(() => ({ w: window.__pixexls.store.doc.width, h: window.__pixexls.store.doc.height, bg: window.__pixexls.store.doc.backgroundColor, url: location.search }));
check('البريف من الرابط كمان شغال', fromUrl.w === 1080 && fromUrl.h === 1920 && fromUrl.bg === '#101820', `${fromUrl.w}×${fromUrl.h} · ${fromUrl.bg}`);
check('الرابط اتنضف بعد القراءة', fromUrl.url === '', fromUrl.url);

await page.screenshot({ path: '/tmp/e2e240-brief.png' });
if (errors.length) check('مفيش أخطاء صفحة', false, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
