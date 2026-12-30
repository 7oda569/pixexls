// Performance on the published site, on the profile the user's phone implies: 360x800 CSS px
// (Galaxy A03 = 720x1600 at DPR 2), CPU throttled 4x, Fast 3G. Every number comes from the browser's
// own timings and resource entries, not from our code.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://7oda569.github.io/pixexls';
const out = { base: BASE, runs: {} };

const boot = async ({ cache, label }) => {
  const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  const client = await page.target().createCDPSession();
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: !cache });
  await client.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8) });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(() => {
    window.__perf = { longtasks: [], nav: null };
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.longtasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) }); })
        .observe({ entryTypes: ['longtask'] });
    } catch {}
  });
  const t0 = Date.now();
  // Poll for readiness from the earliest possible moment: waiting for `load` first would make the TTI
  // number just "when the harness started looking", not when the editor actually became usable.
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
  const wall = Date.now() - t0;
  return { browser, page, client, wall, label };
};


// TTI as the user measures it with his hand: the moment a tap on the real toolbar produces a real
// change. Polls for the editor chrome, then taps the first tool and waits for the document to change
// (the tool's own state or the canvas ink). Everything is timed from navigationStart inside the page.
const measureTTI = (page) => page.evaluate(async () => {
  // Ready = the boot skeleton is gone and the editor screen is up.
  let readyMs = null;
  for (let i = 0; i < 500; i++) {
    const app = document.getElementById('app');
    if (!document.getElementById('boot') && app && app.dataset.screen === 'editor') { readyMs = Math.round(performance.now()); break; }
    await new Promise((r) => setTimeout(r, 25));
  }
  if (readyMs === null) return { readyMs: null, ttiMs: null, reason: 'neverReady' };
  // Pick the first control the finger would actually hit: it must be the top element at its centre.
  const candidates = [...document.querySelectorAll('#app button, #app [role="button"], .card button')];
  const target = candidates.find((b) => {
    const r = b.getBoundingClientRect();
    if (r.width < 24 || r.height < 24 || r.top < 0 || r.bottom > innerHeight) return false;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit && (hit === b || b.contains(hit));
  });
  if (!target) return { readyMs, ttiMs: null, reason: 'noReachableControl' };
  const label = (target.id || target.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 22);
  const snap = () => ({
    cls: target.className,
    sheet: !!document.querySelector('#sheet.open, #sheet:not([hidden])') && (document.querySelector('#sheet')?.getBoundingClientRect().height || 0) > 80,
    ink: document.querySelector('#view')?.toDataURL().length || 0,
    boot: !!document.getElementById('boot'),
    screen: document.getElementById('app')?.dataset.screen || ''
  });
  const before = snap();
  target.click();
  for (let i = 0; i < 240; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    const now = snap();
    const via = now.sheet !== before.sheet ? 'sheet-opened'
      : now.ink !== before.ink ? 'canvas-changed'
        : now.cls !== before.cls ? 'control-state'
          : now.screen !== before.screen ? 'screen-changed' : null;
    if (via) return { readyMs, ttiMs: Math.round(performance.now()), label, via };
  }
  return { readyMs, ttiMs: null, label, reason: 'tapDidNothing' };
});

const summary = (page) => page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource');
  const js = res.filter((r) => /\.js(\?|$)/.test(r.name));
  const sum = (a, k) => a.reduce((s, r) => s + (r[k] || 0), 0);
  const paint = performance.getEntriesByType('paint').reduce((o, p) => (o[p.name] = Math.round(p.startTime), o), {});
  const lt = window.__perf.longtasks;
  return {
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
    loadEvent: Math.round(nav.loadEventEnd || 0),
    responseEnd: Math.round(nav.responseEnd || 0),
    paint,
    requests: res.length,
    transferKB: Math.round(sum(res, 'transferSize') / 1024),
    encodedKB: Math.round(sum(res, 'encodedBodySize') / 1024),
    jsRequests: js.length,
    jsTransferKB: Math.round(sum(js, 'transferSize') / 1024),
    jsEncodedKB: Math.round(sum(js, 'encodedBodySize') / 1024),
    biggest: res.slice().sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0)).slice(0, 5).map((r) => [r.name.split('/').pop(), Math.round((r.transferSize || 0) / 1024)]),
    longTasks: lt.length,
    longestTask: lt.length ? Math.max(...lt.map((x) => x.dur)) : 0,
    longTaskTotal: lt.reduce((s, x) => s + x.dur, 0)
  };
});

// Time to a real first interaction: tap a real toolbar button and wait until a panel is visibly on
// screen and answering elementFromPoint. Measured in the page from the tap, and from navigation start.
const firstInteraction = (page) => page.evaluate(async () => {
  const find = () => {
    for (const el of document.querySelectorAll('button, [role="button"], .tool')) {
      const r = el.getBoundingClientRect();
      if (r.width > 20 && r.height > 20 && r.top > 0 && r.bottom < innerHeight) {
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (hit && (hit === el || el.contains(hit))) return el;
      }
    }
    return null;
  };
  const btn = find();
  if (!btn) return { ok: false, reason: 'noButton' };
  const label = (btn.id || btn.textContent || '').trim().slice(0, 24);
  const t0 = performance.now();
  btn.click();
  let reacted = false;
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    if (document.querySelector('#sheet.open, #sheet:not([hidden])')) { reacted = true; break; }
    if (i > 20 && document.querySelector('.sheet-body, #sheet-body')) { reacted = true; break; }
  }
  const dt = performance.now() - t0;
  return { ok: true, label, reacted, tapToPanelMs: Math.round(dt), fromNavStartMs: Math.round(t0 + dt) };
});

// The AI assistant: open it and count what the network does while it opens.
const aiCost = async (page, client) => {
  const seen = [];
  const onReq = (e) => seen.push({ url: e.request.url, type: e.type });
  client.on('Network.requestWillBeSent', onReq);
  const r = await page.evaluate(async () => {
    const ui = window.__pixexls.ui;
    const t0 = performance.now();
    ui.openSheet('ai');
    let ready = false;
    for (let i = 0; i < 200; i++) {
      await new Promise((res) => setTimeout(res, 25));
      const b = document.querySelector('#sheet .group, #sheet-body .group');
      if (b) { ready = true; break; }
    }
    return { ms: Math.round(performance.now() - t0), ready };
  });
  await new Promise((res) => setTimeout(res, 2500));
  client.off('Network.requestWillBeSent', onReq);
  const outside = seen.filter((s) => !s.url.startsWith(location_origin));
  return { ...r, requests: seen.length, external: outside.length, externalUrls: [...new Set(outside.map((s) => s.url.split('?')[0]))].slice(0, 6) };
};
const location_origin = 'https://7oda569.github.io';

// The elements panel on a real phone-sized photo: 2048x2048 = 4.2 megapixels.
const elementsCost = async (page) => page.evaluate(async () => {
  const s = window.__pixexls.store;
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 2048;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 2048, 2048);
  g.addColorStop(0, '#1e293b'); g.addColorStop(1, '#7c3aed');
  x.fillStyle = g; x.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 9} 70% 55%)`; x.fillRect((i * 97) % 1800, (i * 211) % 1800, 180, 140); }
  s.doc.width = 2048; s.doc.height = 2048;
  for (const l of [...s.doc.layers]) s.deleteLayer(l.id);
  s.addImageLayer(c.toDataURL('image/jpeg', 0.9), 2048, 2048, '4MP photo');
  await new Promise((r) => setTimeout(r, 1200));
  const t0 = performance.now();
  window.__pixexls.ui.openSheet('elements');
  let done = false;
  for (let i = 0; i < 300; i++) {
    await new Promise((r) => setTimeout(r, 50));
    const st = document.querySelector('#el-status');
    if (st && /منطقة|region/.test(st.textContent) && !/بمسح|removing/.test(st.textContent)) { done = true; break; }
  }
  return { ms: Math.round(performance.now() - t0), done, status: (document.querySelector('#el-status')?.textContent || '').slice(0, 80) };
});

for (const cold of [true, false]) {
  const label = cold ? 'cold' : 'warm';
  const { browser, page, client, wall } = await boot({ cache: !cold, label });
  const tti = await measureTTI(page);
  await page.screenshot({ path: `/downloads/perf-${label}-tti.png` });
  await page.waitForFunction(() => document.readyState === 'complete', { timeout: 60000 }).catch(() => {});
  const s = await summary(page);
  const fi = await firstInteraction(page);
  const ai = await aiCost(page, client);
  const el = await elementsCost(page);
  out.runs[label] = { wallMsToLoadEvent: wall, ...s, tti, firstInteraction: fi, ai, elements: el };
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
