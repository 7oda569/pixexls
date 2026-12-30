// Upload checks at the panels (req. 336): a file that says .png in its name but carries HTML in its
// bytes must be refused where the user picks it, with the reason on screen. The real image still goes
// through, so the check is a filter and not a wall.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A real 1x1 PNG, and an HTML page wearing the same extension.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
writeFileSync('/tmp/real.png', PNG);
writeFileSync('/tmp/fake.png', Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>'));

// The 3D panel needs a real WebGL context; headless Chrome only has one with swiftshader turned on.
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await page.evaluate(() => { document.getElementById('first-run')?.remove(); localStorage.setItem('pixexls.theme.v1', 'dark'); });

const openSheet = async (kind) => {
  await page.evaluate((k) => window.__pixexls.shell.ui.openSheet(k), kind);
  await page.waitForFunction(() => document.getElementById('sheet')?.hidden === false, { timeout: 15000 });
  await wait(500);
};
const upload = async (sel, path) => {
  const input = await page.$(sel);
  if (!input) return false;
  await input.uploadFile(path);
  await wait(1200);
  return true;
};

// Reference panel: fake image refused, real image accepted.
await openSheet('reference');
check('لوحة المرجع فيها خانة ملف', await upload('#ref-file', '/tmp/fake.png'));
const refFake = await page.evaluate(() => document.querySelector('#ref-state')?.textContent || '');
check('المرجع بيرفض ملف اسمه png وجواه HTML', /مش عارف نوع الملف/.test(refFake), refFake.slice(0, 70));
await upload('#ref-file', '/tmp/real.png');
const refReal = await page.evaluate(() => document.querySelector('#ref-state')?.textContent || '');
check('المرجع بيقبل صورة حقيقية', !/مش عارف نوع الملف/.test(refReal), refReal.slice(0, 70));

// OCR panel: same bytes, same refusal, before the recogniser is ever started.
await openSheet('ocr');
check('لوحة OCR فيها خانة ملف', await upload('#ocr-file', '/tmp/fake.png'));
const ocrFake = await page.evaluate(() => document.querySelector('#ocr-status')?.textContent || '');
check('OCR بيرفض ملف اسمه png وجواه HTML', /مش عارف نوع الملف/.test(ocrFake), ocrFake.slice(0, 70));

// Asset panel: a smart object whose source is gone gets a relink input; a renamed page must be refused
// there too, with the reason on the panel's own summary line.
const smartId = await page.evaluate(() => {
  const store = window.__pixexls.store;
  const cv = document.createElement('canvas'); cv.width = 40; cv.height = 40;
  const c = cv.getContext('2d'); c.fillStyle = '#4fd1c5'; c.fillRect(0, 0, 40, 40);
  const layer = store.addImageLayer(cv.toDataURL('image/png'), 40, 40, 'سماورت');
  store.updateLayer(layer.id, { smartId: 'gone-source' }, { label: 'smart', coalesce: false });
  return layer.id;
});
await openSheet('assets');
await wait(1200);
const hasInput = await page.$(`[data-ah-file="${smartId}"]`);
check('لوحة الأصول عرضت خانة ربط لطبقة مصدرها ضايع', !!hasInput);
if (hasInput) {
  await hasInput.uploadFile('/tmp/fake.png');
  await page.evaluate((id) => document.querySelector(`[data-ah-relink="${id}"]`)?.click(), smartId);
  await wait(1200);
  const sum = await page.evaluate(() => document.querySelector('#ah-summary')?.textContent || '');
  check('لوحة الأصول بترفض ملف اسمه png وجواه HTML', /مش عارف نوع الملف/.test(sum), sum.slice(0, 70));
}

// Face swap: both photos are checked before anything is sent anywhere.
await openSheet('faceSwap');
check('لوحة تبديل الوش فيها خانتين', !!(await page.$('#fs-face')) && !!(await page.$('#fs-target')));
// The warning has to be visible where the photos are picked, not buried in a policy page.
const warn = await page.evaluate(() => {
  const el = document.querySelector('#fs-external');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { text: el.textContent || '', visible: el.offsetParent !== null && r.height > 8, before: el.compareDocumentPosition(document.querySelector('#fs-face')) & Node.DOCUMENT_POSITION_FOLLOWING ? true : false };
});
const retention = await page.evaluate(() => {
  const el = document.querySelector('#fs-retention');
  if (!el) return null;
  return { text: el.textContent || '', visible: el.offsetParent !== null && el.getBoundingClientRect().height > 6 };
});
check('وسطر الاحتفاظ عند المزوّد ظاهر كمان', !!retention && retention.visible && /مش في إيدنا نمسحه/.test(retention.text), (retention && retention.text || '').slice(0, 60));
check('تحذير المزوّد الخارجي ظاهر فوق خانات الرفع', !!warn && warn.visible && warn.before && /Hugging Face/.test(warn.text), (warn && warn.text || '').slice(0, 60));
await (await page.$('#fs-face')).uploadFile('/tmp/fake.png');
await wait(900);
// The refusal has to be visible before any button is pressed, and Start must be off while it stands.
const early = await page.evaluate(() => ({
  err: document.querySelector('#fs-error')?.textContent || '',
  goDisabled: !!document.querySelector('#fs-go')?.disabled
}));
check('تبديل الوش بيرفض المزيف لحظة الاختيار (قبل أي ضغط)', /مش عارف نوع الملف/.test(early.err), early.err.slice(0, 70));
check('وزرار «ابدأ التبديل» مقفول والخانة غلط', early.goDisabled === true);
await (await page.$('#fs-face')).uploadFile('/tmp/real.png');
await wait(900);
const fixed = await page.evaluate(() => ({
  err: document.querySelector('#fs-error')?.textContent || '',
  goDisabled: !!document.querySelector('#fs-go')?.disabled
}));
check('ولما الصورة تبقى سليمة الزرار بيتفتح', fixed.goDisabled === false, fixed.err.slice(0, 40));
await (await page.$('#fs-target')).uploadFile('/tmp/fake.png');
await wait(900);
const badTarget = await page.evaluate(() => ({ err: document.querySelector('#fs-error')?.textContent || '', goDisabled: !!document.querySelector('#fs-go')?.disabled }));
check('ونفس الحكم على الصورة الهدف', /مش عارف نوع الملف/.test(badTarget.err) && badTarget.goDisabled === true, badTarget.err.slice(0, 60));
await (await page.$('#fs-target')).uploadFile('/tmp/real.png');
await wait(900);

// 3D panel: the model, the texture, the normal map and the environment photo all read bytes.
await openSheet('scene3d');
await (await page.$('#sd-tex-file')).uploadFile('/tmp/fake.png');
await wait(900);
const texMsg = await page.evaluate(() => document.querySelector('#sd-tex-name')?.textContent || '');
check('3D بيرفض خامة مزيفة', /مش عارف نوع الملف/.test(texMsg), texMsg.slice(0, 60));
await (await page.$('#sd-file')).uploadFile('/tmp/fake.png');
await wait(900);
const glbMsg = await page.evaluate(() => document.querySelector('#sd-model')?.textContent || '');
check('3D بيرفض موديل .glb مش حقيقي', /مش عارف نوع الملف|نوع الملف مش مسموح/.test(glbMsg), glbMsg.slice(0, 60));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ').slice(0, 120));
await browser.close();

// No WebGL: the 3D panel cannot preview anything, so its controls must not look usable. A button that
// opens a file picker and then does nothing is worse than one that is visibly off.
const noGl = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-3d-apis'] });
const p2 = await noGl.newPage();
await p2.setViewport({ width: 1280, height: 900 });
await p2.setBypassServiceWorker().catch(() => {});
await p2.goto(BASE + '/', { waitUntil: 'load' });
await p2.waitForFunction(() => window.__pixexls?.shell, { timeout: 30000 });
await p2.evaluate(() => { document.getElementById('first-run')?.remove(); window.__pixexls.shell.ui.openSheet('scene3d'); });
await p2.waitForFunction(() => document.getElementById('sheet')?.hidden === false, { timeout: 15000 });
await wait(800);
const off = await p2.evaluate(() => ({
  note: document.querySelector('#sd-note')?.textContent || '',
  // The panel's close button stays usable on purpose: it is the way out.
  disabled: [...document.querySelectorAll('#sheet button')].filter((b) => b.id !== 'sheet-close' && b.disabled).length,
  total: [...document.querySelectorAll('#sheet button')].filter((b) => b.id !== 'sheet-close').length
}));
check('من غير WebGL: اللوحة بتقول السبب', /WebGL/.test(off.note), off.note.slice(0, 60));
check('من غير WebGL: الزراير كلها متقفلة', off.total > 0 && off.disabled === off.total, `${off.disabled}/${off.total}`);
await noGl.close();
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
