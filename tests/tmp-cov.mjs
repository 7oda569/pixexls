import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2300));
const out = await p.evaluate(() => {
  const c = window.__pixexls.i18n.coverage({ includeUnavailable: true });
  const ar = Object.keys(window.__pixexls.i18n.LOCALES ? {} : {});
  return { locales: c, all: window.__pixexls.i18n.LOCALES.map(l => ({ id: l.id, name: l.name, available: l.available !== false })) };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
