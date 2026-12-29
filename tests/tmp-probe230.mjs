import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'], userDataDir: '/tmp/pxmp4profile' });
const p = await b.newPage();
await p.goto('http://127.0.0.1:8123/index.html',{waitUntil:'networkidle2'});
await p.waitForFunction(()=>window.__pixexls?.shell,{timeout:20000});
console.log(JSON.stringify(await p.evaluate(async () => {
  const { store } = window.__pixexls;
  for (const l of [...store.doc.layers]) store.deleteLayer(l.id);
  store.resizeCanvas(640, 480);
  store.updateLayer(store.addLayer('shape', { name:'bg', shape:'rect' }).id, { x:0,y:0,w:640,h:480, fill:'#20304a' }, { label:'bg', coalesce:false });
  store.doc.frames = []; store.addFrame(); store.addFrame();
  store.frames().forEach(f => { f.duration = 1500; });
  const eng = await import(new URL('js/engines/mp4-engine.js', document.baseURI).href);
  const m = await import(new URL('js/engines/export-job.js', document.baseURI).href);
  const r = await eng.exportFramesMp4(store, { scale: 1 });
  return { ok: r.ok, frames: r.frames, persisted: r.persisted, jobError: r.jobError, total: r.frames };
}), null, 1));
await b.close();
