// The export names must not promise more than the file is: the SVG is one embedded image and the
// plain PDF is image-based. Check the labels and the note are actually on screen.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setCacheEnabled(false);
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistrations(); for (const x of r) await x.unregister(); } catch {} });
await new Promise(r => setTimeout(r, 2400));
await page.evaluate(async () => { const m = await import(new URL('js/ui/first-run.js', document.baseURI).href); m.dismissFirstRun?.(); });
await new Promise(r => setTimeout(r, 400));
await page.evaluate(() => window.__pixexls.ui.openSheet('export'));
await new Promise(r => setTimeout(r, 900));
const out = await page.evaluate(() => {
  const svg = document.getElementById('ex-svg');
  const pdf = document.getElementById('ex-pdf');
  const note = document.getElementById('ex-format-note');
  const vis = (el) => !!el && el.getBoundingClientRect().height > 8;
  return {
    svg: svg ? svg.textContent.trim() : 'absent', svgVisible: vis(svg),
    pdf: pdf ? pdf.textContent.trim() : 'absent', pdfVisible: vis(pdf),
    note: note ? note.textContent.trim().slice(0, 120) : 'absent', noteVisible: vis(note)
  };
});
check('the SVG button says it is an embedded image', /مدمجة|embedded/.test(out.svg) && out.svgVisible, out.svg);
check('the PDF button says it is an image PDF', /صورة|image/.test(out.pdf) && out.pdfVisible, out.pdf);
check('the note explains both limits on screen', out.noteVisible && /فيكتور|vector/i.test(out.note), out.note);
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
