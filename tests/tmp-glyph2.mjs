import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2400));
const out = await p.evaluate(async () => {
  const t = await import(new URL('js/engines/text-engine.js', document.baseURI).href);
  return {
    clean: t.missingGlyphs('الأهلي × الزمالك | ٣٠ ديسمبر', 'Cairo'),
    withNotdef: t.missingGlyphs('عنوان \uE000 ورمز', 'Cairo'),
    pipeOnly: t.missingGlyphs('a|b', 'Cairo')
  };
});
console.log(JSON.stringify(out));
await b.close();
