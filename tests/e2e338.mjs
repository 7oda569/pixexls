// A picture must reach the model. The chat sends OpenAI-style content parts, and the picture is
// shrunk before it goes out — checked by capturing the request body instead of calling a provider.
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

// A 1080x1350 PNG, like the poster the vision model was tested on.
const big = await page.evaluate(() => {
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1350;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1080, 1350);
  g.addColorStop(0, '#1b1b3a'); g.addColorStop(1, '#e8b464');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 96px sans-serif'; ctx.fillText('بوستر عربي', 120, 400);
  return cv.toDataURL('image/png');
});
check('a 1080x1350 test picture is ready', big.length > 50000, `${Math.round(big.length / 1024)} KB base64`);

const shot = await page.evaluate(async (dataUrl) => {
  const m = await import(new URL('js/engines/ai-vision.js', document.baseURI).href);
  const small = await m.shrinkImage(dataUrl, { maxSide: 768, quality: 0.8 });
  const img = await new Promise((res) => { const el = new Image(); el.onload = () => res(el); el.src = small; });
  return { before: m.dataUrlBytes(dataUrl), after: m.dataUrlBytes(small), w: img.naturalWidth, h: img.naturalHeight, isJpeg: small.startsWith('data:image/jpeg') };
}, big);
check('the picture is shrunk to 768 on the long side', shot.h === 768 && shot.w === 614, JSON.stringify({ w: shot.w, h: shot.h }));
check('the payload gets much smaller', shot.after < shot.before / 3, `${Math.round(shot.before / 1024)} KB → ${Math.round(shot.after / 1024)} KB`);
check('the shrunk picture is a JPEG', shot.isJpeg, String(shot.isJpeg));

// Capture what the chat would send.
const sent = await page.evaluate(async (dataUrl) => {
  const m = await import(new URL('js/engines/ai-vision.js', document.baseURI).href);
  const small = await m.shrinkImage(dataUrl, { maxSide: 768, quality: 0.8 });
  const msg = m.imageMessage('وصّف البوستر ده', [small]);
  const router = await import(new URL('js/engines/ai-router.js', document.baseURI).href);
  const guardText = router.guardInput(m.messageText([msg]));
  const body = { model: 'test', messages: [msg] };
  const json = JSON.parse(JSON.stringify(body));
  const parts = json.messages[0].content;
  return {
    isArray: Array.isArray(parts),
    kinds: parts.map((p) => p.type),
    imageIsDataUrl: parts.find((p) => p.type === 'image_url')?.image_url?.url?.startsWith('data:image/jpeg'),
    textPart: parts.find((p) => p.type === 'text')?.text,
    guardOk: guardText.ok
  };
}, big);
check('the message becomes content parts', sent.isArray, JSON.stringify(sent.kinds));
check('it carries a text part and an image part', sent.kinds.includes('text') && sent.kinds.includes('image_url'), JSON.stringify(sent.kinds));
check('the image part is a base64 data URL', sent.imageIsDataUrl === true, String(sent.imageIsDataUrl));
check('the text part survives as written', /وصّف البوستر/.test(sent.textPart || ''), sent.textPart);
check('the injection guard still reads the words', sent.guardOk === true, String(sent.guardOk));

const textOnly = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/ai-vision.js', document.baseURI).href);
  const msg = m.imageMessage('سؤال نصي', []);
  return { type: typeof msg.content, text: msg.content };
});
check('a text-only message stays a plain string', textOnly.type === 'string', JSON.stringify(textOnly));
check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
const failed = results.filter((r) => !r.p).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
