import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/opt/google/chrome/chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); await p.setCacheEnabled(false);
await p.setViewport({width:412,height:1200});
await p.goto(`https://7oda569.github.io/pixexls/?cb=${Date.now()}`,{waitUntil:'networkidle2',timeout:90000});
await new Promise(r=>setTimeout(r,2200));
const out=await p.evaluate(async()=>{
  const w=ms=>new Promise(r=>setTimeout(r,ms));
  document.querySelector('#fr-skip')?.click(); await w(400);
  const burger=document.querySelector('#menu-btn, [data-act="menu"], #btn-menu');
  if(burger) burger.click(); else await window.__pixexls.ui.openSheet('menu');
  await w(900);
  const sheet=document.querySelector('.sheet, .panel, #sheet');
  const items=[...document.querySelectorAll('.sheet .row, .sheet button, .panel button')].slice(0,12).map(e=>({tag:e.tagName, id:e.id, cls:e.className.slice(0,40), text:(e.textContent||'').trim().slice(0,30)}));
  return { burger: !!burger, title: (document.querySelector('.sheet h2, .sheet-title, .sheet h3')?.textContent||'').slice(0,40), count: document.querySelectorAll('.sheet .row, .sheet button').length, items, html: (sheet?.innerHTML||'').slice(0,600) };
});
console.log(JSON.stringify(out,null,1).slice(0,2500));
await b.close();
