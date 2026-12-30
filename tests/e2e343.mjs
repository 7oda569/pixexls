// Every button on the phone's home and projects screens must do something: open a panel, change
// screen, run an action, or say why. A button that does nothing is the failure this checks for.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

const openPage = async () => {
  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
  await new Promise(r => setTimeout(r, 2200));
  const d = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#first-run button')].find((x) => /متشوفهاش|don't show|never/i.test(x.textContent));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (d) { await page.mouse.click(d.x, d.y); await new Promise(r => setTimeout(r, 500)); }
  return page;
};

const first = await openPage();
// Each screen renders its buttons when it is shown, so walk to both before listing them.
await first.evaluate(() => window.__pixexls.mobile.go('projects'));
await new Promise(r => setTimeout(r, 1200));
await first.evaluate(() => window.__pixexls.mobile.go('home'));
await new Promise(r => setTimeout(r, 600));
const inventory = await first.evaluate(() => {
  const grab = (rootSel, screen) => [...document.querySelectorAll(`${rootSel} button`)].map((b, i) => ({
    screen, i, id: b.id || '', label: b.textContent.trim().slice(0, 24), disabled: b.disabled
  })).filter((b) => !b.disabled);
  return { home: grab('#home-screen', 'home'), projects: grab('#projects-screen', 'projects') };
});
await first.close();
console.log('inventory', JSON.stringify({ home: inventory.home.length, projects: inventory.projects.length }));

const results = [];
for (const screen of ['home', 'projects']) {
  for (const item of inventory[screen]) {
    const page = await openPage();
    await page.evaluate((s) => window.__pixexls.mobile.go(s), screen);
    await new Promise(r => setTimeout(r, 700));
    const before = await page.evaluate(() => ({
      sheet: document.getElementById('sheet') ? getComputedStyle(document.getElementById('sheet')).display : 'none',
      title: (document.getElementById('sheet-title') || {}).textContent || '',
      screen: document.getElementById('app').dataset.screen,
      doc: window.__pixexls.store.doc ? window.__pixexls.store.doc.layers.length : 0,
      toast: (document.getElementById('toast') || {}).textContent || ''
    }));
    const pt = await page.evaluate((sel) => {
      const b = document.querySelectorAll(sel.selector)[Number(sel.i)];
      if (!b) return null;
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, onTop: !!el && (el === b || b.contains(el)), w: Math.round(r.width) };
    }, { selector: screen === 'home' ? '#home-screen button' : '#projects-screen button', i: item.i });
    let after = before;
    if (pt && pt.onTop) {
      await page.mouse.click(pt.x, pt.y);
      await new Promise(r => setTimeout(r, 1100));
      after = await page.evaluate(() => ({
        sheet: document.getElementById('sheet') ? getComputedStyle(document.getElementById('sheet')).display : 'none',
        title: (document.getElementById('sheet-title') || {}).textContent || '',
        screen: document.getElementById('app').dataset.screen,
        doc: window.__pixexls.store.doc ? window.__pixexls.store.doc.layers.length : 0,
        toast: (document.getElementById('toast') || {}).textContent || ''
      }));
    }
    const changed = !!pt && pt.onTop && (
      before.sheet !== after.sheet || before.title !== after.title || before.screen !== after.screen ||
      before.doc !== after.doc || (after.toast && after.toast !== before.toast)
    );
    results.push({ screen, label: item.label, reachable: !!pt && pt.onTop, changed });
    await page.close();
  }
}
for (const r of results) {
  console.log(`${r.changed ? 'PASS' : 'FAIL'}  ${r.screen} · «${r.label}»${r.reachable ? '' : ' — not reachable (covered or zero size)'}`);
}
const dead = results.filter((r) => !r.changed);
console.log(`\n${results.length - dead.length}/${results.length} buttons did something`);
await browser.close();
process.exit(dead.length ? 1 : 0);
