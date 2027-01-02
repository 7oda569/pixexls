import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/opt/google/chrome/chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); await p.setCacheEnabled(false);
await p.setViewport({width:1280,height:900});
await p.goto('https://7oda569.github.io/pixexls/?cb='+Date.now(),{waitUntil:'networkidle2',timeout:90000});
await new Promise(r=>setTimeout(r,2200));
const out=await p.evaluate(async()=>{const w=(ms)=>new Promise(r=>setTimeout(r,ms));
  document.querySelector('#fr-skip')?.click();await w(400);
  const res={};
  for (const id of ['decisions','knowledge','workflow','guide','referenceSets']) {
    try { await window.__pixexls.ui.openSheet(id); } catch(e) { res[id]={error:String(e.message).slice(0,60)}; continue; }
    await w(900);
    const sheet=document.querySelector('.sheet');
    res[id]={ ids:[...sheet.querySelectorAll('[id]')].map(e=>e.id).filter(Boolean).slice(0,10),
      btns:[...sheet.querySelectorAll('button')].map(e=>(e.textContent||'').trim().slice(0,16)).slice(0,8),
      txt:(sheet.textContent||'').replace(/\s+/g,' ').trim().slice(0,120) };
  }
  return res;});
console.log(JSON.stringify(out,null,1).slice(0,3000));
await b.close();
