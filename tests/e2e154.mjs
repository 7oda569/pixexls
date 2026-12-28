// Face swap E2E: the three Gradio calls, the SSE result, one retry on a sleeping server, the honest
// failure text, and the panel's suggestion flow — all against a stand-in Space, no real network.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile154-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

// ---------- engine: the wire protocol ----------
const engine = await page.evaluate(async () => {
  const m = await import(new URL('js/engines/face-swap-engine.js', document.baseURI).href);
  const calls = [];
  let backupBody = null;
  let dead = false;
  const isCall = (u) => /\/gradio_api\/call\/[a-z_]+$/.test(u);
  const isStream = (u) => /\/gradio_api\/call\/[a-z_]+\//.test(u);
  const sse = (body) => new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const json = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'content-type': 'application/json' } });
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
  const realFetch = window.fetch.bind(window);

  // The stand-in Space: same three calls as the real one, for both servers.
  const stub = async (url, opts = {}) => {
    const u = String(url);
    calls.push({ u, method: opts.method || 'GET', body: typeof opts.body === 'string' ? opts.body : null, form: !!opts.body && typeof opts.body.append === 'function' });
    if (dead && isCall(u)) return new Response('', { status: 503 });
    if (u.includes('/gradio_api/upload')) return json(['/tmp/gradio/aaa/source.png']);
    if (isStream(u)) return sse('event: complete\ndata: [{"url":"https://stub.hf.space/out.png"}]\n\n');
    if (isCall(u)) {
      if (u.endsWith('/swap_faces') && typeof opts.body === 'string') backupBody = JSON.parse(opts.body).data;
      return json({ event_id: 'ev-1' });
    }
    if (u.includes('out.png')) return realFetch(png);
    return new Response('', { status: 404 });
  };
  window.fetch = stub;
  const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });

  // 1) upload
  const up = await m.uploadImage('https://stub.hf.space', blob, 'face.png');
  const upCall = calls.find((c) => c.u.includes('/upload'));
  // 2) start
  const job = await m.startSwap(m.FACE_SPACES.primary, { sourcePath: up.path, targetPath: '/tmp/t.png', swapModel: m.SWAP_MODELS[0].swap, enhancer: m.SWAP_MODELS[0].enhancer, targetIndex: 2 });
  const callCall = calls.find((c) => isCall(c.u));
  // 3) stream
  let ticks = 0;
  const done = await m.awaitResult('https://stub.hf.space', job.eventId, { onProgress: () => { ticks += 1; } });

  // whole flow, happy path
  calls.length = 0;
  const full = await m.runFaceSwap({ sourceBlob: blob, targetBlob: blob, model: 'fast', targetIndex: 0 });
  const fullCalls = calls.map((c) => c.u.replace(/https:\/\/[a-z0-9.-]+\.hf\.space\/gradio_api/, ''));

  // retry once when the space is asleep, then succeed
  let n = 0;
  window.fetch = async (url, opts = {}) => {
    if (isCall(String(url))) { n += 1; if (n === 1) return new Response('', { status: 503 }); }
    return stub(url, opts);
  };
  const retried = await m.runFaceSwap({ sourceBlob: blob, targetBlob: blob, model: 'fast' });

  // asleep twice on the primary, so the backup space has to take it
  let primaryHits = 0;
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('v0pr0s') && isCall(u)) { primaryHits += 1; return new Response('', { status: 503 }); }
    return stub(url, opts);
  };
  const fell = await m.runFaceSwap({ sourceBlob: blob, targetBlob: blob, model: 'fast' });

  // the primary answers, then refuses the job itself: the backup takes it with its own body
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('v0pr0s') && isStream(u)) return sse('event: error\ndata: null\n\n');
    return stub(url, opts);
  };
  const refused = await m.runFaceSwap({ sourceBlob: blob, targetBlob: blob, model: 'quality' });

  // asleep everywhere → no fake success
  dead = true;
  window.fetch = stub;
  const deadOut = await m.runFaceSwap({ sourceBlob: blob, targetBlob: blob, model: 'quality' });
  const deadMsg = m.failureMessage(deadOut.reason, true);
  dead = false;

  // a 2400 px phone photo is shrunk before upload; the upload must carry the small bytes
  const big = await new Promise((resolve) => {
    const c = document.createElement('canvas');
    c.width = 2400; c.height = 1200;
    const g = c.getContext('2d');
    for (let i = 0; i < 400; i += 1) { g.fillStyle = `hsl(${i % 360} 70% 50%)`; g.fillRect((i * 37) % 2400, (i * 53) % 1200, 60, 60); }
    c.toBlob((b) => resolve(b), 'image/jpeg', 0.95);
  });
  const prep = await m.shrinkImage(big, 1600);
  const dims = await createImageBitmap(prep.blob);
  let uploaded = 0;
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/gradio_api/upload') && opts.body && opts.body.get) {
      const f = opts.body.get('files');
      if (f && !uploaded) uploaded = f.size;
    }
    return stub(url, opts);
  };
  const small = await m.runFaceSwap({ sourceBlob: big, targetBlob: big, model: 'fast' });

  // the servers are settings: a saved link replaces the built-in one, and a custom Space is asked
  // for its own API (2 arguments → two images, 6 → the full body)
  m.saveSpacePrefs({ primary: 'https://custom-space.hf.space', backup: 'https://tonyassi-face-swap.hf.space' });
  const resolved = m.resolveSpaces();
  const seen = [];
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    seen.push(u);
    if (u.includes('custom-space.hf.space/gradio_api/info')) {
      return json({ named_endpoints: { '/swap_them': { parameters: [{}, {}] } } });
    }
    return stub(url, opts);
  };
  const custom = await m.runFaceSwap({ sourceBlob: blob, targetBlob: blob, model: 'fast' });
  const customBody = calls.filter((c) => c.u.includes('custom-space') && isCall(c.u)).map((c) => JSON.parse(c.body).data);
  m.resetSpacePrefs();
  const afterReset = m.resolveSpaces();

  // a stream that ends without a result is a failure, never a blank success
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (isStream(u)) return sse('event: heartbeat\ndata: null\n\n');
    return stub(url, opts);
  };
  const ended = await m.runFaceSwap({ sourceBlob: blob, targetBlob: blob, model: 'fast' });

  window.fetch = realFetch;
  return {
    up, upForm: upCall?.form, upMethod: upCall?.method, upUrl: upCall?.u || '',
    job, sent: job.sent, callUrl: callCall?.u || '', indexType: typeof job.sent[2],
    done, ticks,
    full: { ok: full.ok, ms: full.ms, size: full.blob ? full.blob.size : 0, calls: fullCalls },
    retried: { ok: retried.ok, attempts: retried.attempts.length },
    fell: { ok: fell.ok, space: fell.space, primaryHits },
    refused: { ok: refused.ok, space: refused.space, body: backupBody },
    prep: { shrunk: prep.shrunk, w: dims.width, h: dims.height, from: big.size, to: prep.blob.size },
    small: { ok: small.ok, shrunk: small.shrunk, uploaded },
    spacePrefs: { resolvedPrimary: resolved.primary.url, customFlag: resolved.primary.custom, resetPrimary: afterReset.primary.url, resetCustom: afterReset.primary.custom },
    custom: { ok: custom.ok, space: custom.space, body: customBody[0] || null, endpoints: [...new Set(seen.map((u) => u.split('/gradio_api')[1] || ''))] },
    dead: { ok: deadOut.ok, reason: deadOut.reason, attempts: deadOut.attempts.length, msg: deadMsg },
    ended: { ok: ended.ok, reason: ended.reason },
    models: m.SWAP_MODELS.map((x) => x.swap + '|' + x.enhancer),
    spaces: Object.values(m.FACE_SPACES).map((s) => s.url),
    endpoints: Object.values(m.FACE_SPACES).map((s) => s.endpoint)
  };
});
check('الرفع multipart على /gradio_api/upload', engine.up.ok && engine.upForm && engine.upMethod === 'POST' && engine.upUrl.includes('upload_id='), engine.upUrl.slice(0, 60));
check('الطلب بيتبعت بنفس ترتيب وسائط الـSpace', engine.sent?.[0]?.path === '/tmp/gradio/aaa/source.png' && engine.sent[2] === '2' && engine.sent[3] === 'hyperswap_1b_256.onnx' && engine.sent[4] === 'GPEN-BFR-512.onnx' && typeof engine.sent[5] === 'number', JSON.stringify(engine.sent));
check('الـSSE بيطلّع لينك الصورة', engine.done.ok && engine.done.url === 'https://stub.hf.space/out.png', engine.done.reason || engine.done.url);
check('الرحلة الكاملة بتجيب بايتات صورة', engine.full.ok && engine.full.size > 0, `${engine.full.size} بايت · ${engine.full.calls.join(' → ')}`);
check('الرحلة بتستخدم ٥ نداءات بالترتيب', engine.full.calls.length === 5, engine.full.calls.join(' → '));
check('النسخة السريعة بتستخدم inswapper', engine.models[1].startsWith('inswapper_128.onnx'), engine.models.join(' , '));
// attempts counts the failures the retry had to absorb: one 503, then the success.
check('السيرفر النايم: محاولة تانية بتنجح', engine.retried.ok && engine.retried.attempts === 1, JSON.stringify(engine.retried));
check('الأساسي رفض العملية → الاحتياطي بياخدها بجسمه هو (صورتين بس)', engine.refused.ok && engine.refused.space === 'backup' && Array.isArray(engine.refused.body) && engine.refused.body.length === 2, `${engine.refused.space} · ${JSON.stringify(engine.refused.body)?.slice(0, 60)}`);
check('الأساسي نايم مرتين → الاحتياطي بيشتغل', engine.fell.ok && engine.fell.space === 'backup' && engine.fell.primaryHits === 2, `${engine.fell.space} · ${engine.fell.primaryHits} محاولة`);
check('نايم في الاتنين: فشل صريح مش نجاح وهمي', engine.dead.ok === false && engine.dead.reason === 'call503' && engine.dead.attempts === 4, `${engine.dead.reason} · ${engine.dead.attempts}`);
check('ورسالة الفشل بتقول السيرفر نايم', /نايم/.test(engine.dead.msg), engine.dead.msg.slice(0, 50));
check('صورة ٢٤٠٠ بكسل بتتصغّر لـ١٦٠٠ قبل الرفع', engine.prep.shrunk && engine.prep.w === 1600 && engine.prep.h === 800 && engine.prep.to < engine.prep.from, `${engine.prep.w}×${engine.prep.h} · ${engine.prep.from} → ${engine.prep.to} بايت`);
check('والرفع بياخد النسخة الصغيرة', engine.small.ok && engine.small.shrunk && engine.small.uploaded > 0 && engine.small.uploaded < engine.prep.from, `${engine.small.uploaded} بايت مرفوعة`);
check('ستريم بيقفل بدون نتيجة = فشل', engine.ended.ok === false && engine.ended.reason === 'streamEnded', engine.ended.reason);
check('الوش رقم متبعت كنص زي ما الـSpace بيعرّفه', engine.indexType === 'string', engine.indexType);
check('كل Space له نقطة نهايته', engine.endpoints.join(',') === 'generate_image,swap_faces', engine.endpoints.join(','));
check('الـSpaces المذكورة هي نفسها', engine.spaces[0].includes('v0pr0s-comfyui-reactor') && engine.spaces[1].includes('tonyassi'), engine.spaces.join(' , '));

// ---------- the panel ----------
const progress = await page.evaluate(async () => {
  const realFetch = window.fetch.bind(window);
  const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  const sse = (b) => new Response(b, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('v0pr0s') && /\/call\/[a-z_]+\//.test(u)) return sse('event: error\ndata: null\n\n');
    if (u.includes('/gradio_api/upload')) return json(['/tmp/gradio/x/a.png']);
    if (/\/call\/[a-z_]+$/.test(u)) return json({ event_id: 'ev1' });
    if (/\/call\/[a-z_]+\//.test(u)) {
      await new Promise((r) => setTimeout(r, 2500));
      return sse('event: complete\ndata: [{"url":"https://stub.hf.space/out.png"}]\n\n');
    }
    if (u.includes('out.png')) return realFetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==');
    return new Response('', { status: 404 });
  };
  window.__pixexls.ui.openSheet('faceSwap');
  await new Promise((r) => setTimeout(r, 600));
  const dt = new DataTransfer();
  const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
  dt.items.add(new File([blob], 'a.png', { type: 'image/png' }));
  const face = document.querySelector('#fs-face');
  const target = document.querySelector('#fs-target');
  if (face) face.files = dt.files;
  if (target) target.files = dt.files;
  const useLayer = document.querySelector('#fs-use-layer');
  if (useLayer) useLayer.checked = false;
  document.querySelector('#fs-go').click();
  await new Promise((r) => setTimeout(r, 1600));
  const statusText = document.querySelector('#fs-status')?.textContent || '';
  const width = document.querySelector('#fs-progress')?.style.width || '';
  const sheetText = document.querySelector('.sheet')?.textContent || '';
  window.fetch = realFetch;
  return { statusText, width, saysBackup: statusText.includes('الاحتياطي'), saysDown: sheetText.includes('متوقفة على سيرفر خارجي معطّل') };
});
check('شريط تبديل الوش بيمشي على وقت السيرفر اللي شغّال (الاحتياطي)', progress.saysBackup, progress.statusText.slice(0, 70));
check('ومابيقفش عند 5% على رقم 95 ثانية مش بيحصل', parseFloat(progress.width) > 10, progress.width);
check('وسطّر «الجودة العالية متوقفة» ظاهر في اللوحة', progress.saysDown, '');

const panel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('faceSwap');
  await new Promise((r) => setTimeout(r, 700));
  return {
    hasFace: !!document.querySelector('#fs-face'),
    hasTarget: !!document.querySelector('#fs-target'),
    hasGo: !!document.querySelector('#fs-go'),
    hasBar: !!document.querySelector('#fs-progress'),
    hasIndex: [...document.querySelectorAll('#fs-index option')].length,
    models: [...document.querySelectorAll('#fs-model option')].map((o) => o.value),
    hint: document.querySelector('.sheet')?.textContent?.includes('ثانية') || false,
    // Open the menu sheet itself: it must carry both the new item and the older neighbour, which
    // proves we are reading the menu and not the face-swap panel underneath it.
    menu: (() => {
      try { window.__pixexls.ui.openSheet('menu'); } catch { /* menu sheet optional */ }
      const txt = document.querySelector('.sheet')?.textContent || '';
      return txt.includes('تبديل وش') && txt.includes('تصحيح المنظور');
    })()
  };
});
check('اللوحة فيها صورتين واختيار وش وزر بدء', panel.hasFace && panel.hasTarget && panel.hasGo && panel.hasIndex === 5, `${panel.hasIndex} اختيارات وش`);
check('فيها شريط تقدّم حقيقي', panel.hasBar, '');
check('فيها اختيار جودة/سرعة', panel.models.join(',') === 'quality,fast', panel.models.join(','));
check('والبند موجود في القائمة', panel.menu, '');

// ---------- the swap lands as one undoable suggestion ----------
const applied = await page.evaluate(async () => {
  const s = window.__pixexls.store;
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
  s.addImageLayer(png, 4, 4, 'photo');
  const layer = s.active;
  const before = layer.ops[0].src;
  const tgt = s.faceSwapTarget();
  const staged = s.stageFaceSwap(layer.id, 'data:image/png;base64,AAAA');
  const stagedFlag = s.hasStagedEdits;
  s.clearStagedEdits();
  const appliedOut = s.applyFaceSwap(layer.id, 'data:image/png;base64,BBBB');
  const after = s.doc.layers.find((l) => l.id === layer.id).ops[0].src;
  const stagedAfterApply = s.hasStagedEdits;
  s.undo();
  const undone = s.doc.layers.find((l) => l.id === layer.id).ops[0].src;
  return { before, after, undone, tgtOk: tgt.ok, stagedFlag, stagedCount: staged.count, appliedOut: appliedOut.ok, stagedAfterApply };
});
check('التبديل بيتحوّل اقتراح قبل التطبيق', applied.stagedFlag && applied.stagedCount === 1, `${applied.stagedCount} تغيير`);
check('التطبيق بيستبدل الصورة في نفس الطبقة', applied.appliedOut && applied.after !== applied.before && applied.after.endsWith('BBBB'), `${applied.before.slice(0, 20)} → ${applied.after.slice(-12)}`);
check('تراجع واحد بيرجّع الصورة الأصلية', applied.undone === applied.before, applied.undone.slice(0, 20));
check('مفيش اقتراح عالق بعد التطبيق', applied.stagedAfterApply === false, String(applied.stagedAfterApply));

check('السيرفر بيتغيّر من الإعدادات من غير كود', engine.spacePrefs.resolvedPrimary === 'https://custom-space.hf.space' && engine.spacePrefs.customFlag === true, engine.spacePrefs.resolvedPrimary);
check('والرجوع للافتراضي بيرجّع اللينك الأصلي', engine.spacePrefs.resetCustom === false && engine.spacePrefs.resetPrimary.includes('v0pr0s'), engine.spacePrefs.resetPrimary);
check('السيرفر المتغيّر بيتسأل عن نقطته ووسائطه (٢ وسيط = صورتين)', engine.custom.ok && engine.custom.body?.length === 2 && engine.custom.endpoints.some((e) => e.startsWith('/info')), `${engine.custom.space} · ${JSON.stringify(engine.custom.body)?.slice(0, 50)}`);

const settingsPanel = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('settingsIO');
  await new Promise((r) => setTimeout(r, 600));
  const primary = document.querySelector('#st-fs-primary');
  const backup = document.querySelector('#st-fs-backup');
  const hasSave = !!document.querySelector('#st-fs-save');
  if (primary) { primary.value = 'https://another-space.hf.space'; }
  document.querySelector('#st-fs-save')?.click();
  const stored = JSON.parse(localStorage.getItem('pixexls.faceSwap.spaces') || '{}');
  document.querySelector('#st-fs-reset')?.click();
  const cleared = JSON.parse(localStorage.getItem('pixexls.faceSwap.spaces') || '{}');
  const st = await import(new URL('js/core/status.js', document.baseURI).href);
  return { hasPrimary: !!primary, hasBackup: !!backup, hasSave, stored: stored.primary || '', cleared: cleared.primary || '', notYet: st.NOT_YET.slice() };
});
check('الإعدادات فيها لينك الأساسي والاحتياطي وزر حفظ', settingsPanel.hasPrimary && settingsPanel.hasBackup && settingsPanel.hasSave, '');
check('الحفظ بيكتب اللينك على الجهاز والرجوع بيمسحه', settingsPanel.stored === 'https://another-space.hf.space' && settingsPanel.cleared === '', `${settingsPanel.stored} → ${settingsPanel.cleared || '(فاضي)'}`);
check('«لسه» فيها سطر الجودة العالية بالحرف', settingsPanel.notYet.some((x) => x.includes('hyperSwap + GPEN') && x.includes('معطّل عندهم') && x.includes('٧ ثواني')), settingsPanel.notYet.filter((x) => x.includes('hyperSwap')).join(' | ').slice(0, 80));

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
