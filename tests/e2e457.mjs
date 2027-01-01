// Arabic layer search from the panel itself: type the name the way people type it — no hamza, a heh
// instead of a teh marbuta — and the layer is still found. The list and the counter are read, not the store.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setCacheEnabled(false);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 412, height: 900 });
await p.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));

// four layers with Arabic names, then the panel is opened from ☰
await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#fr-skip')?.click(); await w(600);
  const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  for (const name of ['إعلان رمضان', 'شعار الشركة', 'صورة المنتج', 'Poster']) window.__pixexls.store.addImageLayer(px, 40, 40, name);
  await w(500);
  document.querySelector('#btn-menu')?.click(); await w(700);
  document.querySelector('[data-open-sheet="layers"]')?.click(); await w(900);
});

const search = async (q) => {
  const id = await p.evaluate(() => [...document.querySelectorAll('input[type="text"]')].map((i) => i.id).find((x) => /layer-search$/.test(x)) || '');
  await p.evaluate(({ id, q }) => {
    const el = document.getElementById(id);
    el.value = q;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, { id, q });
  await new Promise((r) => setTimeout(r, 700));
  return p.evaluate(() => ({
    text: document.querySelector('.layer-list')?.textContent || '',
    counter: [...document.querySelectorAll('.small-note')].map((n) => n.textContent).find((t) => /\d+ \/ \d+/.test(t || '')) || ''
  }));
};

const plain = await search('شعار');
check('1 · البحث بالحروف زي ما هي بيلاقي الطبقة', /شعار الشركة/.test(plain.text) && !/إعلان رمضان/.test(plain.text), plain.counter);

const noHamza = await search('اعلان');
check('2 · «اعلان» بمن غير همزة بيلاقي «إعلان رمضان»', /إعلان رمضان/.test(noHamza.text), noHamza.counter);
check('3 · والعداد بيقول طبقة واحدة', /^ظاهر: 1 \/ \d+$|1 \/ \d+/.test(noHamza.counter) && /1 \//.test(noHamza.counter), noHamza.counter);

const tehMarbuta = await search('الشركه');
check('4 · «الشركه» بالهاء بيلاقي «الشركة»', /شعار الشركة/.test(tehMarbuta.text), tehMarbuta.counter);

const none = await search('مفيش');
check('5 · بحث مالوش نتيجة بيقول مفيش تطابق', /noMatchingLayers|مفيش|لا توجد/.test(none.text) || /0 \//.test(none.counter), none.text.slice(0, 40) + ' · ' + none.counter);

const cleared = await search('');
const nums = (cleared.counter.match(/(\d+) \/ (\d+)/) || []).slice(1).map(Number);
check('6 · تفريغ البحث بيرجّع الكل', nums.length === 2 && nums[0] === nums[1] && nums[0] >= 4, cleared.counter);
check('7 · مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 2).join(' | '));

await p.screenshot({ path: '/downloads/arabic-search.png' });
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
