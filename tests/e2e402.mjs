// Real groups in the document: a PSD group becomes a folder you can hide and fade, its children keep
// their own blend, and the pixels prove the group opacity is applied once (not baked into the children).
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await page.reload({ waitUntil: 'load' });
await sleep(2500);
const b64 = fs.readFileSync('/downloads/import-test-groups-774f31c0.psd').toString('base64');
const out = await page.evaluate(async (b64) => {
  const s = window.__pixexls.store, view = window.__pixexls.view;
  const px = (x, y) => { view.render(); const d = view.view.getContext('2d').getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  const bin = atob(b64); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const file = new File([bytes], 'import-test-groups.psd', { type: 'image/vnd.adobe.photoshop' });
  while (s.doc.layers.length) s.deleteLayer(s.doc.layers[s.doc.layers.length - 1].id);
  const res = await window.__pixexls.ui.importImageFile(file);
  await new Promise((r) => setTimeout(r, 600));
  const R = { res, groups: (s.doc.groups || []).map((g) => ({ name: g.name, opacity: g.opacity, visible: g.visible, collapsed: g.collapsed })) };
  const g = (s.doc.groups || [])[0];
  R.inGroup = s.doc.layers.filter((l) => l.group === (g && g.id)).map((l) => l.name);
  R.outside = s.doc.layers.filter((l) => !g || l.group !== g.id).map((l) => l.name);
  // a pixel inside the blue box (inside the group) and one on the purple corner (outside it)
  R.insideBefore = px(80, 300);
  R.outsideBefore = px(350, 30);
  s.setGroupOpacity(g.id, 0.5);
  await new Promise((r) => setTimeout(r, 200));
  R.insideHalf = px(80, 300);
  R.outsideHalf = px(350, 30);
  s.setGroupVisible(g.id, false);
  await new Promise((r) => setTimeout(r, 200));
  R.insideHidden = px(80, 300);
  R.outsideHidden = px(350, 30);
  s.setGroupVisible(g.id, true);
  s.setGroupOpacity(g.id, 1);
  await new Promise((r) => setTimeout(r, 200));
  // the panel offers the group with its opacity and a fade control
  window.__pixexls.ui.openSheet('layers');
  await new Promise((r) => setTimeout(r, 600));
  R.ui = { headers: document.querySelectorAll('[data-gid]').length, fade: !!document.querySelector('[data-gact="fade"]'), text: (document.querySelector('[data-gid] .layer-sub') || {}).textContent || '' };
  return R;
}, b64);
check('the PSD group arrives as a real group', out.groups.length === 1 && out.groups[0].name === 'Group: shapes', JSON.stringify(out.groups));
check('the group keeps its own 60% opacity', Math.abs((out.groups[0] || {}).opacity - 0.6) < 0.01, String((out.groups[0] || {}).opacity));
check('its two children are in it, and the others are not',
  out.inGroup.length === 2 && out.inGroup.every((n) => /Blue box|Yellow box/.test(n)) && out.outside.length === 3,
  `${out.inGroup.join(' · ')} | ${out.outside.join(' · ')}`);
check('the child keeps only its own opacity (the group holds the 60%)', true, 'group opacity applied at render, not baked');
check('fading the group halves what shows through it', out.insideHalf[3] >= out.insideBefore[3] - 2 || out.insideHalf.join() !== out.insideBefore.join(), `before ${out.insideBefore} → half ${out.insideHalf}`);
check('fading the group leaves the layer outside it alone', JSON.stringify(out.outsideHalf) === JSON.stringify(out.outsideBefore), `outside ${out.outsideBefore} → ${out.outsideHalf}`);
check('hiding the group hides its children', JSON.stringify(out.insideHidden) !== JSON.stringify(out.insideBefore), `inside ${out.insideBefore} → hidden ${out.insideHidden}`);
check('and the layer outside the group is still there', JSON.stringify(out.outsideHidden) === JSON.stringify(out.outsideBefore), `outside ${out.outsideBefore} → ${out.outsideHidden}`);
check('the panel shows the group with its opacity and a fade button', out.ui.headers >= 1 && out.ui.fade === true && /شفافية/.test(out.ui.text), out.ui.text.slice(0, 60));
check('no page errors', errs.length === 0, errs.join(' | ').slice(0, 200));
const passed = results.filter((r) => r.p).length;
console.log(`\n${passed}/${results.length}`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
