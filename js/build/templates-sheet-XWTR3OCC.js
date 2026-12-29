import{a as l}from"./chunk-GGK2FLAW.js";import"./chunk-JZBZPVJK.js";import{b as s,c as a}from"./chunk-J3TSBIVK.js";import"./chunk-JFG3EUYQ.js";import"./chunk-IE7F2M7M.js";import"./chunk-JTL2RAAV.js";import"./chunk-M7AD2PUT.js";function u(e,o={}){let n=`
    <div class="group">
      <h3>${a("templates")}</h3>
      <div class="preset-grid">
        ${l.map(t=>`<button class="preset" data-tpl="${t.id}">${s()==="ar"?t.ar:t.en}<small>${t.w} \xD7 ${t.h}</small></button>`).join("")}
      </div>
      <p class="small-note">${a("templatesHint")}</p>
    </div>`;function m(t){t.querySelectorAll("[data-tpl]").forEach(d=>{d.addEventListener("click",()=>{let i=l.find(p=>p.id===d.dataset.tpl);i&&(e.applyTemplate(i),e.bus.emit("toast","templateLoaded"),e.bus.emit("doc:loaded",e.doc),o.onLoad?.())})})}return{title:a("templates"),html:n,bind:m}}export{u as templatesSheet};
