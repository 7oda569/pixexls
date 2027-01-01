import{a as d,b as $,c as g}from"./chunk-BV3XX6YL.js";import{c as v}from"./chunk-WRZAWMJH.js";import"./chunk-M7AD2PUT.js";function x(){let o=v()==="ar",e=(s,l)=>o?s:l,a=s=>String(s??"").replace(/[<>&"]/g,l=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;"})[l]),p="",r="all",h=`
    <div class="group">
      <h3>${e("\u0633\u062C\u0644 \u0627\u0644\u0642\u0631\u0627\u0631\u0627\u062A \u0627\u0644\u0647\u0646\u062F\u0633\u064A\u0629","Architecture decisions")}</h3>
      <p class="small-note">${e("\u0643\u0644 \u0642\u0631\u0627\u0631 \u0647\u0646\u0627 \u0627\u062A\u0627\u062E\u062F \u0641\u0639\u0644\u064B\u0627 \u0641\u064A \u0627\u0644\u0645\u0634\u0631\u0648\u0639: \u0625\u064A\u0647 \u0627\u0644\u0644\u064A \u0641\u0631\u0636\u0647\u060C \u0625\u064A\u0647 \u0627\u0644\u0644\u064A \u0627\u062A\u0631\u0641\u0636\u060C \u0648\u0625\u064A\u0647 \u062A\u0645\u0646\u0647. \u0627\u0644\u0642\u0631\u0627\u0631 \u0627\u0644\u0644\u064A \u0645\u0646 \u063A\u064A\u0631 \u062A\u0645\u0646 \u0645\u0643\u062A\u0648\u0628 \u0645\u0634 \u0642\u0631\u0627\u0631 \u2014 \u062F\u0647 \u0623\u0645\u0646\u064A\u0629.","Every decision here was actually taken: what forced it, what was rejected, and what it costs. A decision with no cost is a wish.")}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="search" class="grow" id="adr-q" placeholder="${e("\u062F\u0648\u0651\u0631 \u0628\u0643\u0644\u0645\u0629: \u062B\u064A\u0645 \xB7 \u0623\u0645\u0627\u0646 \xB7 \u0625\u0636\u0627\u0641\u0627\u062A \xB7 \u062A\u0648\u0643\u0646\u0632","Search: theme \xB7 security \xB7 plugins \xB7 tokens")}">
        <button class="btn" data-adr-status="all">${e("\u0627\u0644\u0643\u0644","All")}</button>
        <button class="btn" data-adr-status="accepted">${e("\u0645\u0642\u0628\u0648\u0644","Accepted")}</button>
        <button class="btn" data-adr-status="superseded">${e("\u0645\u0633\u062A\u0628\u062F\u0644","Superseded")}</button>
      </div>
      <div class="small-note" id="adr-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="adr-list"></div></div>`,u={accepted:["\u0645\u0642\u0628\u0648\u0644","Accepted"],superseded:["\u0645\u0633\u062A\u0628\u062F\u0644","Superseded"],rejected:["\u0645\u0631\u0641\u0648\u0636","Rejected"]};function c(s){let l=s.querySelector("#adr-list");if(!l)return;let i=$(p);r!=="all"&&(i=i.filter(t=>t.status===r));let n=g(d),m=s.querySelector("#adr-state");if(m&&(m.textContent=e(`${i.length} \u0642\u0631\u0627\u0631 \u0645\u0646 ${d.length} \xB7 \u0645\u0642\u0628\u0648\u0644 ${n.accepted||0}`,`${i.length} of ${d.length} decisions \xB7 ${n.accepted||0} accepted`)),!i.length){l.innerHTML=`<p class="small-note">${e("\u0645\u0641\u064A\u0634 \u0642\u0631\u0627\u0631 \u0628\u0627\u0644\u0643\u0644\u0645\u0629 \u062F\u064A.","No decision matches that word.")}</p>`;return}l.innerHTML=i.map(t=>`
      <div class="group" data-adr="${a(t.id)}" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px">
        <div class="row" style="gap:6px;align-items:baseline">
          <span class="mono small-note" dir="ltr">${a(t.id)}</span>
          <b style="flex:1;min-width:0">${a(t.title)}</b>
          <span class="badge ok">${a(o?(u[t.status]||[t.status])[0]:(u[t.status]||[null,t.status])[1])}</span>
          ${t.supersedes?`<span class="small-note">${e("\u0628\u064A\u0633\u062A\u0628\u062F\u0644","supersedes")} <span dir="ltr">${a(t.supersedes)}</span></span>`:""}
          <span class="small-note mono" dir="ltr">${a(t.date)}</span>
        </div>
        <div class="small-note" style="margin-top:6px"><b>${e("\u0627\u0644\u0633\u064A\u0627\u0642","Context")}:</b> ${a(t.context)}</div>
        <div class="small-note" style="margin-top:4px"><b>${e("\u0627\u0644\u0642\u0631\u0627\u0631","Decision")}:</b> ${a(t.decision)}</div>
        <div class="small-note" style="margin-top:4px"><b>${e("\u0627\u0644\u0628\u062F\u064A\u0644 \u0627\u0644\u0645\u0631\u0641\u0648\u0636","Rejected alternative")}:</b> ${a(t.alternatives)}</div>
        <div class="small-note" style="margin-top:4px"><b>${e("\u0627\u0644\u062A\u0645\u0646","Cost")}:</b> ${a(t.cost)}</div>
      </div>`).join("")}function b(s){c(s);let l=s.querySelector("#adr-q");l?.addEventListener("input",()=>{p=l.value,c(s)}),s.querySelectorAll("[data-adr-status]").forEach(i=>i.addEventListener("click",()=>{r=i.dataset.adrStatus,s.querySelectorAll("[data-adr-status]").forEach(n=>n.classList.toggle("primary",n===i)),c(s)}))}return{title:e("\u0633\u062C\u0644 \u0627\u0644\u0642\u0631\u0627\u0631\u0627\u062A \u0627\u0644\u0647\u0646\u062F\u0633\u064A\u0629","Architecture decisions"),html:h,bind:b}}export{x as adrSheet};
