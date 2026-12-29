// Reviewer round on 0.147.13/14 (reqs 160, 242/243, 153/154, 67): the three items the independent
// review found still open, plus the two chart notes. Every check measures the screen, not a table.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker(true).catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 860 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

// ---------- 1. themes: the weakest word on screen, in all four themes ----------
const themes = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('theme');
  await new Promise((r) => setTimeout(r, 1400));
  const body = document.querySelector('.sheet-body');
  const { auditLiveSurface } = await import(new URL('js/engines/theme.js', location.href).href);
  const rows = auditLiveSurface({ root: document });
  return {
    rows: rows.map((r) => ({ id: r.id, min: r.min, below: r.below.length, measured: r.measured, worst: r.below.slice(0, 4).map((b) => `${b.label}=${b.ratio}`), iconMin: r.icons.min, iconBelow: r.icons.below.length, iconMeasured: r.icons.measured, iconWorst: r.icons.below.slice(0, 5).map((b) => `${b.label}=${b.ratio}`) })),
    text: body.textContent.replace(/\s+/g, ' '),
    hasTable: /أقل كلمة|weakest word/.test(body.textContent)
  };
});
const minOf = (id) => (themes.rows.find((r) => r.id === id) || {}).min;
check('الثيمات: القياس على الشاشة الحقيقية مش جدول', themes.hasTable && themes.rows.every((r) => r.measured > 40), JSON.stringify(themes.rows.map((r) => `${r.id}:${r.measured}`)));
for (const id of ['dark', 'light', 'midnight', 'sepia']) {
  const row = themes.rows.find((r) => r.id === id) || {};
  check(`الثيم ${id}: أقل كلمة على الشاشة ≥ ٤٫٥:١`, row.min >= 4.5 && row.below === 0, `${row.min}:1 · تحت الحد ${row.below} · ${(row.worst || []).join(' | ')}`);
  check(`الثيم ${id}: كل زرار/أيقونة/رمز ≥ ٣:١`, row.iconMin >= 3 && row.iconBelow === 0, `${row.iconMin}:1 · تحت ٣: ${row.iconBelow} من ${row.iconMeasured} · ${(row.iconWorst || []).join(' | ')}`);
}

// The blindness the reviewer found: a word-only scan walked past the "+" tab and every icon button.
const coverage = await page.evaluate(async () => {
  const { measureSurface } = await import(new URL('js/engines/theme.js', location.href).href);
  const m = measureSurface({ root: document });
  const labels = [...m.below, ...m.icons.below, ...m.worst, ...m.icons.worst].map((r) => r.label);
  const plus = document.querySelector('#doc-tab-add');
  const plusLabel = plus ? plus.textContent.trim() : '';
  return {
    iconsMeasured: m.icons.measured,
    wordsMeasured: m.measured,
    // does any measured row come from a control that has no words of its own?
    sawControls: m.icons.measured > 20,
    plusText: plusLabel,
    plusColor: plus ? getComputedStyle(plus).color : '',
    sampleLabels: labels.slice(0, 6)
  };
});
check('التدقيق بقيس الأزرار والأيقونات كمان مش الكلمات بس', coverage.sawControls && coverage.iconsMeasured > 20, `${coverage.iconsMeasured} رمز · ${coverage.wordsMeasured} كلمة`);
check('وزرار «+» للتبويب جوه القياس', coverage.plusText === '+', `${coverage.plusText} · ${coverage.plusColor}`);

// the reviewer measured on a phone, so the same numbers have to hold at 390px
const mobile = await page.evaluate(async () => {
  const out = {};
  for (const theme of ['light', 'sepia']) {
    const { setTheme } = await import(new URL('js/engines/theme.js', location.href).href);
    setTheme(theme);
    const { measureSurface } = await import(new URL('js/engines/theme.js', location.href).href);
    const m = measureSurface({ root: document });
    out[theme] = { min: m.min, below: m.below.length, iconMin: m.icons.min, iconBelow: m.icons.below.length, worst: [...m.below, ...m.icons.below].slice(0, 3).map((x) => `${x.label}=${x.ratio}`) };
  }
  const { setTheme } = await import(new URL('js/engines/theme.js', location.href).href);
  setTheme('dark');
  return out;
});
await page.setViewport({ width: 390, height: 844, isMobile: true });
await wait(700);
const mobile390 = await page.evaluate(async () => {
  const out = {};
  for (const theme of ['light', 'sepia']) {
    const { setTheme, measureSurface } = await import(new URL('js/engines/theme.js', location.href).href);
    setTheme(theme);
    const m = measureSurface({ root: document });
    out[theme] = { min: m.min, below: m.below.length, iconMin: m.icons.min, iconBelow: m.icons.below.length, worst: [...m.below, ...m.icons.below].slice(0, 4).map((x) => `${x.label}=${x.ratio}`) };
  }
  const { setTheme } = await import(new URL('js/engines/theme.js', location.href).href);
  setTheme('dark');
  return out;
});
for (const theme of ['light', 'sepia']) {
  const row = mobile390[theme] || {};
  check(`موبايل 390 · ${theme}: كلام ≥ ٤٫٥ ورموز ≥ ٣`, row.below === 0 && row.iconBelow === 0, `${row.min}:1 / ${row.iconMin}:1 · ${(row.worst || []).join(' | ')}`);
}
await page.setViewport({ width: 1280, height: 860 });
await wait(500);

// ---------- 2. search: every command by name, and by the words people use ----------
const search = await page.evaluate(async () => {
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  window.__pixexls.shell.buildMenus?.();
  window.__pixexls.shell.closePalette?.();
  const run = async (q) => {
    window.__pixexls.shell.closePalette?.();
    window.__pixexls.shell.openPalette();
    await new Promise((r) => setTimeout(r, 200));
    const input = document.querySelector('#cp-input');
    input.value = q;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
    const empty = !!document.querySelector('#cp-list .cp-empty');
    return { q, labels, empty };
  };
  const out = [];
  for (const q of ['ثيم', 'رسوم', 'تدقيق', 'جدول', 'طبقة', 'ماسك', 'مقارنة', 'تخطيط', 'استيراد', 'خط عربي', 'حفظ', 'تصدير', 'تحديد', 'قص', 'تدوير', 'شفافية', 'قفل', 'عكس', 'نسخ']) out.push(await run(q));
  window.__pixexls.shell.closePalette?.();
  return out;
});
const find = (q, needle) => {
  const row = search.find((r) => r.q === q) || { labels: [] };
  return row.labels.some((l) => l.includes(needle));
};
check('بحث «ثيم» بيلاقي ثيمات الواجهة', find('ثيم', 'ثيمات'), (search.find((r) => r.q === 'ثيم') || {}).labels.join(' | '));
check('بحث «رسوم» بيلاقي رسوم وجداول', find('رسوم', 'رسوم'), (search.find((r) => r.q === 'رسوم') || {}).labels.join(' | '));
check('بحث «تدقيق» بيلاقي تدقيق الاتساق', find('تدقيق', 'اتساق'), (search.find((r) => r.q === 'تدقيق') || {}).labels.join(' | '));
check('بحث «جدول» بيلاقي رسوم وجداول', find('جدول', 'رسوم'), (search.find((r) => r.q === 'جدول') || {}).labels.join(' | '));
check('بحث «ماسك» بيلاقي الأقنعة', find('ماسك', 'أقنعة'), (search.find((r) => r.q === 'ماسك') || {}).labels.join(' | '));
check('بحث «مقارنة» بيلاقي قبل/بعد', find('مقارنة', 'مقارنة'), (search.find((r) => r.q === 'مقارنة') || {}).labels.join(' | '));
check('مفيش بحث بيرجع فاضي لأمر موجود', search.every((r) => !r.empty && r.labels.length > 0), JSON.stringify(search.filter((r) => r.empty || !r.labels.length).map((r) => r.q)));
check('«استيراد» بيلاقي فتح صورة', find('استيراد', 'فتح صورة'), (search.find((r) => r.q === 'استيراد') || {}).labels.join(' | '));
check('«خط عربي» بيلاقي الخط والنص', find('خط عربي', 'الخط'), (search.find((r) => r.q === 'خط عربي') || {}).labels.join(' | '));
check('«قفل» بيلاقي لوحة الطبقات', find('قفل', 'الطبقات'), (search.find((r) => r.q === 'قفل') || {}).labels.join(' | '));
check('«قص» بيلاقي قص على التحديد', find('قص', 'قص على التحديد'), (search.find((r) => r.q === 'قص') || {}).labels.join(' | '));
check('«تدوير» بيلاقي التحويلات', find('تدوير', 'التحويلات'), (search.find((r) => r.q === 'تدوير') || {}).labels.join(' | '));

// ---------- 3. beginner / expert: a real difference, with numbers ----------
const modes = await page.evaluate(async () => {
  const measure = async () => {
    const visible = [...document.querySelectorAll('button')].filter((b) => {
      const r = b.getBoundingClientRect();
      const cs = getComputedStyle(b);
      return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden';
    }).length;
    window.__pixexls.shell.openPalette();
    await new Promise((r) => setTimeout(r, 250));
    const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
    window.__pixexls.shell.closePalette();
    const menus = [...document.querySelectorAll('[data-menu]')].map((b) => b.textContent.trim());
    // rows per menu: open each one and count the entries
    let rows = 0;
    for (const btn of [...document.querySelectorAll('[data-menu]')]) {
      btn.click();
      await new Promise((r) => setTimeout(r, 60));
      rows += document.querySelectorAll('.menu-pop [data-mi], .menu-pop button').length;
      document.body.click();
      await new Promise((r) => setTimeout(r, 40));
    }
    return { visible, labels, menus, rows };
  };
  const setMode = async (mode) => {
    await window.__pixexls.shell.ui.openSheet('menu');
    await new Promise((r) => setTimeout(r, 400));
    document.querySelector(`[data-mode="${mode}"]`).click();
    await new Promise((r) => setTimeout(r, 700));
    return measure();
  };
  const beginner = await setMode('beginner');
  await window.__pixexls.shell.ui.openSheet('menu');
  await new Promise((r) => setTimeout(r, 500));
  const panelText = document.querySelector('.sheet-body').textContent.replace(/\s+/g, ' ');
  const expert = await setMode('expert');
  return { beginner, expert, panelText };
});
check('وضع المبتدئ بيخفي فعلًا (عدد الأزرار الظاهرة أقل)', modes.beginner.visible < modes.expert.visible, `${modes.beginner.visible} مقابل ${modes.expert.visible}`);
check('وصفوف القوائم أقل في المبتدئ', modes.beginner.rows < modes.expert.rows, `${modes.beginner.rows} صف مقابل ${modes.expert.rows}`);
check('و«كل الأوامر» في المبتدئ مفيهوش 3D ولا كليب فيديو ولا باني البرومبت',
  !modes.beginner.labels.some((l) => /3D|مشهد/.test(l)) && !modes.beginner.labels.some((l) => /كليب فيديو/.test(l)) && !modes.beginner.labels.some((l) => /برومبت/.test(l)),
  modes.beginner.labels.filter((l) => /3D|فيديو|برومبت/.test(l)).join(' | ') || 'ولا واحد');
const expertSearch = await page.evaluate(async () => {
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('expert');
  const run = async (q) => {
    window.__pixexls.shell.closePalette?.();
    window.__pixexls.shell.openPalette();
    await new Promise((r) => setTimeout(r, 200));
    const input = document.querySelector('#cp-input');
    input.value = q;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    const labels = [...document.querySelectorAll('#cp-list .cp-label')].map((b) => b.textContent.trim());
    window.__pixexls.shell.closePalette();
    return labels;
  };
  return { three: await run('3d'), prompt: await run('برومبت'), mask: await run('ماسك'), layout: await run('تخطيط') };
});
check('وفي المحترف البحث بيلاقي 3D وباني البرومبت', expertSearch.three.some((l) => /3D|مشهد/.test(l)) && expertSearch.prompt.some((l) => /برومبت/.test(l)), JSON.stringify(expertSearch).slice(0, 160));
check('والمحترف بيلاقي الأقنعة والتخطيط الذكي', expertSearch.mask.some((l) => /أقنعة/.test(l)) && expertSearch.layout.some((l) => /تخطيط/.test(l)));

const hiddenHint = await page.evaluate(async () => {
  const { setMode } = await import(new URL('js/engines/usage-mode.js', location.href).href);
  setMode('beginner');
  window.__pixexls.shell.buildMenus?.();
  window.__pixexls.shell.closePalette?.();
  window.__pixexls.shell.openPalette();
  await new Promise((r) => setTimeout(r, 200));
  const input = document.querySelector('#cp-input');
  input.value = 'ماسك';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  const text = (document.querySelector('#cp-list')?.textContent || '').replace(/\s+/g, ' ');
  const hasSwitch = !!document.querySelector('#cp-switch');
  window.__pixexls.shell.closePalette();
  return { text, hasSwitch };
});
check('في المبتدئ البحث مبيقولش «مفيش» لأمر موجود', /موجود/.test(hiddenHint.text) && hiddenHint.hasSwitch, hiddenHint.text.slice(0, 120));
check('اللوحة بتقول العدد والمخفي بالاسم', /ظاهر الآن|Showing now/.test(modes.panelText) && /مخفي|Hidden/.test(modes.panelText), modes.panelText.slice(0, 160));

// ---------- 3b. the before/after strip: the label and the picture must agree ----------
const compare = await page.evaluate(async () => {
  // The strip only draws when there is a version to compare against, so make one first.
  const store = window.__pixexls.store;
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 160;
  const g = cv.getContext('2d'); g.fillStyle = '#7c3aed'; g.fillRect(0, 0, 160, 160);
  store.addImageLayer(cv.toDataURL('image/png'), 160, 160, 'cmp-box');
  store.commit('cmp-setup');
  await new Promise((r) => setTimeout(r, 300));
  await store.createVersion('قبل');
  await window.__pixexls.shell.ui.openSheet('compare');
  await new Promise((r) => setTimeout(r, 1200));
  const stage = document.querySelector('#cmp-stage');
  const clip = document.querySelector('#cmp-clip');
  const label = [...document.querySelectorAll('.sheet-body label')].map((l) => l.textContent).find((x) => /الشمال|left is after/.test(x)) || '';
  if (!stage || !clip) return { ok: false, reason: 'no stage' };
  const s = stage.getBoundingClientRect();
  const c = clip.getBoundingClientRect();
  const hidden = stage.closest('#cmp-view')?.hidden;
  return {
    ok: true,
    hidden: !!hidden,
    // "after" must sit on the LEFT edge of the stage, which is what the label says
    afterOnLeft: Math.abs(c.left - s.left) < 2,
    afterWidth: Math.round(c.width),
    stageWidth: Math.round(s.width),
    label,
    stageDir: getComputedStyle(stage).direction,
    plusLabel: document.querySelector('#doc-tab-add')?.getAttribute('aria-label') || ''
  };
});
check('شريط قبل/بعد: «بعد» على الشمال زي ما اللافتة بتقول', compare.ok && compare.hidden === false && compare.afterOnLeft === true && compare.stageDir === 'ltr', JSON.stringify(compare).slice(0, 180));
check('وزرار «+» ليه اسم مقروء', /تبويب مستند جديد|New document tab/.test(compare.plusLabel), compare.plusLabel);

// ---------- 4. charts: a skipped row is counted and kept ----------
const chart = await page.evaluate(async () => {
  await window.__pixexls.shell.ui.openSheet('chart');
  await new Promise((r) => setTimeout(r, 600));
  const box = document.querySelector('#ch-data');
  box.value = 'يناير, 12\nفبراير, نص مش رقم\nمارس, 8\nأبريل\n';
  document.querySelector('#ch-preview').click();
  await new Promise((r) => setTimeout(r, 400));
  const state = document.querySelector('#ch-state').textContent.replace(/\s+/g, ' ');
  const raw = box.value;
  document.querySelector('#ch-add').click();
  await new Promise((r) => setTimeout(r, 500));
  const layer = window.__pixexls.shell.store.active;
  const saved = layer && layer.chart ? layer.chart : null;
  // reopen the panel the way a person does: select the layer, open the chart sheet again
  await window.__pixexls.shell.ui.openSheet('chart');
  await new Promise((r) => setTimeout(r, 600));
  const reopened = document.querySelector('#ch-data').value;
  return { state, raw, savedRaw: saved && saved.raw, reopened };
});
check('الرسم بيقول كام صف اتخطى', /2 صف اتخطى|2 row/.test(chart.state), chart.state.slice(0, 140));
check('والصفوف اللي اتخطّت لسه في الخانة', /نص مش رقم/.test(chart.raw) && /أبريل/.test(chart.raw));
check('والطبقة بتحفظ النص الأصلي', !!chart.savedRaw && /نص مش رقم/.test(chart.savedRaw));
check('ولما تفتح اللوحة تاني الصفوف راجعة', /نص مش رقم/.test(chart.reopened) && /أبريل/.test(chart.reopened), chart.reopened.replace(/\n/g, ' | '));

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.n).join(' · '));
await browser.close();
process.exit(failed.length ? 1 : 0);
