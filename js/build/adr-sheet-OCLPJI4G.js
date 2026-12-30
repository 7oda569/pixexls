import{a as d,b as g,c as h}from"./chunk-ZTF7F6EM.js";import{c as v}from"./chunk-3FADKCCE.js";import"./chunk-M7AD2PUT.js";function x(){let o=v()==="ar",s=(t,a)=>o?t:a,i=t=>String(t??"").replace(/[<>&"]/g,a=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;"})[a]),p="",r="all",$=`
    <div class="group">
      <h3>${s("\u0633\u062C\u0644 \u0627\u0644\u0642\u0631\u0627\u0631\u0627\u062A \u0627\u0644\u0647\u0646\u062F\u0633\u064A\u0629","Architecture decisions")}</h3>
      <p class="small-note">${s("\u0643\u0644 \u0642\u0631\u0627\u0631 \u0647\u0646\u0627 \u0627\u062A\u0627\u062E\u062F \u0641\u0639\u0644\u064B\u0627 \u0641\u064A \u0627\u0644\u0645\u0634\u0631\u0648\u0639: \u0625\u064A\u0647 \u0627\u0644\u0644\u064A \u0641\u0631\u0636\u0647\u060C \u0625\u064A\u0647 \u0627\u0644\u0644\u064A \u0627\u062A\u0631\u0641\u0636\u060C \u0648\u0625\u064A\u0647 \u062A\u0645\u0646\u0647. \u0627\u0644\u0642\u0631\u0627\u0631 \u0627\u0644\u0644\u064A \u0645\u0646 \u063A\u064A\u0631 \u062A\u0645\u0646 \u0645\u0643\u062A\u0648\u0628 \u0645\u0634 \u0642\u0631\u0627\u0631 \u2014 \u062F\u0647 \u0623\u0645\u0646\u064A\u0629.","Every decision here was actually taken: what forced it, what was rejected, and what it costs. A decision with no cost is a wish.")}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="search" class="grow" id="adr-q" placeholder="${s("\u062F\u0648\u0651\u0631 \u0628\u0643\u0644\u0645\u0629: \u062B\u064A\u0645 \xB7 \u0623\u0645\u0627\u0646 \xB7 \u0625\u0636\u0627\u0641\u0627\u062A \xB7 \u062A\u0648\u0643\u0646\u0632","Search: theme \xB7 security \xB7 plugins \xB7 tokens")}">
        <button class="btn" data-adr-status="all">${s("\u0627\u0644\u0643\u0644","All")}</button>
        <button class="btn" data-adr-status="accepted">${s("\u0645\u0642\u0628\u0648\u0644","Accepted")}</button>
        <button class="btn" data-adr-status="superseded">${s("\u0645\u0633\u062A\u0628\u062F\u0644","Superseded")}</button>
      </div>
      <div class="small-note" id="adr-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group"><div id="adr-list"></div></div>`,u={accepted:["\u0645\u0642\u0628\u0648\u0644","Accepted"],superseded:["\u0645\u0633\u062A\u0628\u062F\u0644","Superseded"],rejected:["\u0645\u0631\u0641\u0648\u0636","Rejected"]};function c(t){let a=t.querySelector("#adr-list");if(!a)return;let l=g(p);r!=="all"&&(l=l.filter(e=>e.status===r));let n=h(d),m=t.querySelector("#adr-state");if(m&&(m.textContent=s(`${l.length} \u0642\u0631\u0627\u0631 \u0645\u0646 ${d.length} \xB7 \u0645\u0642\u0628\u0648\u0644 ${n.accepted||0}`,`${l.length} of ${d.length} decisions \xB7 ${n.accepted||0} accepted`)),!l.length){a.innerHTML=`<p class="small-note">${s("\u0645\u0641\u064A\u0634 \u0642\u0631\u0627\u0631 \u0628\u0627\u0644\u0643\u0644\u0645\u0629 \u062F\u064A.","No decision matches that word.")}</p>`;return}a.innerHTML=l.map(e=>`
      <div class="group" data-adr="${i(e.id)}" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px">
        <div class="row" style="gap:6px;align-items:baseline">
          <span class="mono small-note" dir="ltr">${i(e.id)}</span>
          <b style="flex:1;min-width:0">${i(e.title)}</b>
          <span class="badge ok">${i(o?(u[e.status]||[e.status])[0]:(u[e.status]||[null,e.status])[1])}</span>
          <span class="small-note mono" dir="ltr">${i(e.date)}</span>
        </div>
        <div class="small-note" style="margin-top:6px"><b>${s("\u0627\u0644\u0633\u064A\u0627\u0642","Context")}:</b> ${i(e.context)}</div>
        <div class="small-note" style="margin-top:4px"><b>${s("\u0627\u0644\u0642\u0631\u0627\u0631","Decision")}:</b> ${i(e.decision)}</div>
        <div class="small-note" style="margin-top:4px"><b>${s("\u0627\u0644\u0628\u062F\u064A\u0644 \u0627\u0644\u0645\u0631\u0641\u0648\u0636","Rejected alternative")}:</b> ${i(e.alternatives)}</div>
        <div class="small-note" style="margin-top:4px"><b>${s("\u0627\u0644\u062A\u0645\u0646","Cost")}:</b> ${i(e.cost)}</div>
      </div>`).join("")}function b(t){c(t);let a=t.querySelector("#adr-q");a?.addEventListener("input",()=>{p=a.value,c(t)}),t.querySelectorAll("[data-adr-status]").forEach(l=>l.addEventListener("click",()=>{r=l.dataset.adrStatus,t.querySelectorAll("[data-adr-status]").forEach(n=>n.classList.toggle("primary",n===l)),c(t)}))}return{title:s("\u0633\u062C\u0644 \u0627\u0644\u0642\u0631\u0627\u0631\u0627\u062A \u0627\u0644\u0647\u0646\u062F\u0633\u064A\u0629","Architecture decisions"),html:$,bind:b}}export{x as adrSheet};
