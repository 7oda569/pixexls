// HTML injection sweep: a layer name and a plugin name are user text, so no panel may ever turn them
// into markup. The test renames a layer and installs a hostile plugin, then walks the panels looking
// for elements that only exist if the text was parsed as HTML.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setBypassServiceWorker().catch(() => {});
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.shell, { timeout: 20000 });
await page.evaluate(() => document.querySelector('#fr-skip')?.click());
await wait(900);

const HOSTILE = '<img src=x onerror="window.__PXX=1">';
const BOLD = '<b>QA</b>';

await page.evaluate(async (hostile, bold) => {
  const store = window.__pixexls.store;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  const l = store.addLayer('shape', { name: 'شكل' });
  store.renameLayer?.(l.id, hostile) ?? store.updateLayer(l.id, { name: hostile }, { label: 'layer-rename' });
  store.commit('layer-rename');
  const P = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  P.installPlugin({ id: 'qa-inject', name: bold, version: '1.0', description: hostile, permissions: ['doc:read'], code: "pixexls.notify('ok')" });
  P.grantPlugin('qa-inject', ['doc:read']);
}, HOSTILE, BOLD);

// Every panel the app can open — a name must never become markup in any of them.
const panels = ['layers', 'text', 'adjust', 'transform', 'doc', 'projects', 'filters', 'mask', 'shapes', 'smartLayout', 'templates', 'perspective', 'videoLayer', 'videoTrim', 'faceSwap', 'assets', 'aiKilo', 'history', 'versions', 'export', 'share', 'plugins', 'ocr', 'prompt', 'scene3d', 'ai', 'analysis', 'extract', 'assistant', 'workflow', 'apiKeys', 'pages', 'settingsIO', 'chat', 'a11y', 'guide', 'about', 'shortcuts', 'review', 'approvals', 'orchestrator', 'aiPermissions', 'compare', 'theme', 'chart', 'consistency', 'issue', 'localEdit', 'colorManage', 'colourAnalysis', 'improvements', 'reference', 'tokens', 'responsive', 'engines', 'projectSafety', 'assetSearch', 'patterns', 'decisions', 'knowledge', 'security', 'language', 'menu'];
const leaks = [];
for (const kind of panels) {
  const found = await page.evaluate(async (k, hostile, bold) => {
    try { window.__pixexls.shell.ui.closeSheet?.(); } catch { /* none open */ }
    try { window.__pixexls.shell.ui.openSheet(k); } catch (e) { return { kind: k, error: String(e).slice(0, 60) }; }
    await new Promise((r) => setTimeout(r, 700));
    const root = document.querySelector('.sheet-body') || document.body;
    const injectedImg = root.querySelectorAll('img[src="x"]').length;
    const injectedB = [...root.querySelectorAll('b')].filter((b) => b.textContent.trim() === 'QA').length;
    const textHasRaw = (root.textContent || '').includes(hostile) || (root.textContent || '').includes(bold);
    return { kind: k, injectedImg, injectedB, textHasRaw };
  }, kind, HOSTILE, BOLD);
  if (found.error) { leaks.push(`${kind}:open-error`); continue; }
  if (found.injectedImg || found.injectedB) leaks.push(`${kind}:img=${found.injectedImg},b=${found.injectedB}`);
}
check('مفيش لوحة بترسم اسم المستخدم كوسم', leaks.length === 0, leaks.join(' | ') || 'كل اللوحات نضيفة');

// The plugin panel must show the name as text, not as markup.
const pluginPanel = await page.evaluate(async (bold, hostile) => {
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('plugins');
  await new Promise((r) => setTimeout(r, 800));
  const body = document.querySelector('.sheet-body');
  const text = body.textContent || '';
  return { showsBold: text.includes(bold), showsHostile: text.includes(hostile), imgs: body.querySelectorAll('img[src="x"]').length, bolds: [...body.querySelectorAll('b')].filter((b) => b.textContent.trim() === 'QA').length };
}, BOLD, HOSTILE);
check('اسم الإضافة بيتعرض كنص زي ما هو', pluginPanel.showsBold && pluginPanel.imgs === 0 && pluginPanel.bolds === 0, JSON.stringify(pluginPanel));

// A style tag in the name must not restyle the app.
const style = await page.evaluate(async () => {
  const P = await import(new URL('js/engines/plugin-engine.js', location.href).href);
  P.installPlugin({ id: 'qa-style', name: '<style>body{display:none}</style>', version: '1', description: 'x', permissions: ['doc:read'], code: "pixexls.notify('ok')" });
  window.__pixexls.shell.ui.closeSheet?.();
  window.__pixexls.shell.ui.openSheet('plugins');
  await new Promise((r) => setTimeout(r, 800));
  const body = document.querySelector('.sheet-body');
  return { styles: body.querySelectorAll('style').length, display: getComputedStyle(document.body).display };
});
check('اسم فيه <style> مابيلزمش الصفحة', style.styles === 0 && style.display !== 'none', JSON.stringify(style));

check('مفيش أخطاء صفحة', errs.length === 0, errs.join(' | ') || 'none');

console.log(`\n${results.filter((r) => r.p).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.p) ? 0 : 1);
