// The golden rule: no dead button. Every item in the ten menus is clicked for real, and a click that
// changes nothing at all — no panel, no toast, no new layer, no DOM change — is a dead item.
// 93 items were swept when this was written; a menu that stops answering fails here instead of shipping.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1440, height: 900 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));

const out = await p.evaluate(async () => {
  const ui = window.__pixexls.ui;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const menus = [...document.querySelectorAll('[data-menu]')].filter((el) => !el.disabled).map((el) => el.dataset.menu);
  const dead = [];
  let items = 0;
  // A click counted as alive when any of these moved: a panel opened or changed, a toast appeared,
  // the layer count changed, or the page's own markup changed.
  const sig = () => {
    const sheet = document.getElementById('sheet');
    const toast = document.getElementById('toast');
    return [
      sheet.hidden ? 1 : 0,
      (document.getElementById('sheet-body')?.textContent || '').length,
      toast.hidden ? '' : toast.textContent,
      document.body.innerHTML.length,
      window.__pixexls.store.doc.layers.length
    ].join('|');
  };
  for (const id of menus) {
    const btn = document.querySelector(`[data-menu="${id}"]`);
    btn.click();
    await sleep(150);
    const pop = document.querySelector('.menu-pop');
    if (!pop) { dead.push({ menu: id, why: 'the menu itself did not open' }); continue; }
    const count = pop.querySelectorAll('.mi').length;
    for (let i = 0; i < count; i += 1) {
      btn.click();
      await sleep(140);
      const target = document.querySelector(`.menu-pop .mi[data-i="${i}"]`);
      if (!target || target.disabled) continue;
      const label = target.textContent.trim();
      const before = sig();
      target.click();
      await sleep(450);
      items += 1;
      if (before === sig()) dead.push({ menu: id, label });
      try { ui.closeSheet(); } catch { /* nothing open */ }
      await sleep(90);
    }
  }
  return { menus: menus.length, items, dead };
});

check('the app has its ten menus', out.menus === 10, `${out.menus} menus`);
check('the sweep actually clicked the menu items', out.items > 80, `${out.items} items clicked`);
check('no menu item is dead', out.dead.length === 0, out.dead.length ? JSON.stringify(out.dead.slice(0, 6)) : `${out.items} items, none dead`);
check('no page errors during the sweep', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
