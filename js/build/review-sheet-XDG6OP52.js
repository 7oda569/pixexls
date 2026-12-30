import{e as r,g as c}from"./chunk-5KHZGTRX.js";import{f as u}from"./chunk-JX7SGF76.js";import{c as h,d as g}from"./chunk-SPBKFOAB.js";import"./chunk-M7AD2PUT.js";var o="";function k(a){let m=h()==="ar",t=(e,l)=>m?e:l,n=a.edits&&a.edits.staged,i=a.stagedEditRows?a.stagedEditRows():[];if(!n||!i.length)return{title:t("\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D\u0627\u062A","Review proposals"),html:`<div class="group">
        <p class="small-note">${t("\u0645\u0641\u064A\u0634 \u0627\u0642\u062A\u0631\u0627\u062D \u0645\u0633\u062A\u0646\u064A. \u0623\u064A \u0627\u0642\u062A\u0631\u0627\u062D \u0645\u0646 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0623\u0648 \u0627\u0644\u062A\u062D\u0644\u064A\u0644 \u0628\u064A\u0642\u0641 \u0647\u0646\u0627 \u0627\u0644\u0623\u0648\u0644\u060C \u0648\u0645\u0627\u0628\u064A\u062A\u063A\u064A\u0651\u0631\u0634 \u0641\u064A \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u063A\u064A\u0631 \u0644\u0645\u0627 \u062A\u0648\u0627\u0641\u0642.","Nothing is waiting. A suggestion from the analyst or the analysis lands here first, and the design does not change until you approve it.")}</p>
        <p class="small-note">${t("\u0639\u0627\u064A\u0632 \u062A\u062C\u0631\u0651\u0628\u061F \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u2192 AI \u2192 \xAB\u0627\u0644\u0645\u0633\u0627\u0639\u062F (\u0623\u0648\u0627\u0645\u0631)\xBB \u2192 \xAB\u062D\u0633\u0651\u0646 \u0627\u0644\u0645\u062D\u0627\u0630\u0627\u0629\xBB.",'To see it: Menu \u2192 AI \u2192 "Assistant (commands)" \u2192 "Improve alignment".')}</p>
        ${o?`<p class="small-note" id="rv-last" role="status" aria-live="polite">${o}</p>`:""}
      </div>`,bind:()=>{}};let v=i.filter(e=>e.include).length,y=`
    <div class="group">
      <h3>${t("\u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D","The proposal")}</h3>
      <p style="margin:0"><strong>${n.title}</strong></p>
      ${n.why?`<p class="small-note">${n.why}</p>`:""}
      ${typeof n.confidence=="number"?`<p class="small-note">${t("\u062B\u0642\u0629 \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D","Confidence")}: ${Math.round(n.confidence*100)}%</p>`:""}
      <p class="small-note">${t("\u0627\u0644\u0645\u0633\u062A\u0646\u062F \u0632\u064A \u0645\u0627 \u0647\u0648 \u0644\u062D\u062F \u0645\u0627 \u062A\u062F\u0648\u0633 \xAB\u0637\u0628\u0651\u0642 \u0627\u0644\u0645\u062D\u062F\u062F\xBB. \u0634\u064A\u0644 \u0639\u0644\u0627\u0645\u0629 \u0623\u064A \u0635\u0641 \u0645\u0634 \u0639\u0627\u064A\u0632\u0647.",'The document is unchanged until you press "Apply selected". Clear the tick on any row you do not want.')}</p>
    </div>
    <div class="group">
      <h3>${t("\u0627\u0644\u0635\u0641\u0648\u0641","Rows")} \xB7 <span id="rv-count">${v}/${i.length}</span></h3>
      <div id="rv-rows">
        ${i.map((e,l)=>`
          <label class="row" style="gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--line)">
            <input type="checkbox" data-row="${l}" ${e.include?"checked":""} style="margin-top:3px">
            <span style="flex:1;min-width:0">
              <span style="display:block;font-size:12px">${e.name}</span>
              <span class="small-note" style="display:block;direction:ltr;text-align:start">${u(e)}</span>
            </span>
          </label>`).join("")}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="rv-apply">${t("\u0637\u0628\u0651\u0642 \u0627\u0644\u0645\u062D\u062F\u062F","Apply selected")}</button>
        <button class="btn" id="rv-decline">${t("\u0627\u0631\u0641\u0636 \u0627\u0644\u0643\u0644","Decline all")}</button>
      </div>
      <div class="small-note" id="rv-state" role="status" aria-live="polite">${o}</div>
    </div>`;function w(e){let l=e.querySelector("#rv-state"),p=e.querySelector("#rv-count");e.querySelectorAll("[data-row]").forEach(s=>{s.addEventListener("change",()=>{a.setStagedIncluded(Number(s.dataset.row),s.checked);let d=e.querySelectorAll("[data-row]:checked").length;p&&(p.textContent=`${d}/${e.querySelectorAll("[data-row]").length}`),l&&(l.textContent="")})}),e.querySelector("#rv-apply")?.addEventListener("click",()=>{let s=a.applyStagedEdits();c({title:n.title,risk:r({kind:n.kind,changes:i.map(d=>({after:d.after}))}),rows:s.ok?s.applied:0,decision:s.ok?"applied":"declined",note:s.reason||""}),l&&(o=s.ok?t(`\u0627\u062A\u0637\u0628\u0651\u0642 \u0639\u0644\u0649 ${s.applied} \u0637\u0628\u0642\u0629 \u2014 \u062E\u0637\u0648\u0629 \u0648\u0627\u062D\u062F\u0629 \u0641\u064A \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u060C \u0648\u0627\u0644\u0640Undo \u0634\u063A\u0627\u0644.`,`Applied to ${s.applied} layer(s) \u2014 one history step, undoable.`):s.reason==="nothingIncluded"?t("\u0645\u0641\u064A\u0634 \u0635\u0641 \u0645\u062D\u062F\u062F \u2014 \u0639\u0644\u0651\u0645 \u0639\u0644\u0649 \u0635\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644.","No row is selected \u2014 tick at least one."):t("\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0627\u062A\u0637\u0628\u0651\u0642\u062A.","Nothing was applied."),l.textContent=o),e.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),e.querySelector("#rv-decline")?.addEventListener("click",()=>{o=t("\u0627\u062A\u0631\u0641\u0636 \u2014 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0632\u064A \u0645\u0627 \u0647\u0648.","Declined \u2014 the design is unchanged."),c({title:n.title,risk:r({kind:n.kind,changes:i.map(s=>({after:s.after}))}),rows:i.length,decision:"declined"}),a.clearStagedEdits(),e.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))})}return{title:g("reviewTitle")||t("\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D\u0627\u062A","Review proposals"),html:y,bind:w}}export{k as reviewSheet};
