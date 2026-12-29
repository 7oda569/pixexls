import{b as r}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";function b(n){let p=r()==="ar",a=(c,s)=>p?c:s,u=`
    <div class="group">
      <div class="row wrap" style="gap:6px">
        <button class="btn primary" id="pg-add">${a("\u0635\u0641\u062D\u0629 \u062C\u062F\u064A\u062F\u0629","New page")}</button>
        <button class="btn" id="pg-dup">${a("\u0627\u0646\u0633\u062E \u0627\u0644\u062D\u0627\u0644\u064A\u0629","Duplicate this page")}</button>
      </div>
      <p class="small-note">${a("\u0643\u0644 \u0635\u0641\u062D\u0629 \u0628\u0637\u0628\u0642\u0627\u062A\u0647\u0627 \u0648\u0645\u062C\u0645\u0648\u0639\u0627\u062A\u0647\u0627. \u0627\u0644\u062A\u0628\u062F\u064A\u0644 \u0628\u064A\u062D\u0641\u0638 \u0627\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0644\u064A \u0639\u0644\u064A\u0647\u0627 \u0627\u0644\u062F\u0648\u0631.","Each page has its own layers and groups. Switching saves the page you were on.")}</p>
    </div>
    <div class="group">
      <h3>${a("\u0627\u0644\u0635\u0641\u062D\u0627\u062A","Pages")}</h3>
      <div id="pg-list"></div>
    </div>`,g=c=>{let s=c.querySelector("#pg-list"),o=()=>{let d=n.ensurePages(),i=n.doc.activePage||0;s.innerHTML=d.map((t,e)=>`
        <div class="row wrap" style="gap:6px;align-items:center;margin:6px 0;border:1px solid ${e===i?"var(--accent)":"var(--line)"};border-radius:10px;padding:8px">
          <strong style="min-width:26px;text-align:center">${e+1}</strong>
          <span style="flex:1;min-width:120px">${t.name}${e===i?` \xB7 ${a("\u0645\u0641\u062A\u0648\u062D\u0629","open")}`:""}<br><span class="small-note">${(t.layers||[]).length} ${a("\u0637\u0628\u0642\u0629","layers")}</span></span>
          ${e===i?"":`<button class="btn" data-open="${e}">${a("\u0627\u0641\u062A\u062D","Open")}</button>`}
          <button class="btn" data-up="${e}" ${e===0?"disabled":""} title="${a("\u0637\u0644\u0651\u0639\u0647\u0627 \u0641\u0648\u0642","Move up")}">\u2191</button>
          <button class="btn" data-down="${e}" ${e===d.length-1?"disabled":""} title="${a("\u0646\u0632\u0651\u0644\u0647\u0627 \u062A\u062D\u062A","Move down")}">\u2193</button>
          <button class="btn" data-copy="${e}" title="${a("\u0627\u0646\u0633\u062E \u0627\u0644\u0635\u0641\u062D\u0629 \u062F\u064A","Duplicate this page")}">${a("\u0627\u0646\u0633\u062E","Copy")}</button>
          <button class="btn" data-rename="${e}">${a("\u0627\u0633\u0645","Rename")}</button>
          <button class="btn danger" data-del="${e}" ${d.length<=1?"disabled":""}>${a("\u0627\u062D\u0630\u0641","Delete")}</button>
        </div>`).join(""),s.querySelectorAll("[data-open]").forEach(t=>t.addEventListener("click",()=>{n.switchPage(Number(t.dataset.open)),o()})),s.querySelectorAll("[data-del]").forEach(t=>t.addEventListener("click",()=>{let e=n.deletePage(Number(t.dataset.del));if(!e.ok&&e.reason==="lastPage"){let l=c.querySelector("#pg-note")||document.createElement("div");l.id="pg-note",l.className="small-note",l.textContent=a("\u0645\u0634 \u0645\u0645\u0643\u0646 \u062A\u0645\u0633\u062D \u0622\u062E\u0631 \u0635\u0641\u062D\u0629.","You cannot delete the last page."),s.appendChild(l)}o()})),s.querySelectorAll("[data-up]").forEach(t=>t.addEventListener("click",()=>{let e=n.movePage(Number(t.dataset.up),-1);e.ok||n.bus.emit("toast",e.reason||"noPage"),o()})),s.querySelectorAll("[data-down]").forEach(t=>t.addEventListener("click",()=>{let e=n.movePage(Number(t.dataset.down),1);e.ok||n.bus.emit("toast",e.reason||"noPage"),o()})),s.querySelectorAll("[data-copy]").forEach(t=>t.addEventListener("click",()=>{let e=n.duplicatePage(Number(t.dataset.copy));n.bus.emit("toast",e.ok?"pageDuplicated":e.reason||"noPage",e.ok),o()})),s.querySelectorAll("[data-rename]").forEach(t=>t.addEventListener("click",()=>{let e=Number(t.dataset.rename),l=window.prompt(a("\u0627\u0633\u0645 \u0627\u0644\u0635\u0641\u062D\u0629","Page name"),n.ensurePages()[e].name);l&&n.renamePage(e,l),o()}))};c.querySelector("#pg-add")?.addEventListener("click",()=>{n.addPage({}),o()}),c.querySelector("#pg-dup")?.addEventListener("click",()=>{let d=n.duplicatePage();n.bus.emit("toast",d.ok?"pageDuplicated":d.reason||"noPage",d.ok),o()}),o()};return{title:a("\u0627\u0644\u0635\u0641\u062D\u0627\u062A","Pages"),html:u,bind:g}}export{b as pagesSheet};
