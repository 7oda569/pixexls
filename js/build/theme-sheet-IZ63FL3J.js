import{a as u,c as d,e as m,h as g}from"./chunk-LDOGRYGN.js";import{b as h}from"./chunk-26TD22TD.js";import"./chunk-M7AD2PUT.js";function f(){let r=h()==="ar",s=(e,n)=>r?e:n,v=d(),w=`
    <div class="group">
      <h3>${s("\u0634\u0643\u0644 \u0627\u0644\u0648\u0627\u062C\u0647\u0629","Editor theme")}</h3>
      <p class="small-note">${s("\u062F\u0647 \u0634\u0643\u0644 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0645\u0634 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u2014 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0628\u064A\u062A\u0635\u062F\u0651\u0631 \u0632\u064A \u0645\u0627 \u0647\u0648. \u0627\u0644\u0627\u062E\u062A\u064A\u0627\u0631 \u0628\u064A\u062A\u062D\u0641\u0638 \u0639\u0644\u0649 \u062C\u0647\u0627\u0632\u0643.","This is the app\u2019s look, not your design \u2014 the design exports exactly as it is. The choice is saved on your device.")}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        ${u.map(e=>`
          <button class="chip ${e.id===v?"on":""}" data-theme="${e.id}" style="display:flex;align-items:center;gap:6px">
            <span style="display:inline-flex;gap:2px">
              <span style="width:12px;height:12px;border-radius:3px;background:${e.vars["--panel"]};border:1px solid ${e.vars["--line"]}"></span>
              <span style="width:12px;height:12px;border-radius:3px;background:${e.vars["--accent"]}"></span>
            </span>
            ${r?e.ar:e.en}
          </button>`).join("")}
      </div>
      <div class="small-note" id="th-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${s("\u0627\u0644\u062A\u0628\u0627\u064A\u0646 \u0627\u0644\u0645\u0642\u0627\u0633 \u0639\u0644\u0649 \u0627\u0644\u0634\u0627\u0634\u0629","Contrast measured on the screen")}</h3>
      <p class="small-note">${s("\u0627\u0644\u0642\u064A\u0627\u0633 \u0628\u064A\u0645\u0634\u064A \u0639\u0644\u0649 \u0643\u0644 \u0643\u0644\u0645\u0629 \u0638\u0627\u0647\u0631\u0629 \u0642\u062F\u0627\u0645\u0643 (\u0627\u0644\u0645\u062D\u0631\u0631 + \u0627\u0644\u0644\u0648\u062D\u0629 \u062F\u064A) \u0648\u064A\u0642\u064A\u0633\u0647\u0627 \u0639\u0644\u0649 \u0627\u0644\u0644\u0648\u0646 \u0627\u0644\u0644\u064A \u0647\u064A \u0645\u0631\u0633\u0648\u0645\u0629 \u0639\u0644\u064A\u0647 \u0641\u0639\u0644\u064B\u0627 \u2014 \u0648\u0644\u0648 \u0627\u0644\u062E\u0644\u0641\u064A\u0629 \u062A\u062F\u0631\u0651\u062C \u0628\u064A\u0627\u062E\u062F \u0623\u0633\u0648\u0623 \u062F\u0631\u062C\u0629 \u0641\u064A\u0647. \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0644\u064A \u062A\u062D\u062A \u0647\u0648 \u0623\u0642\u0644 \u0643\u0644\u0645\u0629 \u0641\u064A \u0627\u0644\u0634\u0627\u0634\u0629\u060C \u0645\u0634 \u0623\u0642\u0644 \u062E\u0627\u0646\u0629 \u0641\u064A \u062C\u062F\u0648\u0644.","The check walks every visible word on screen (the editor plus this panel) and measures it against the colour it is actually painted on \u2014 for a gradient it takes the worst stop. The number below is the weakest word on screen, not the weakest row in a table.")}</p>
      <div class="list-plain" id="th-audit">
        <li><span class="small-note">${s("\u0628\u064A\u062A\u062D\u0633\u0628\u2026","Measuring\u2026")}</span></li>
      </div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="th-rerun">${s("\u0642\u064A\u0633 \u0627\u0644\u0634\u0627\u0634\u0629 \u062A\u0627\u0646\u064A","Measure the screen again")}</button>
      </div>
      <div class="small-note" id="th-verdict" role="status" aria-live="polite"></div>
    </div>`;function o(e){let n=e.querySelector("#th-audit"),i=e.querySelector("#th-verdict");if(!n)return;let l=[];try{l=g({root:document})}catch{n.innerHTML=`<li><span class="small-note">${s("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0642\u064A\u0633 \u0627\u0644\u0634\u0627\u0634\u0629 \u062F\u0644\u0648\u0642\u062A\u064A.","Could not measure the screen right now.")}</span></li>`;return}n.innerHTML=l.map(a=>{let c=(a.below.length?a.below:a.worst).slice(0,3).map(p=>`<span class="small-note">${p.label} \u2014 ${p.ratio}:1</span>`).join(""),x=a.below.length===0?"\u2713":"\u2717";return`<li style="display:block">
        <div class="row" style="gap:8px;align-items:baseline">
          <span style="flex:1">${r?a.ar:a.en}</span>
          <span class="small-note">${s("\u0623\u0642\u0644 \u0643\u0644\u0645\u0629","weakest word")}: <strong>${a.min===null?"\u2014":a.min+":1"}</strong> \xB7 ${s("\u062A\u062D\u062A \u0664\u066B\u0665","under 4.5")}: <strong>${a.below.length}</strong> ${x}</span>
        </div>
        ${c?`<div class="row wrap" style="gap:8px;margin-top:4px">${c}</div>`:""}
      </li>`}).join("");let t=l.find(a=>a.id===d());i&&(t?t.below.length===0?i.textContent=s(`\u0627\u0644\u062B\u064A\u0645 \u0627\u0644\u062D\u0627\u0644\u064A \u0646\u0636\u064A\u0641: ${t.measured} \u0643\u0644\u0645\u0629 \u0638\u0627\u0647\u0631\u0629\u060C \u0623\u0642\u0644\u0647\u0627 ${t.min}:1.`,`Current theme is clean: ${t.measured} visible words, weakest ${t.min}:1.`):i.textContent=s(`\u0627\u0644\u062B\u064A\u0645 \u0627\u0644\u062D\u0627\u0644\u064A \u0641\u064A\u0647 ${t.below.length} \u0643\u0644\u0645\u0629 \u062A\u062D\u062A \u0664\u066B\u0665:\u0661 \u0645\u0646 ${t.measured} \u2014 \u0623\u0642\u0644\u0647\u0627 ${t.min}:1.`,`Current theme has ${t.below.length} words under 4.5:1 of ${t.measured} \u2014 weakest ${t.min}:1.`):i.textContent="")}function $(e){let n=e.querySelector("#th-state");e.querySelectorAll("[data-theme]").forEach(i=>{i.addEventListener("click",()=>{let l=m(i.dataset.theme);e.querySelectorAll("[data-theme]").forEach(t=>t.classList.toggle("on",t.dataset.theme===l)),n&&(n.textContent=s("\u0627\u062A\u063A\u064A\u0651\u0631 \u2014 \u0628\u064A\u062A\u062D\u0641\u0638 \u0644\u0648\u062D\u062F\u0647.","Changed \u2014 saved automatically.")),o(e)})}),e.querySelector("#th-rerun")?.addEventListener("click",()=>o(e)),requestAnimationFrame(()=>o(e))}return{title:s("\u062B\u064A\u0645\u0627\u062A \u0627\u0644\u0648\u0627\u062C\u0647\u0629","Editor themes"),html:w,bind:$}}export{f as themeSheet};
