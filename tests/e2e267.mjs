// Rule: nothing fixed or floating may cover panel content. Banners sit under the panel, the toast
// parks above it, and anything that still renders above it reserves its height inside the panel.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function run(width, height, label) {
  const page = await browser.newPage();
  await page.setBypassServiceWorker(true).catch(() => {});
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  await page.setViewport({ width, height, isMobile: width < 600 });
  await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
  await page.evaluate(() => document.querySelector('#fr-skip')?.click());
  await wait(600);

  const out = await page.evaluate(async () => {
    const ui = window.__pixexls.ui;
    // A real recovery banner, exactly as main.js builds it, so the layering is what is measured.
    const b = document.createElement('div');
    b.className = 'recovery-banner';
    b.id = 'recovery-banner';
    b.innerHTML = `<div class="rb-text">نسخة محفوظة</div><div class="rb-actions"><button class="rb-btn primary" id="rb-restore">استرجاع النسخة</button></div>`;
    document.body.appendChild(b);
    ui.reserveFloaters();
    // With the banner on the bottom edge and no panel open, a toast must not sit on the banner.
    ui.toast('رسالة تجريبية', true);
    await new Promise((r) => setTimeout(r, 200));
    const t0 = document.querySelector('#toast').getBoundingClientRect();
    const b0 = b.getBoundingClientRect();
    const toastOnBanner = Math.min(t0.bottom, b0.bottom) - Math.max(t0.top, b0.top) > 1 &&
      Math.min(t0.right, b0.right) - Math.max(t0.left, b0.left) > 1;
    ui.hideToast();
    await ui.openSheet('guide');
    await new Promise((r) => setTimeout(r, 400));
    const sheet = document.querySelector('.sheet');
    const sr = sheet.getBoundingClientRect();
    const sheetZ = Number(getComputedStyle(sheet).zIndex);
    const bannerZ = Number(getComputedStyle(b).zIndex);
    // Sample the whole panel: nothing that is not the panel may sit on top of any of it.
    const covered = [];
    for (let y = sr.top + 8; y < sr.bottom - 4; y += Math.max(24, (sr.height - 12) / 12)) {
      for (let x = sr.left + 12; x < sr.right - 12; x += Math.max(40, (sr.width - 24) / 8)) {
        const el = document.elementFromPoint(x, y);
        if (!el || !(el === sheet || sheet.contains(el))) covered.push(`${Math.round(x)},${Math.round(y)}:${el?.className || el?.id || el?.tagName}`);
      }
    }
    // The toast while a panel is open: readable, and outside the panel's box.
    ui.toast('رسالة تجريبية', true);
    await new Promise((r) => setTimeout(r, 200));
    const toast = document.querySelector('.toast');
    const tr = toast.getBoundingClientRect();
    const toastOverlaps = Math.min(tr.bottom, sr.bottom) - Math.max(tr.top, sr.top) > 1 && tr.width > 0;
    const toastVisible = !toast.hidden && tr.height > 0;
    const toastInside = tr.top >= sr.top - 1 && tr.bottom <= sr.bottom + 1;
    ui.hideToast();
    // A notice that really does render above the panel must reserve its height inside it.
    const fake = document.createElement('div');
    fake.id = 'zz-float-probe';
    fake.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:56px;z-index:9000;background:#000';
    document.body.appendChild(fake);
    ui.reserveFloaters();
    await new Promise((r) => setTimeout(r, 60));
    const body = sheet.querySelector('.sheet-body');
    const reserved = parseFloat(getComputedStyle(body).paddingBottom) || 0;
    const safe = parseFloat(getComputedStyle(sheet).getPropertyValue('--safe-b')) || 0;
    fake.remove();
    ui.reserveFloaters();
    const reservedAfter = parseFloat(getComputedStyle(body).paddingBottom) || 0;
    // Closing the panel gives the banner back, and its button is the thing at that point.
    ui.closeSheet();
    await new Promise((r) => setTimeout(r, 250));
    const btn = document.querySelector('#rb-restore');
    const br = btn.getBoundingClientRect();
    const onTop = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
    b.remove();
    return {
      toastOnBanner,
      sheetZ, bannerZ, covered: covered.slice(0, 3), coveredCount: covered.length,
      toastVisible, toastOverlaps, toastInside,
      reserved, reservedAfter, safe,
      bannerReachable: onTop === btn || btn.contains(onTop),
      sheetH: getComputedStyle(document.documentElement).getPropertyValue('--sheet-h').trim()
    };
  });

  check(`${label}: التوست مش بيركب على البانر`, out.toastOnBanner === false, String(out.toastOnBanner));
  check(`${label}: البانر تحت اللوحة في الترتيب`, out.bannerZ < out.sheetZ, `banner ${out.bannerZ} < sheet ${out.sheetZ}`);
  check(`${label}: مفيش أي حاجة فوق محتوى اللوحة`, out.coveredCount === 0, out.covered.join(' | '));
  check(`${label}: التوست بيظهر فوق اللوحة ومش فوقاها`, out.toastVisible && !out.toastOverlaps && !out.toastInside, JSON.stringify({ v: out.toastVisible, o: out.toastOverlaps, i: out.toastInside }));
  check(`${label}: أي عنصر طافي فوق اللوحة بيحجز مساحته جوّاها`, out.reserved >= 20 + 56, `padding ${out.reserved} vs 20 + 56`);
  check(`${label}: والحجز بيرجع صفر لما يختفي`, out.reservedAfter <= 21, String(out.reservedAfter));
  check(`${label}: البانر رجع يتضغط بعد ما اللوحة اتقفلت`, out.bannerReachable === true);
  check(`${label}: مفيش أخطاء صفحة`, errs.length === 0, errs.slice(0, 2).join(' | '));
  await page.close();
}

await run(390, 844, '٣٩٠');
await run(1280, 900, 'ديسكتوب');

const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
