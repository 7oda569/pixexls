import{a as o,c as r,e as d,g as p}from"./chunk-6VYLSSE2.js";import{b as l}from"./chunk-TTSH6PFV.js";import"./chunk-M7AD2PUT.js";function $(){let a=l()==="ar",t=(e,s)=>a?e:s,c=r(),h=p(),m=`
    <div class="group">
      <h3>${t("\u0634\u0643\u0644 \u0627\u0644\u0648\u0627\u062C\u0647\u0629","Editor theme")}</h3>
      <p class="small-note">${t("\u062F\u0647 \u0634\u0643\u0644 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0645\u0634 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u2014 \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0628\u064A\u062A\u0635\u062F\u0651\u0631 \u0632\u064A \u0645\u0627 \u0647\u0648. \u0627\u0644\u0627\u062E\u062A\u064A\u0627\u0631 \u0628\u064A\u062A\u062D\u0641\u0638 \u0639\u0644\u0649 \u062C\u0647\u0627\u0632\u0643.","This is the app\u2019s look, not your design \u2014 the design exports exactly as it is. The choice is saved on your device.")}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        ${o.map(e=>`
          <button class="chip ${e.id===c?"on":""}" data-theme="${e.id}" style="display:flex;align-items:center;gap:6px">
            <span style="display:inline-flex;gap:2px">
              <span style="width:12px;height:12px;border-radius:3px;background:${e.vars["--panel"]};border:1px solid ${e.vars["--line"]}"></span>
              <span style="width:12px;height:12px;border-radius:3px;background:${e.vars["--accent"]}"></span>
            </span>
            ${a?e.ar:e.en}
          </button>`).join("")}
      </div>
      <div class="small-note" id="th-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${t("\u0627\u0644\u062A\u0628\u0627\u064A\u0646 \u0627\u0644\u0645\u0642\u0627\u0633","Measured contrast")}</h3>
      <p class="small-note">${t("\u0643\u0644 \u062B\u064A\u0645 \u0628\u064A\u062A\u0642\u0627\u0633 \u0642\u0628\u0644 \u0645\u0627 \u064A\u0638\u0647\u0631: \u0627\u0644\u0646\u0635 \u0639\u0644\u0649 \u0627\u0644\u0644\u0648\u062D\u0629\u060C \u0648\u0627\u0644\u0646\u0635 \u0627\u0644\u0628\u0627\u0647\u062A \u0639\u0644\u0649 \u0627\u0644\u0644\u0648\u062D\u0629\u060C \u0648\u0627\u0644\u0646\u0635 \u0639\u0644\u0649 \u0627\u0644\u062E\u0644\u0641\u064A\u0629 \u2014 \u0644\u0627\u0632\u0645 \u0664\u066B\u0665:\u0661 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644.","Every theme is measured before it ships: text on panel, muted text on panel, and text on background \u2014 4.5:1 minimum.")}</p>
      <div class="list-plain">
        ${h.map(e=>`<li><span>${a?e.ar:e.en}</span><span class="small-note">${e.textOnPanel}:1 \xB7 ${e.mutedOnPanel}:1 \xB7 ${e.textOnBg}:1 ${e.pass?"\u2713":"\u2717"}</span></li>`).join("")}
      </div>
    </div>`;function u(e){let s=e.querySelector("#th-state");e.querySelectorAll("[data-theme]").forEach(n=>{n.addEventListener("click",()=>{let x=d(n.dataset.theme);e.querySelectorAll("[data-theme]").forEach(i=>i.classList.toggle("on",i.dataset.theme===x)),s&&(s.textContent=t("\u0627\u062A\u063A\u064A\u0651\u0631 \u2014 \u0628\u064A\u062A\u062D\u0641\u0638 \u0644\u0648\u062D\u062F\u0647.","Changed \u2014 saved automatically."))})})}return{title:t("\u062B\u064A\u0645\u0627\u062A \u0627\u0644\u0648\u0627\u062C\u0647\u0629","Editor themes"),html:m,bind:u}}export{$ as themeSheet};
