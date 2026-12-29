import{f as r}from"./chunk-JX7SGF76.js";import{b as c,c as p}from"./chunk-FS6GFSPL.js";import"./chunk-M7AD2PUT.js";var i="";function $(l){let u=c()==="ar",t=(e,s)=>u?e:s,a=l.edits&&l.edits.staged,o=l.stagedEditRows?l.stagedEditRows():[];if(!a||!o.length)return{title:t("\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D\u0627\u062A","Review proposals"),html:`<div class="group">
        <p class="small-note">${t("\u0645\u0641\u064A\u0634 \u0627\u0642\u062A\u0631\u0627\u062D \u0645\u0633\u062A\u0646\u064A. \u0623\u064A \u0627\u0642\u062A\u0631\u0627\u062D \u0645\u0646 \u0627\u0644\u0645\u0633\u0627\u0639\u062F \u0623\u0648 \u0627\u0644\u062A\u062D\u0644\u064A\u0644 \u0628\u064A\u0642\u0641 \u0647\u0646\u0627 \u0627\u0644\u0623\u0648\u0644\u060C \u0648\u0645\u0627\u0628\u064A\u062A\u063A\u064A\u0651\u0631\u0634 \u0641\u064A \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u063A\u064A\u0631 \u0644\u0645\u0627 \u062A\u0648\u0627\u0641\u0642.","Nothing is waiting. A suggestion from the analyst or the analysis lands here first, and the design does not change until you approve it.")}</p>
        <p class="small-note">${t("\u0639\u0627\u064A\u0632 \u062A\u062C\u0631\u0651\u0628\u061F \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u2192 \xAB\u0645\u0633\u0627\u0639\u062F \u0627\u0644\u062A\u062D\u0644\u064A\u0644\xBB \u2192 \xAB\u062D\u0633\u0651\u0646 \u0627\u0644\u0645\u062D\u0627\u0630\u0627\u0629\xBB.",'To see it: Menu \u2192 "Design analyst" \u2192 "Improve alignment".')}</p>
        ${i?`<p class="small-note" id="rv-last" role="status" aria-live="polite">${i}</p>`:""}
      </div>`,bind:()=>{}};let h=o.filter(e=>e.include).length,g=`
    <div class="group">
      <h3>${t("\u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D","The proposal")}</h3>
      <p style="margin:0"><strong>${a.title}</strong></p>
      ${a.why?`<p class="small-note">${a.why}</p>`:""}
      ${typeof a.confidence=="number"?`<p class="small-note">${t("\u062B\u0642\u0629 \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D","Confidence")}: ${Math.round(a.confidence*100)}%</p>`:""}
      <p class="small-note">${t("\u0627\u0644\u0645\u0633\u062A\u0646\u062F \u0632\u064A \u0645\u0627 \u0647\u0648 \u0644\u062D\u062F \u0645\u0627 \u062A\u062F\u0648\u0633 \xAB\u0637\u0628\u0651\u0642 \u0627\u0644\u0645\u062D\u062F\u062F\xBB. \u0634\u064A\u0644 \u0639\u0644\u0627\u0645\u0629 \u0623\u064A \u0635\u0641 \u0645\u0634 \u0639\u0627\u064A\u0632\u0647.",'The document is unchanged until you press "Apply selected". Clear the tick on any row you do not want.')}</p>
    </div>
    <div class="group">
      <h3>${t("\u0627\u0644\u0635\u0641\u0648\u0641","Rows")} \xB7 <span id="rv-count">${h}/${o.length}</span></h3>
      <div id="rv-rows">
        ${o.map((e,s)=>`
          <label class="row" style="gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--line)">
            <input type="checkbox" data-row="${s}" ${e.include?"checked":""} style="margin-top:3px">
            <span style="flex:1;min-width:0">
              <span style="display:block;font-size:12px">${e.name}</span>
              <span class="small-note" style="display:block;direction:ltr;text-align:start">${r(e)}</span>
            </span>
          </label>`).join("")}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="rv-apply">${t("\u0637\u0628\u0651\u0642 \u0627\u0644\u0645\u062D\u062F\u062F","Apply selected")}</button>
        <button class="btn" id="rv-decline">${t("\u0627\u0631\u0641\u0636 \u0627\u0644\u0643\u0644","Decline all")}</button>
      </div>
      <div class="small-note" id="rv-state" role="status" aria-live="polite">${i}</div>
    </div>`;function v(e){let s=e.querySelector("#rv-state"),d=e.querySelector("#rv-count");e.querySelectorAll("[data-row]").forEach(n=>{n.addEventListener("change",()=>{l.setStagedIncluded(Number(n.dataset.row),n.checked);let y=e.querySelectorAll("[data-row]:checked").length;d&&(d.textContent=`${y}/${e.querySelectorAll("[data-row]").length}`),s&&(s.textContent="")})}),e.querySelector("#rv-apply")?.addEventListener("click",()=>{let n=l.applyStagedEdits();s&&(i=n.ok?t(`\u0627\u062A\u0637\u0628\u0651\u0642 \u0639\u0644\u0649 ${n.applied} \u0637\u0628\u0642\u0629 \u2014 \u062E\u0637\u0648\u0629 \u0648\u0627\u062D\u062F\u0629 \u0641\u064A \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u060C \u0648\u0627\u0644\u0640Undo \u0634\u063A\u0627\u0644.`,`Applied to ${n.applied} layer(s) \u2014 one history step, undoable.`):n.reason==="nothingIncluded"?t("\u0645\u0641\u064A\u0634 \u0635\u0641 \u0645\u062D\u062F\u062F \u2014 \u0639\u0644\u0651\u0645 \u0639\u0644\u0649 \u0635\u0641 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644.","No row is selected \u2014 tick at least one."):t("\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0627\u062A\u0637\u0628\u0651\u0642\u062A.","Nothing was applied."),s.textContent=i),e.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),e.querySelector("#rv-decline")?.addEventListener("click",()=>{i=t("\u0627\u062A\u0631\u0641\u0636 \u2014 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0632\u064A \u0645\u0627 \u0647\u0648.","Declined \u2014 the design is unchanged."),l.clearStagedEdits(),e.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))})}return{title:p("reviewTitle")||t("\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D\u0627\u062A","Review proposals"),html:g,bind:v}}export{$ as reviewSheet};
