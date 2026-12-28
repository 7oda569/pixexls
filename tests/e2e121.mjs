import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Phase 11c E2E: design-type templates. A designer's brief per format — where the subject
// sits, where text goes, the ratio the platform wants — plus a realism clause so the result
// reads as a photograph, not as an "AI image". Kept short: prompt length is credit.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile121-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(700);

const built = await page.evaluate(async () => {
  const P = await import(new URL('js/engines/prompt-engine.js', location.href).href + '?t=' + Date.now());
  const idea = 'كوب قهوة على طاولة خشب، إضاءة دافئة، غروب';
  const out = {};
  for (const d of P.DESIGN_TYPES) {
    const r = P.buildPrompt(idea, { design: d.id, style: 'photo', shot: 'wide', background: 'clean' });
    out[d.id] = { ok: r.ok, ratio: r.ratio, prompt: r.prompt, negative: r.negative, len: r.prompt.length, notes: r.notes };
  }
  const explicit = P.buildPrompt(idea, { design: 'story', ratio: '1:1', style: 'photo' });
  const flat = P.buildPrompt(idea, { design: 'post', style: 'flat' });
  return { out, explicit, flat, types: P.DESIGN_TYPES.map((d) => d.id) };
});
check('خمسة أنواع تصميم موجودة وكلها بتشتغل', built.types.length === 5 && Object.values(built.out).every((r) => r.ok), built.types.join(' · '));
check('كل نوع بيجيب النسبة بتاعته', built.out.post.ratio === '4:5' && built.out.story.ratio === '9:16' && built.out.banner.ratio === '16:9' && built.out.product.ratio === '1:1' && built.out.thumb.ratio === '16:9', JSON.stringify(Object.fromEntries(Object.entries(built.out).map(([k, v]) => [k, v.ratio]))));
check('البوست بيحجز مساحة للعنوان فوق', /negative space in the upper third/.test(built.out.post.prompt), built.out.post.prompt.slice(0, 80));
check('الستوري بيحجز مساحة للزرار تحت', /space at the bottom for a button/.test(built.out.story.prompt), built.out.story.prompt.slice(0, 80));
check('المنتج لوحده على خلفية سادة من غير مشتتات', /product alone and complete/.test(built.out.product.prompt) && /seamless plain background/.test(built.out.product.prompt), built.out.product.prompt.slice(0, 90));
check('الواقعية موجودة: ألوان طبيعية ومش بلاستيك', /natural colour grading/.test(built.out.post.prompt) && /no plastic look/.test(built.out.post.prompt), built.out.post.prompt.slice(-110));
check('والنيجاتيف بيمنع الكرتون والـCGI وآثار الـAI', /cartoon/.test(built.out.post.negative) && /cgi/.test(built.out.post.negative) && /ai artifacts/.test(built.out.post.negative), built.out.post.negative.slice(-90));
const lens = Object.values(built.out).map((r) => r.len);
check('وقت اليوم والمود بيطلعوا كلام كامل مش حرف واحد', /time of day: sunset light/.test(built.out.post.prompt) && /mood: warm and inviting/.test(built.out.post.prompt) && !/mood: \w,/.test(built.out.post.prompt), (built.out.post.prompt.match(/mood: [^,]+/) || [''])[0]);
check('البرومبت مش طويل على الفاضي (أقل من ٥٦٠ حرف لكل نوع)', Math.max(...lens) < 560, `أطول واحد ${Math.max(...lens)} حرف`);
check('اختيار النسبة اليدوي بيكسب نوع التصميم', built.explicit.ratio === '1:1', built.explicit.ratio);
check('الستايل غير الفوتوغرافي مابياخدش بند الواقعية', !/natural colour grading/.test(built.flat.prompt) && !/cartoon/.test(built.flat.negative), built.flat.prompt.slice(0, 60));

// the panel: chips exist, switch, and move the ratio with them
await page.evaluate(() => window.__pixexls.ui.openSheet('prompt'));
await wait(500);
const panel = await page.evaluate(() => ({
  chips: [...document.querySelectorAll('[data-opt-key="design"]')].map((b) => b.dataset.optVal),
  on: [...document.querySelectorAll('[data-opt-key="design"].on')].map((b) => b.dataset.optVal)
}));
check('اللوحة فيها شرائح النوع وواحد مختار افتراضيًا', panel.chips.length === 5 && panel.on.length === 1, `${panel.chips.join(',')} · on=${panel.on}`);
await page.evaluate(() => {
  const idea = document.querySelector('#pb-idea');
  idea.value = 'عطر على حجر، إضاءة ناعمة';
  idea.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#pb-build').click();
  const chip = [...document.querySelectorAll('[data-opt-key="design"]')].find((b) => b.dataset.optVal === 'story');
  chip.click();
});
await wait(400);
const after = await page.evaluate(() => ({
  ratioOn: [...document.querySelectorAll('[data-opt-key="ratio"].on')].map((b) => b.dataset.optVal),
  out: (document.querySelector('#pb-out') || {}).value || ''
}));
check('لما تختار ستوري النسبة بتتحرك لوحدها والبرومبت بيتغير', after.ratioOn[0] === '9:16' && /--ar 9:16/.test(after.out) && /space at the bottom for a button/.test(after.out), `${after.ratioOn} · ${after.out.slice(0, 70)}`);

const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 3));
await browser.close();
process.exit(failed ? 1 : 0);
