import{a as i,b as o,c as d,d as e,h as c}from"./chunk-MBUGB43O.js";import"./chunk-M7AD2PUT.js";function $(){let n=d(),p=c(),g=`
    <div class="group">
      <h3>${e("lgTitle")}</h3>
      <p class="small-note">${e("lgIntro")}</p>
      <div class="list-plain" id="lg-list">
        ${p.map(t=>{let l=i.find(s=>s.id===t.id)||{},a=t.percent<100;return`<li style="display:block">
            <div class="row" style="gap:8px;align-items:baseline">
              <span style="flex:1">${t.name}${t.id===n?` <span class="small-note">(${e("lgCurrent")})</span>`:""}</span>
              <span class="small-note">${t.dir.toUpperCase()} \xB7 ${t.percent}%${a?` \xB7 ${e("lgMissing")} ${t.total-t.done}`:""}</span>
              <button class="chip ${t.id===n?"on":""}" data-lang="${t.id}">${e("lgChoose")}</button>
            </div>
            <div style="height:6px;border-radius:999px;background:var(--panel-3);margin-top:6px;overflow:hidden">
              <div style="height:100%;width:${t.percent}%;background:${a?"var(--accent)":"var(--ok)"}"></div>
            </div>
            ${a?`<div class="small-note" style="margin-top:4px">${e("lgMissingNote").replace("{n}",String(t.total-t.done))}</div>`:""}
            ${l.intl?`<div class="small-note">${e("lgNumbers")}: ${new Intl.NumberFormat(l.intl).format(1234.5)} \xB7 ${new Intl.DateTimeFormat(l.intl,{dateStyle:"short"}).format(new Date(2026,11,29))}</div>`:""}
          </li>`}).join("")}
      </div>
      <div class="small-note" id="lg-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${e("lgHowTitle")}</h3>
      <p class="small-note">${e("lgHowBody")}</p>
      <p class="small-note">${e("lgHowCount")}</p>
    </div>`;function r(t){let l=t.querySelector("#lg-state");t.querySelectorAll("[data-lang]").forEach(a=>a.addEventListener("click",()=>{let s=o(a.dataset.lang);return l&&(l.textContent=e("saved")),setTimeout(()=>window.__pixexls?.shell?.ui?.openSheet?.("language"),60),s}))}return{title:e("lgSheetTitle"),html:g,bind:r}}export{$ as languageSheet};
