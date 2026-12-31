import{a as p,b as u,c as $,e as m,f as k,g as w}from"./chunk-Z6ZYGTPD.js";import{c as h}from"./chunk-KXFK7QZ5.js";import"./chunk-M7AD2PUT.js";function q(){let l=h()==="ar",s=(e,n)=>l?e:n,d=w(),f=k(),S=e=>e&&e.w&&e.h?`${e.label||""} ${e.w}\xD7${e.h}`.trim():"",y=e=>Array.isArray(e)?e.map(n=>typeof n=="object"?S(n)||JSON.stringify(n):String(n)):e&&typeof e=="object"?Object.entries(e).map(([n,t])=>`${n}: ${Array.isArray(t)?y(t).join(" \xB7 "):typeof t=="object"?JSON.stringify(t):t}`):e?[String(e)]:[],g=e=>y(e).join(" \xB7 "),v=new Map;for(let e of $)v.set(e.section,(v.get(e.section)||0)+1);let j=`
    <div class="group">
      <h3>${s("\u0642\u0627\u0639\u062F\u0629 \u0645\u0639\u0631\u0641\u0629 \u0627\u0644\u062A\u0635\u0645\u064A\u0645","Design knowledge base")}</h3>
      <p class="small-note">${s("\u0645\u0633\u062A\u062E\u0631\u062C\u0629 \u0645\u0646 \xAB\u0627\u0644\u062F\u0633\u062A\u0648\u0631\xBB \u0628\u062A\u0627\u0639\u0643 \u2014 \u0645\u0634 \u0645\u0639\u0627\u064A\u064A\u0631 \u0645\u062E\u062A\u0631\u0639\u0629. \u0643\u0644 \u0645\u0628\u062F\u0623 \u0641\u064A\u0647 \u0625\u0632\u0627\u064A \u0628\u064A\u062A\u0642\u0627\u0633\u060C \u0648\u0643\u0644 \u0646\u0648\u0639 \u062A\u0635\u0645\u064A\u0645 \u0641\u064A\u0647 \u0645\u0642\u0627\u0633\u0627\u062A\u0647 \u0648\u0647\u0648\u0627\u0645\u0634\u0647.","Taken from your own \xAB\u0627\u0644\u062F\u0633\u062A\u0648\u0631\xBB \u2014 not invented standards. Every principle says how it is measured, and every design category carries its sizes and margins.")}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <span class="chip" style="cursor:default">${s("\u0645\u0628\u0627\u062F\u0626","Principles")} ${d.principles}</span>
        <span class="chip" style="cursor:default">${s("\u0623\u0646\u0648\u0627\u0639","Categories")} ${d.categories}</span>
        <span class="chip" style="cursor:default">${s("\u0642\u0648\u0627\u0639\u062F","Rules")} ${d.rules}</span>
        <span class="chip" style="cursor:default">${s("\u062A\u062D\u062A \u0645\u0631\u0627\u062C\u0639\u0629","Needs review")} ${d.needsReview}</span>
        <span class="chip" style="cursor:default">${s("\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0631\u0633\u0645\u064A","Unofficial source")} ${d.unofficial}</span>
      </div>
    </div>

    <div class="group">
      <h3>${s("\u0627\u0644\u0645\u0628\u0627\u062F\u0626 \u0648\u0625\u0632\u0627\u064A \u0628\u062A\u062A\u0642\u0627\u0633","Principles and how they are measured")}</h3>
      <div class="row" style="margin-top:6px">
        <select class="sel" id="dk-principle" aria-label="${s("\u0645\u0628\u062F\u0623","Principle")}">
          ${p.map(e=>`<option value="${e.id}">${l?e.nameAr:e.nameEn}</option>`).join("")}
        </select>
      </div>
      <div class="small-note" id="dk-principle-info" style="margin-top:8px"></div>
    </div>

    <div class="group">
      <h3>${s("\u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0648\u0645\u0642\u0627\u0633\u0627\u062A\u0647\u0627","Design categories and their specs")}</h3>
      <div class="row" style="margin-top:6px">
        <select class="sel" id="dk-category" aria-label="${s("\u0646\u0648\u0639","Category")}">
          ${u.map(e=>`<option value="${e.id}">${l?e.nameAr:e.nameEn}</option>`).join("")}
        </select>
      </div>
      <div class="small-note" id="dk-category-info" style="margin-top:8px"></div>
    </div>

    <div class="group">
      <h3>${s("\u0627\u0644\u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0644\u064A \u0641\u064A\u0647\u0627 \u062A\u0639\u0627\u0631\u0636","Where the source contradicts itself")} (${f.length})</h3>
      <p class="small-note">${s("\u0645\u0639\u0631\u0648\u0636\u0629 \u0632\u064A \u0645\u0627 \u0647\u064A \u2014 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0645\u0634 \u0628\u064A\u062E\u062A\u0627\u0631 \u0635\u0627\u0645\u062A.","Shown as they are \u2014 the app does not quietly pick a side.")}</p>
      <ul class="list-plain">${f.map(e=>`<li style="display:block;margin-bottom:6px" class="small-note">\u2022 ${e.text}</li>`).join("")}</ul>
    </div>

    <div class="group">
      <h3>${s("\u0627\u0644\u0641\u0631\u0642 \u0628\u064A\u0646 \xAB\u0627\u0642\u062A\u0631\u0627\u062D\xBB \u0648\xAB\u062E\u0637\u0623\xBB","Suggestion versus error")}</h3>
      <p class="small-note">${s("\u0623\u064A \u062D\u0643\u0645 \u0628\u064A\u0630\u0643\u0631 \u0627\u0644\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0644\u064A \u0628\u0646\u0649 \u0639\u0644\u064A\u0647\u0627. \u0644\u0648 \u0627\u0644\u0642\u0627\u0639\u062F\u0629 \u062A\u062D\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0623\u0648 \u0645\u0635\u062F\u0631\u0647\u0627 \u063A\u064A\u0631 \u0631\u0633\u0645\u064A\u060C \u0627\u0644\u062D\u0643\u0645 \u064A\u0628\u0642\u0649 \u0627\u0642\u062A\u0631\u0627\u062D \u2014 \u0645\u0634 \u062E\u0637\u0623.","Every judgement names the rule it came from. If that rule needs review or is not an official source, the judgement is a suggestion \u2014 not an error.")}</p>
      <div class="small-note" id="dk-verdict"></div>
    </div>`;function E(e){let n=r=>{let o=e.querySelector("#dk-principle-info"),i=p.find(a=>a.id===r);!o||!i||(o.innerHTML=`<b>${l?i.nameAr:i.nameEn}</b> \u2014 ${l?i.whatItIs:i.summaryEn}<br><b>${s("\u0625\u0632\u0627\u064A \u0628\u062A\u062A\u0642\u0627\u0633","How it is measured")}</b>: ${i.howToMeasure}<br><b>${s("\u0627\u0644\u0645\u062F\u0649 \u0627\u0644\u0645\u0642\u0628\u0648\u0644","Good range")}</b>: ${i.goodRange||"\u2014"}<br><b>${s("\u0623\u062E\u0637\u0627\u0621 \u0634\u0627\u0626\u0639\u0629","Common mistakes")}</b>: ${g(i.commonMistakes)||"\u2014"}`)},t=r=>{let o=e.querySelector("#dk-category-info"),i=u.find(c=>c.id===r);if(!o||!i)return;let a=g(i.specs)||"\u2014";o.innerHTML=`<b>${l?i.nameAr:i.nameEn}</b> \u2014 ${i.purpose}<br><b>${s("\u0627\u0644\u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u0634\u0627\u0626\u0639","Common structure")}</b>: ${g(i.commonStructure)}<br><b>${s("\u0627\u0644\u0645\u0642\u0627\u0633\u0627\u062A","Specs")}</b>: ${a}<br><b>${s("\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u062A\u062D\u0642\u0642","Checklist")}</b>: ${g(i.checklist)}`};e.querySelector("#dk-principle")?.addEventListener("change",r=>n(r.target.value)),e.querySelector("#dk-category")?.addEventListener("change",r=>t(r.target.value)),n(e.querySelector("#dk-principle")?.value||p[0]&&p[0].id),t(e.querySelector("#dk-category")?.value||u[0]&&u[0].id);let b=e.querySelector("#dk-verdict");if(b){let r=$.find(c=>c.officialSource&&!c.needsReview),o=$.find(c=>c.needsReview||c.officialSource===!1),i=r?m([r.id]):null,a=o?m([o.id]):null;b.innerHTML=[i&&`${s("\u0642\u0627\u0639\u062F\u0629 \u0631\u0633\u0645\u064A\u0629","Official rule")} ${i.rules.join(",")} \u2192 ${i.kind==="error"?s("\u062E\u0637\u0623","error"):s("\u0627\u0642\u062A\u0631\u0627\u062D","suggestion")}`,a&&`${s("\u0642\u0627\u0639\u062F\u0629 \u062A\u062D\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629","Rule needing review")} ${a.rules.join(",")} \u2192 ${a.kind==="error"?s("\u062E\u0637\u0623","error"):s("\u0627\u0642\u062A\u0631\u0627\u062D","suggestion")}`].filter(Boolean).join("<br>")}}return{title:s("\u0645\u0639\u0631\u0641\u0629 \u0627\u0644\u062A\u0635\u0645\u064A\u0645","Design knowledge"),html:j,bind:E}}export{q as designKnowledgeSheet};
