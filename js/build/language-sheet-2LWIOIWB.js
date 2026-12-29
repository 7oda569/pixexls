import{a as o,b as d,c as i,d as r,f as c}from"./chunk-JKN57DNQ.js";import"./chunk-M7AD2PUT.js";function v(){let g=i()==="ar",t=(e,a)=>g?e:a,l=i(),p=c(),m=`
    <div class="group">
      <h3>${t("\u0644\u063A\u0629 \u0627\u0644\u0648\u0627\u062C\u0647\u0629","Interface language")}</h3>
      <p class="small-note">${t("\u0627\u0644\u0644\u063A\u0629 \u0628\u062A\u063A\u064A\u0651\u0631 \u0646\u0635\u0648\u0635 \u0627\u0644\u0648\u0627\u062C\u0647\u0629 \u0648\u0627\u062A\u062C\u0627\u0647 \u0627\u0644\u0635\u0641\u062D\u0629 \u0648\u062E\u0637 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0648\u0627\u0644\u062A\u0648\u0627\u0631\u064A\u062E. \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0646\u0641\u0633\u0647 \u0645\u0634 \u0628\u064A\u062A\u0623\u062B\u0631.","The language changes the interface text, the page direction, and how numbers and dates are written. Your design is not affected.")}</p>
      <div class="list-plain" id="lg-list">
        ${p.map(e=>{let a=o.find(s=>s.id===e.id)||{},n=e.percent<100;return`<li style="display:block">
            <div class="row" style="gap:8px;align-items:baseline">
              <span style="flex:1">${e.name}${e.id===l?` <span class="small-note">(${t("\u0627\u0644\u062D\u0627\u0644\u064A\u0629","current")})</span>`:""}</span>
              <span class="small-note">${e.dir.toUpperCase()} \xB7 ${e.percent}%${n?` \xB7 ${t("\u0646\u0627\u0642\u0635","missing")} ${e.total-e.done}`:""}</span>
              <button class="chip ${e.id===l?"on":""}" data-lang="${e.id}">${t("\u0627\u062E\u062A\u0627\u0631","Choose")}</button>
            </div>
            <div style="height:6px;border-radius:999px;background:var(--panel-3);margin-top:6px;overflow:hidden">
              <div style="height:100%;width:${e.percent}%;background:${n?"var(--accent)":"var(--ok)"}"></div>
            </div>
            ${n?`<div class="small-note" style="margin-top:4px">${t(`\u0627\u0644\u0646\u0627\u0642\u0635 \u0628\u064A\u0638\u0647\u0631 \u0628\u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A \u2014 \u0645\u0634 \u0645\u0641\u062A\u0627\u062D \u0641\u0627\u0636\u064A. (${e.total-e.done} \u0646\u0635 \u0644\u0633\u0647 \u0625\u0646\u062C\u0644\u064A\u0632\u064A)`,`Missing text falls back to English \u2014 never a blank key. (${e.total-e.done} strings still in English)`)}</div>`:""}
            ${a.intl?`<div class="small-note">${t("\u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0648\u0627\u0644\u062A\u0648\u0627\u0631\u064A\u062E","Numbers and dates")}: ${new Intl.NumberFormat(a.intl).format(1234.5)} \xB7 ${new Intl.DateTimeFormat(a.intl,{dateStyle:"short"}).format(new Date(2026,11,29))}</div>`:""}
          </li>`}).join("")}
      </div>
      <div class="small-note" id="lg-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${t("\u0625\u0632\u0627\u064A \u0628\u062A\u062A\u0636\u0627\u0641 \u0644\u063A\u0629","How a language gets added")}</h3>
      <p class="small-note">${t("\u0627\u0644\u0644\u063A\u0629 = \u0633\u062C\u0644 \u0641\u064A LOCALES (\u0627\u0644\u0627\u0633\u0645\u060C \u0627\u0644\u0627\u062A\u062C\u0627\u0647\u060C \u062A\u0646\u0633\u064A\u0642 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0648\u0627\u0644\u062A\u0648\u0627\u0631\u064A\u062E\u060C \u0627\u0644\u062E\u0637) + \u0642\u0627\u0645\u0648\u0633. \u0645\u0641\u064A\u0634 \u0645\u0643\u0627\u0646 \u0641\u064A \u0627\u0644\u0648\u0627\u062C\u0647\u0629 \u0628\u064A\u0633\u0623\u0644 \xAB\u0639\u0631\u0628\u064A \u0648\u0644\u0627 \u0625\u0646\u062C\u0644\u064A\u0632\u064A\u061F\xBB \u2014 \u0628\u064A\u0633\u0623\u0644 \u0627\u0644\u0644\u063A\u0629 \u0639\u0646 \u0627\u062A\u062C\u0627\u0647\u0647\u0627 \u0648\u062A\u0646\u0633\u064A\u0642\u0647\u0627.","A language is one record in LOCALES (name, direction, number and date format, font) plus a dictionary. No screen asks \u201CArabic or English?\u201D any more \u2014 it asks the locale for its direction and formats.")}</p>
      <p class="small-note">${t("\u0627\u0644\u0645\u0642\u064A\u0627\u0633 \u0641\u0648\u0642 \u0628\u064A\u062A\u062D\u0633\u0628 \u0645\u0646 \u0627\u0644\u0642\u0648\u0627\u0645\u064A\u0633 \u0646\u0641\u0633\u0647\u0627\u060C \u0641\u0645\u0633\u062A\u062D\u064A\u0644 \u0644\u063A\u0629 \u062A\u0638\u0647\u0631 \u0661\u0660\u0660\u066A \u0648\u0647\u064A \u0646\u0627\u0642\u0635\u0629.","The coverage above is counted from the dictionaries themselves, so a language cannot show 100% while it is missing strings.")}</p>
    </div>`;function u(e){let a=e.querySelector("#lg-state");e.querySelectorAll("[data-lang]").forEach(n=>n.addEventListener("click",()=>{let s=d(n.dataset.lang);return a&&(a.textContent=r("saved")),setTimeout(()=>window.__pixexls?.shell?.ui?.openSheet?.("language"),60),s}))}return{title:t("\u0627\u0644\u0644\u063A\u0629","Language"),html:m,bind:u}}export{v as languageSheet};
