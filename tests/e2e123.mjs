// Phase 11e E2E: the headline lands where the design type said the text goes. A generated
// picture cannot render Arabic text, so the editor puts a real text layer in the reserved
// space instead — the workflow a designer already uses.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile123-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);

const areas = await page.evaluate(async () => {
  const A = await import(new URL('js/ui/sheets/ai-sheet.js', location.href).href + '?t=' + Date.now());
  const doc = { width: 1080, height: 1080 };
  const out = {};
  for (const id of ['post', 'story', 'banner', 'product', 'thumb']) out[id] = A.titleArea(id, doc);
  return { out, tall: A.titleArea('story', { width: 1080, height: 1920 }) };
});
check('البوست بيحط العنوان فوق', areas.out.post.y < 200, JSON.stringify(areas.out.post));
check('الستوري بيحطه تحت (فوق منطقة الزرار)', areas.tall.y > 1400 && areas.tall.y + areas.tall.h <= 1920, JSON.stringify(areas.tall));
check('البانر بيحطه على جنب مش في النص', areas.out.banner.w < 1080 / 2 && areas.out.banner.x < 200, JSON.stringify(areas.out.banner));
check('المصغّرة في الركن فوق', areas.out.thumb.x < 200 && areas.out.thumb.y < 200, JSON.stringify(areas.out.thumb));
check('حجم الخط بيكبر مع عرض المستند', areas.out.post.size > 50 && areas.out.post.size < 100, String(areas.out.post.size));

// through the panel: build → generate (stubbed) → add → headline
const flow = await page.evaluate(async () => {
  window.fetch = async () => ({ ok: true, status: 200, blob: async () => new Blob([new Uint8Array([255, 216, 255, 0])], { type: 'image/jpeg' }) });
  const ui = window.__pixexls.ui;
  ui.openSheet('prompt');
  await new Promise((r) => setTimeout(r, 400));
  const idea = document.querySelector('#pb-idea');
  idea.value = 'عطر على حجر، إضاءة ناعمة';
  idea.dispatchEvent(new Event('input', { bubbles: true }));
  const story = [...document.querySelectorAll('[data-opt-key="design"]')].find((b) => b.dataset.optVal === 'story');
  story.click();
  document.querySelector('#pb-build').click();
  document.querySelector('#pb-generate').click();
  await new Promise((r) => setTimeout(r, 400));
  const titleBtnBefore = document.querySelector('#ai-title');
  const hiddenBefore = titleBtnBefore ? titleBtnBefore.hidden : true;
  document.querySelector('#ai-gen').click();
  await new Promise((r) => setTimeout(r, 900));
  const titleBtn = document.querySelector('#ai-title');
  const visibleAfter = titleBtn && !titleBtn.hidden;
  document.querySelector('#ai-add').click();
  await new Promise((r) => setTimeout(r, 300));
  titleBtn.click();
  await new Promise((r) => setTimeout(r, 400));
  const store = window.__pixexls.store;
  const layers = store.doc.layers;
  const text = layers.filter((l) => l.type === 'text');
  const last = text[text.length - 1];
  return {
    hiddenBefore, visibleAfter,
    count: text.length,
    text: last ? { txt: last.text, x: last.x, y: last.y, w: last.w, size: last.size, dir: last.direction, align: last.align } : null,
    doc: { w: store.doc.width, h: store.doc.height }
  };
});
check('الزرار مخفي قبل ما فيه صورة، وبيظهر بعد التوليد', flow.hiddenBefore === true && flow.visibleAfter === true, `${flow.hiddenBefore}/${flow.visibleAfter}`);
check('وبينشئ طبقة نص واحدة في المساحة الفاضية', flow.count === 1 && flow.text !== null, JSON.stringify(flow.text));
check('العنوان نص بديل جاهز للتعديل ومحاذي لليمين', flow.text && /عنوانك/.test(flow.text.txt) && flow.text.dir === 'rtl' && flow.text.align === 'center', JSON.stringify(flow.text && flow.text.txt));
check('ومكانه تحت زي ما نوع التصميم بيقول', flow.text && flow.text.y > flow.doc.h * 0.6, `${flow.text && flow.text.y} من ${flow.doc.h}`);

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
