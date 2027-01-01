import{a as d,b as p,c as g,e as h,f as k,g as w,h as S}from"./chunk-JRNFTPWY.js";import{c as v}from"./chunk-OKHGHCTQ.js";import"./chunk-M7AD2PUT.js";function C(){let a=v()==="ar",i=(e,n)=>a?e:n,l=S(),$=w(),E=e=>e&&e.w&&e.h?`${e.label||""} ${e.w}\xD7${e.h}`.trim():"",y=e=>Array.isArray(e)?e.map(n=>typeof n=="object"?E(n)||JSON.stringify(n):String(n)):e&&typeof e=="object"?Object.entries(e).map(([n,r])=>`${n}: ${Array.isArray(r)?y(r).join(" \xB7 "):typeof r=="object"?JSON.stringify(r):r}`):e?[String(e)]:[],u=e=>y(e).join(" \xB7 "),f=new Map;for(let e of g)f.set(e.section,(f.get(e.section)||0)+1);let j=`
    <div class="group">
      <h3>${i("\u0642\u0627\u0639\u062F\u0629 \u0645\u0639\u0631\u0641\u0629 \u0627\u0644\u062A\u0635\u0645\u064A\u0645","Design knowledge base")}</h3>
      <p class="small-note">${i("\u0645\u0633\u062A\u062E\u0631\u062C\u0629 \u0645\u0646 \xAB\u0627\u0644\u062F\u0633\u062A\u0648\u0631\xBB \u0628\u062A\u0627\u0639\u0643 \u2014 \u0645\u0634 \u0645\u0639\u0627\u064A\u064A\u0631 \u0645\u062E\u062A\u0631\u0639\u0629. \u0643\u0644 \u0645\u0628\u062F\u0623 \u0641\u064A\u0647 \u0625\u0632\u0627\u064A \u0628\u064A\u062A\u0642\u0627\u0633\u060C \u0648\u0643\u0644 \u0646\u0648\u0639 \u062A\u0635\u0645\u064A\u0645 \u0641\u064A\u0647 \u0645\u0642\u0627\u0633\u0627\u062A\u0647 \u0648\u0647\u0648\u0627\u0645\u0634\u0647.","Taken from your own \xAB\u0627\u0644\u062F\u0633\u062A\u0648\u0631\xBB \u2014 not invented standards. Every principle says how it is measured, and every design category carries its sizes and margins.")}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <span class="chip" style="cursor:default">${i("\u0645\u0628\u0627\u062F\u0626","Principles")} ${l.principles}</span>
        <span class="chip" style="cursor:default">${i("\u0623\u0646\u0648\u0627\u0639","Categories")} ${l.categories}</span>
        <span class="chip" style="cursor:default">${i("\u0642\u0648\u0627\u0639\u062F","Rules")} ${l.rules}</span>
        <span class="chip" style="cursor:default">${i("\u062A\u062D\u062A \u0645\u0631\u0627\u062C\u0639\u0629","Needs review")} ${l.needsReview}</span>
        <span class="chip" style="cursor:default">${i("\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0631\u0633\u0645\u064A","Unofficial source")} ${l.unofficial}</span>
      </div>
    </div>

    <div class="group">
      <h3>${i("\u0627\u0644\u0645\u0628\u0627\u062F\u0626 \u0648\u0625\u0632\u0627\u064A \u0628\u062A\u062A\u0642\u0627\u0633","Principles and how they are measured")}</h3>
      <div class="row" style="margin-top:6px">
        <select class="sel" id="dk-principle" aria-label="${i("\u0645\u0628\u062F\u0623","Principle")}">
          ${d.map(e=>`<option value="${e.id}">${a?e.nameAr:e.nameEn}</option>`).join("")}
        </select>
      </div>
      <div class="small-note" id="dk-principle-info" style="margin-top:8px"></div>
    </div>

    <div class="group">
      <h3>${i("\u0623\u0646\u0648\u0627\u0639 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0648\u0645\u0642\u0627\u0633\u0627\u062A\u0647\u0627","Design categories and their specs")}</h3>
      <div class="row" style="margin-top:6px">
        <select class="sel" id="dk-category" aria-label="${i("\u0646\u0648\u0639","Category")}">
          ${p.map(e=>`<option value="${e.id}">${a?e.nameAr:e.nameEn}</option>`).join("")}
        </select>
      </div>
      <div class="small-note" id="dk-category-info" style="margin-top:8px"></div>
    </div>

    <div class="group">
      <h3>${i("\u0627\u0644\u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0644\u064A \u0641\u064A\u0647\u0627 \u062A\u0639\u0627\u0631\u0636","Where the source contradicts itself")} (${$.length})</h3>
      <p class="small-note">${i("\u0645\u0639\u0631\u0648\u0636\u0629 \u0632\u064A \u0645\u0627 \u0647\u064A \u2014 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0645\u0634 \u0628\u064A\u062E\u062A\u0627\u0631 \u0635\u0627\u0645\u062A.","Shown as they are \u2014 the app does not quietly pick a side.")}</p>
      <ul class="list-plain">${$.map(e=>`<li style="display:block;margin-bottom:6px" class="small-note">\u2022 ${e.text}</li>`).join("")}</ul>
    </div>

    <div class="group">
      <h3>${i("\u062A\u0644\u0627\u062A \u062F\u0631\u062C\u0627\u062A \u0644\u0644\u062D\u0643\u0645","Three tiers of judgement")}</h3>
      <p class="small-note">${i("\u0645\u062E\u0627\u0644\u0641 \u0644\u0645\u0639\u064A\u0627\u0631 \u0639\u0627\u0644\u0645\u064A (\u0627\u0644\u0642\u0627\u0639\u062F\u0629 \u0631\u0633\u0645\u064A\u0629) \xB7 \u0645\u062E\u0627\u0644\u0641 \u0644\u0642\u0627\u0639\u062F\u0629 \u0645\u0646 \u0642\u0648\u0627\u0639\u062F\u0643 (\u0642\u0627\u0639\u062F\u062A\u0643\u060C \u0648\u0645\u0635\u062F\u0631\u0647\u0627 \u0645\u0634 \u0631\u0633\u0645\u064A) \xB7 \u0627\u0642\u062A\u0631\u0627\u062D (\u0645\u0641\u064A\u0634 \u0642\u0627\u0639\u062F\u0629\u060C \u0623\u0648 \u0627\u0644\u0642\u0627\u0639\u062F\u0629 \u062A\u062D\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629). \u0643\u0644 \u062D\u0643\u0645 \u0628\u064A\u0630\u0643\u0631 \u0627\u0644\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0644\u064A \u0628\u0646\u0649 \u0639\u0644\u064A\u0647\u0627.","Breaks a global standard (official rule) \xB7 breaks one of your own rules (your rule, unofficial source) \xB7 suggestion (no rule, or the rule is under review). Every judgement names the rule it came from.")}</p>
      <div class="small-note" id="dk-verdict"></div>
    </div>`;function L(e){let n=t=>{let o=e.querySelector("#dk-principle-info"),s=d.find(c=>c.id===t);!o||!s||(o.innerHTML=`<b>${a?s.nameAr:s.nameEn}</b> \u2014 ${a?s.whatItIs:s.summaryEn}<br><b>${i("\u0625\u0632\u0627\u064A \u0628\u062A\u062A\u0642\u0627\u0633","How it is measured")}</b>: ${s.howToMeasure}<br><b>${i("\u0627\u0644\u0645\u062F\u0649 \u0627\u0644\u0645\u0642\u0628\u0648\u0644","Good range")}</b>: ${s.goodRange||"\u2014"}<br><b>${i("\u0623\u062E\u0637\u0627\u0621 \u0634\u0627\u0626\u0639\u0629","Common mistakes")}</b>: ${u(s.commonMistakes)||"\u2014"}`)},r=t=>{let o=e.querySelector("#dk-category-info"),s=p.find(m=>m.id===t);if(!o||!s)return;let c=u(s.specs)||"\u2014";o.innerHTML=`<b>${a?s.nameAr:s.nameEn}</b> \u2014 ${s.purpose}<br><b>${i("\u0627\u0644\u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u0634\u0627\u0626\u0639","Common structure")}</b>: ${u(s.commonStructure)}<br><b>${i("\u0627\u0644\u0645\u0642\u0627\u0633\u0627\u062A","Specs")}</b>: ${c}<br><b>${i("\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u062A\u062D\u0642\u0642","Checklist")}</b>: ${u(s.checklist)}`};e.querySelector("#dk-principle")?.addEventListener("change",t=>n(t.target.value)),e.querySelector("#dk-category")?.addEventListener("change",t=>r(t.target.value)),n(e.querySelector("#dk-principle")?.value||d[0]&&d[0].id),r(e.querySelector("#dk-category")?.value||p[0]&&p[0].id);let b=e.querySelector("#dk-verdict");if(b){let t=s=>g.find(s),o=[["\u0645\u0639\u064A\u0627\u0631 \u0639\u0627\u0644\u0645\u064A",t(s=>s.officialSource===!0&&!s.needsReview)],["\u0642\u0627\u0639\u062F\u0629 \u0645\u0646 \u0642\u0648\u0627\u0639\u062F\u0643",t(s=>s.officialSource===!1&&!s.needsReview)],["\u062A\u062D\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629",t(s=>s.needsReview)]];b.innerHTML=o.filter(([,s])=>s).map(([s,c])=>{let m=h([c.id]);return`<div style="margin-bottom:6px">${s}: ${c.id} \u2192 <b>${k(m.kind,a)}</b> \u2014 ${m.why}</div>`}).join("")}}return{title:i("\u0645\u0639\u0631\u0641\u0629 \u0627\u0644\u062A\u0635\u0645\u064A\u0645","Design knowledge"),html:j,bind:L}}export{C as designKnowledgeSheet};
