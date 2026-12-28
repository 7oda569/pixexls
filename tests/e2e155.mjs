// PDF signature E2E: draw once, save it, stamp it onto an exported PDF — a visible mark, and the
// panel says out loud that it is not a cryptographic signature.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile155-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(600);

const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/signature-engine.js', document.baseURI).href);
  const strokes = [
    [{ x: 40, y: 120 }, { x: 90, y: 60 }, { x: 140, y: 130 }, { x: 200, y: 70 }],
    [{ x: 210, y: 110 }, { x: 300, y: 100 }]
  ];
  const drawn = m.strokesToCanvas(strokes, 520, 200);
  const tight = m.trimToInk(drawn);
  const dataUrl = tight.canvas.toDataURL('image/png');
  const saved = m.saveSignature({ dataUrl, name: 'Mahmoud Hessen' });
  const read = m.readSignature();
  const br = m.stampBox(1000, 800, 'bottom-right');
  const tl = m.stampBox(1000, 800, 'top-left');
  const page1 = document.createElement('canvas');
  page1.width = 1000; page1.height = 800;
  const g = page1.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 800);
  const stamped = await m.stampSignature(page1, { dataUrl }, { corner: 'bottom-right', name: 'MH', date: '2026-12-28' });
  const inkAt = (x, y, w, h) => {
    const d = g.getImageData(x, y, w, h).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 240 || d[i + 1] < 240 || d[i + 2] < 240) ink += 1;
    return ink;
  };
  const cornerInk = inkAt(br.x, br.y, br.w, br.h + 40);
  const oppositeInk = inkAt(tl.x, tl.y, tl.w, tl.h);
  const emptyStamp = await m.stampSignature(document.createElement('canvas'), null, {});
  m.clearSignature();
  const afterClear = m.readSignature();
  m.saveSignature({ dataUrl, name: 'Mahmoud Hessen' });
  return {
    savedOk: saved.ok,
    readName: read?.name || '',
    trimmed: { w: tight.width, h: tight.height },
    corners: { brX: br.x, tlX: tl.x, brY: br.y, tlY: tl.y },
    stamped, cornerInk, oppositeInk, emptyStamp,
    cleared: afterClear,
    cornersList: m.CORNERS
  };
});
check('الرسم بيتحوّل صورة مقصوصة على الحبر', engine.trimmed.w < 520 && engine.trimmed.h < 200 && engine.trimmed.w > 200, `${engine.trimmed.w}×${engine.trimmed.h}`);
check('التوقيع بيتحفظ ويتقرأ بالاسم', engine.savedOk && engine.readName === 'Mahmoud Hessen', engine.readName);
check('المسح بيمسح فعلاً', engine.cleared === null, String(engine.cleared));
check('الختم بيروح للركن المطلوب (يمين تحت)', engine.stamped && engine.cornerInk > 200, `${engine.cornerInk} بكسل حبر`);
check('ومفيش حبر في الركن المقابل', engine.oppositeInk === 0, `${engine.oppositeInk} بكسل`);
check('الركنين مختلفين فعلاً', engine.corners.brX > engine.corners.tlX && engine.corners.brY > engine.corners.tlY, `${engine.corners.brX},${engine.corners.brY} مقابل ${engine.corners.tlX},${engine.corners.tlY}`);
check('بدون توقيع بيرجّع false مش بينفجر', engine.emptyStamp === false, String(engine.emptyStamp));
check('فيه أربع أركان', engine.cornersList.length === 4, engine.cornersList.join(','));

const pdf = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  const m = await import(new URL('js/engines/signature-engine.js', document.baseURI).href);
  const sig = m.readSignature();
  const plain = await buildPdf(s.doc, 0.9, {});
  const signed = await buildPdf(s.doc, 0.9, { signature: { dataUrl: sig.dataUrl, name: sig.name, corner: 'bottom-right', ratio: 0.22, date: '2026-12-28' } });
  const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
  const a = await bytes(plain);
  const b = await bytes(signed);
  const head = new TextDecoder().decode(b.slice(0, 8));
  const tail = new TextDecoder().decode(b.slice(-8));
  return { plainSize: a.length, signedSize: b.length, same: a.length === b.length && a.every((v, i) => v === b[i]), head, tail, isPdf: head.startsWith('%PDF-') && tail.includes('%%EOF') };
});
check('الـPDF بالتوقيع ملف PDF سليم', pdf.isPdf, `${pdf.head.trim()} … ${pdf.tail.trim()}`);
check('والصفحة الموقّعة مختلفة فعلاً عن غيرها', !pdf.same, `${pdf.plainSize} → ${pdf.signedSize} بايت`);

// ---- which page carries the signature, and how big ----
const perPage = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  const m = await import(new URL('js/engines/signature-engine.js', document.baseURI).href);
  const sig = m.readSignature();
  s.addPage();
  const pages = (s.doc.pages || []).length;
  const all = await buildPdf(s.doc, 0.85, { allPages: true, signature: { dataUrl: sig.dataUrl, corner: 'bottom-right', pages: 'all' } });
  const last = await buildPdf(s.doc, 0.85, { allPages: true, signature: { dataUrl: sig.dataUrl, corner: 'bottom-right', pages: 'last' } });
  const small = await buildPdf(s.doc, 0.85, { allPages: true, signature: { dataUrl: sig.dataUrl, corner: 'bottom-right', pages: 'all', ratio: 0.12 } });
  const big = await buildPdf(s.doc, 0.85, { allPages: true, signature: { dataUrl: sig.dataUrl, corner: 'bottom-right', pages: 'all', ratio: 0.4 } });
  return { pages, allSize: all.size, lastSize: last.size, smallSize: small.size, bigSize: big.size };
});
check('صفحتين: التوقيع على آخر صفحة بس بيدي ملف أصغر من كل الصفحات', perPage.pages >= 2 && perPage.lastSize < perPage.allSize, `${perPage.pages} صفحات · كلهم ${perPage.allSize} · آخر صفحة ${perPage.lastSize}`);
check('حجم التوقيع بيفرق فعلاً في الملف', perPage.bigSize > perPage.smallSize, `${perPage.smallSize} -> ${perPage.bigSize}`);

const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 700));
  const pad = document.querySelector('#ex-sign-pad');
  const use = document.querySelector('#ex-sign-use');
  const box = pad ? pad.getBoundingClientRect() : null;
  if (pad && box) {
    const fire = (type, x, y) => pad.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, pointerId: 1 }));
    fire('pointerdown', box.left + 30, box.top + 90);
    fire('pointermove', box.left + 90, box.top + 40);
    fire('pointermove', box.left + 150, box.top + 110);
    fire('pointerup', box.left + 150, box.top + 110);
  }
  document.querySelector('#ex-sign-name').value = 'Mahmoud';
  document.querySelector('#ex-sign-save').click();
  await new Promise((r) => setTimeout(r, 200));
  const saved = JSON.parse(localStorage.getItem('pixexls.signature') || 'null');
  use.checked = true;
  use.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 200));
  const opts = window.__pixexls.ui.exportOpts || {};
  const note = document.querySelector('#ex-sign-note')?.textContent || '';
  const intro = document.querySelector('.sheet')?.textContent || '';
  const corners = [...document.querySelectorAll('#ex-sign-corner option')].map((o) => o.value);
  return {
    hasPad: !!pad,
    hasSave: !!document.querySelector('#ex-sign-save'),
    savedName: saved?.name || '',
    savedBytes: (saved?.dataUrl || '').length,
    optHasSignature: !!opts.signature,
    optCorner: opts.signature?.corner || '',
    note,
    intro: intro.includes('مش توقيع رقمي') ? 'مش توقيع رقمي' : intro.slice(0, 40),
    corners,
    hasPages: !!document.querySelector('#ex-sign-pages'),
    hasSize: !!document.querySelector('#ex-sign-size'),
    pageOptions: [...document.querySelectorAll('#ex-sign-pages option')].map((o) => o.value)
  };
});
check('شيت التصدير فيه لوحة رسم وزر حفظ', panel.hasPad && panel.hasSave, '');
check('الرسم من اللوحة بيتحفظ بالاسم', panel.savedName === 'Mahmoud' && panel.savedBytes > 500, `${panel.savedName} · ${panel.savedBytes} بايت`);
check('التشيك بيحط التوقيع في خيارات التصدير', panel.optHasSignature && panel.optCorner === 'bottom-right', panel.optCorner);
check('والصفحة بتقول إنه توقيع مرئي مش مشفّر', panel.intro === 'مش توقيع رقمي', panel.intro);
check('أربع أركان في الاختيار', panel.corners.length === 4, panel.corners.join(','));
check('وفي اختيار الصفحة وحجم التوقيع', panel.hasPages && panel.hasSize && panel.pageOptions.join(',') === 'all,last,first', panel.pageOptions.join(','));

// ---- free placement: drag the signature anywhere, not just four corners ----
const free = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/signature-engine.js', document.baseURI).href);
  const box = m.placeBox(1000, 800, { x: 0.1, y: 0.2, ratio: 0.22 });
  const clamped = m.placeBox(1000, 800, { x: 1.5, y: -0.4, ratio: 0.22 });
  const cv = document.createElement('canvas');
  cv.width = 1000; cv.height = 800;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 800);
  const sig = m.readSignature();
  const ok = await m.stampSignature(cv, { dataUrl: sig.dataUrl }, { x: 0.1, y: 0.2, ratio: 0.22, name: 'MH', date: '2026-12-28' });
  const ink = (x, y, w, h) => {
    const d = g.getImageData(x, y, Math.max(1, w), Math.max(1, h)).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 240 || d[i + 1] < 240 || d[i + 2] < 240) n += 1;
    return n;
  };
  const draggedInk = ink(box.x, box.y, box.w, box.h + 40);
  const brCornerInk = ink(1000 - box.w, 800 - box.h - 40, box.w, box.h + 40);
  return { box, clamped, ok, draggedInk, brCornerInk };
});
check('المكان المسحوب بيتحوّل إحداثيات صح', Math.abs(free.box.x - 100) <= 2 && Math.abs(free.box.y - 160) <= 2, `${free.box.x},${free.box.y} · ${free.box.w}×${free.box.h}`);
check('والمكان بره الصفحة بيتقصّ لجواها', free.clamped.x <= 1000 - free.clamped.w && free.clamped.y === 0, `${free.clamped.x},${free.clamped.y}`);
check('الختم بيروح للمكان المسحوب مش للركن', free.ok && free.draggedInk > 200 && free.brCornerInk === 0, `مسحوب ${free.draggedInk} بكسل · ركن ${free.brCornerInk}`);

const pdfFree = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const { buildPdf } = await import(new URL('js/engines/pdf-writer.js', document.baseURI).href);
  const m = await import(new URL('js/engines/signature-engine.js', document.baseURI).href);
  const sig = m.readSignature();
  const cornerPdf = await buildPdf(s.doc, 0.85, { signature: { dataUrl: sig.dataUrl, corner: 'bottom-right', ratio: 0.22 } });
  const draggedPdf = await buildPdf(s.doc, 0.85, { signature: { dataUrl: sig.dataUrl, corner: 'bottom-right', ratio: 0.22, x: 0.12, y: 0.18 } });
  const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
  const a = await bytes(cornerPdf); const b = await bytes(draggedPdf);
  return { same: a.length === b.length && a.every((v, i) => v === b[i]), cornerSize: a.length, draggedSize: b.length };
});
check('الـPDF بيحترم المكان المسحوب (ملف مختلف عن الركن)', !pdfFree.same, `${pdfFree.cornerSize} → ${pdfFree.draggedSize} بايت`);

const drag = await page.evaluate(async () => {
  const prev = document.querySelector('#ex-sign-preview');
  if (!prev) return { hasPreview: false };
  const r = prev.getBoundingClientRect();
  const at = (fx, fy) => ({ clientX: r.left + r.width * fx, clientY: r.top + r.height * fy });
  const fire = (type, fx, fy) => prev.dispatchEvent(new PointerEvent(type, { ...at(fx, fy), bubbles: true, pointerId: 2 }));
  fire('pointerdown', 0.9, 0.94);
  fire('pointermove', 0.3, 0.3);
  fire('pointermove', 0.18, 0.22);
  fire('pointerup', 0.18, 0.22);
  await new Promise((res) => setTimeout(res, 150));
  const opts = window.__pixexls.ui.exportOpts || {};
  const afterDrag = { x: opts.signature?.x, y: opts.signature?.y };
  const corner = document.querySelector('#ex-sign-corner');
  corner.value = 'top-left';
  corner.dispatchEvent(new Event('change'));
  await new Promise((res) => setTimeout(res, 120));
  const afterCorner = window.__pixexls.ui.exportOpts?.signature || {};
  return { hasPreview: true, afterDrag, afterCornerHasX: afterCorner.x != null, afterCornerCorner: afterCorner.corner, note: document.querySelector('.sheet')?.textContent?.includes('المكان المسحوب') || false };
});
check('شيت التصدير فيه معاينة للصفحة', drag.hasPreview, '');
check('السحب على المعاينة بيحط مكان حر', drag.afterDrag.x != null && drag.afterDrag.x < 0.35 && drag.afterDrag.y < 0.4, `x=${drag.afterDrag.x} y=${drag.afterDrag.y}`);
check('اختيار ركن بعد السحب بيلغي المكان الحر', drag.afterCornerHasX === false && drag.afterCornerCorner === 'top-left', `corner=${drag.afterCornerCorner}`);

const honesty = await page.evaluate(async () => {
  const st = await import(new URL('js/core/status.js', document.baseURI).href);
  return {
    shipped: st.PHASE1_FEATURES.some((f) => f.id === 'pdf-sign'),
    notYet: st.NOT_YET.filter((x) => x.includes('PAdES') || x.includes('توقيع'))
  };
});
check('«توقيع مرئي» دخل الشغّال و«المشفّر» فضل في لسه', honesty.shipped && honesty.notYet.length === 1 && honesty.notYet[0].includes('PAdES'), honesty.notYet[0]?.slice(0, 60));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
