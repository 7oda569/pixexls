// What actually gates first paint? Same weak-phone profile, three variants:
//   A) baseline
//   B) the entry script blocked (everything else identical)
//   C) JavaScript disabled
// If B/C paint fast, the paint is gated by the script; if they paint slowly too, it is the CSS/fonts.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const run = async (label, opts = {}) => {
  const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  const client = await page.target().createCDPSession();
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  await client.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8) });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  if (opts.noJs) await page.setJavaScriptEnabled(false);
  if (opts.blockScript) {
    await page.setRequestInterception(true);
    page.on('request', (r) => (/js\/build\/main\.js/.test(r.url()) ? r.abort() : r.continue()));
  }
  if (opts.blockFonts) {
    await page.setRequestInterception(true);
    page.on('request', (r) => (/\.woff2/.test(r.url()) ? r.abort() : r.continue()));
  }
  const t0 = Date.now();
  try { await page.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 }); } catch (e) { /* aborted script still loads */ }
  const wall = Date.now() - t0;
  await new Promise((r) => setTimeout(r, 800));
  const paint = await page.evaluate(() => {
    const p = performance.getEntriesByType('paint').reduce((o, x) => (o[x.name] = Math.round(x.startTime), o), {});
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const css = performance.getEntriesByType('resource').filter((r) => /\.css/.test(r.name)).map((r) => [r.name.split('/').pop(), Math.round(r.startTime), Math.round(r.duration), Math.round((r.transferSize || 0) / 1024)]);
    const res = performance.getEntriesByType('resource');
    return { paint: p, load: Math.round(nav.loadEventEnd || 0), dcl: Math.round(nav.domContentLoadedEventEnd || 0), css, requests: res.length, kb: Math.round(res.reduce((s, r) => s + (r.transferSize || 0), 0) / 1024) };
  }).catch(() => ({ paint: {}, note: 'noJs' }));
  await browser.close();
  return { label, wall, ...paint };
};
const out = [];
out.push(await run('A baseline'));
out.push(await run('B entry script blocked', { blockScript: true }));
out.push(await run('C javascript disabled', { noJs: true }));
out.push(await run('D fonts blocked', { blockFonts: true }));
for (const r of out) console.log(r.label, JSON.stringify(r.paint), 'load', r.load, 'css', JSON.stringify(r.css), 'req', r.requests, 'kb', r.kb);
