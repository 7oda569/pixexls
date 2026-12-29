import{a as o}from"./chunk-MMQXM2HW.js";import{c as a}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";var v={"add-layer":"\u0625\u0636\u0627\u0641\u0629 \u0637\u0628\u0642\u0629","layer-props":"\u062E\u0635\u0627\u0626\u0635 \u0637\u0628\u0642\u0629","layer-visible":"\u0625\u0638\u0647\u0627\u0631/\u0625\u062E\u0641\u0627\u0621 \u0637\u0628\u0642\u0629","layer-lock":"\u0642\u0641\u0644/\u0641\u062A\u062D \u0637\u0628\u0642\u0629",stroke:"\u0631\u0633\u0645 \u0628\u0627\u0644\u0641\u0631\u0634\u0627\u0629",paint:"\u0631\u0633\u0645",eraser:"\u0645\u0633\u062D","shape-fill":"\u0644\u0648\u0646 \u0634\u0643\u0644","shape-gradient":"\u062A\u062F\u0631\u062C","raster-gradient":"\u062A\u0644\u0648\u064A\u0646 \u0628\u062A\u062F\u0631\u062C","doc-background-gradient":"\u062A\u062F\u0631\u062C \u0627\u0644\u062E\u0644\u0641\u064A\u0629","path-node":"\u0639\u0642\u062F\u0629 \u0645\u0633\u0627\u0631","path-node-move":"\u062A\u062D\u0631\u064A\u0643 \u0639\u0642\u062F\u0629","path-node-pick":"\u0627\u062E\u062A\u064A\u0627\u0631 \u0639\u0642\u062F\u0629","path-close":"\u0625\u063A\u0644\u0627\u0642 \u0645\u0633\u0627\u0631","path-delete-node":"\u062D\u0630\u0641 \u0639\u0642\u062F\u0629","cut-selection":"\u0642\u0635",paste:"\u0644\u0635\u0642","selection-to-layer":"\u062A\u062D\u062F\u064A\u062F \u2190 \u0637\u0628\u0642\u0629","selection-to-path":"\u062A\u062D\u062F\u064A\u062F \u2190 \u0645\u0633\u0627\u0631","fill-selection":"\u062A\u0639\u0628\u0626\u0629",filters:"\u0641\u0644\u0627\u062A\u0631","filters-reset":"\u062A\u0635\u0641\u064A\u0631 \u0641\u0644\u0627\u062A\u0631","doc-name":"\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u0646\u062F",crop:"\u0642\u0635 \u0627\u0644\u0644\u0648\u062D\u0629","transform-doc":"\u062A\u062D\u0648\u064A\u0644 \u0627\u0644\u0644\u0648\u062D\u0629"};function y(t){return v[t]||t}function $(t){let d=`
    <div class="row wrap">
      <input type="text" id="ver-label" class="grow" placeholder="${a("versionLabel")}" maxlength="60">
      <button class="btn primary" id="ver-save">${a("saveVersion")}</button>
    </div>
    <div class="group">
      <h3>${a("stepLog")}</h3>
      <div id="step-log"><p class="small-note">\u2026</p></div>
    </div>
    <div id="ver-list"><p class="small-note">\u2026</p></div>`;async function p(l){let n=l.querySelector("#ver-list"),u=l.querySelector("#step-log"),r=(t.stepLog||[]).slice(-40).reverse();u.innerHTML=r.length?`<ul class="list-plain">${r.map(s=>`
          <li>
            <span class="mono" style="color:var(--muted)">${new Date(s.at).toLocaleTimeString()}</span>
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o(y(s.label))}${s.count>1?` \xD7${s.count}`:""}</span>
          </li>`).join("")}</ul>`:`<p class="small-note">${a("noSteps")}</p>`;let i=async()=>{let s=[];try{s=await t.listVersions()}catch(e){console.error(e)}if(!s.length){n.innerHTML=`<p class="small-note">${a("noVersions")}</p>`;return}n.innerHTML=`<ul class="list-plain">${s.map(e=>`
        <li data-id="${e.id}">
          <span style="min-width:0">
            <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o(e.label||a("untitledVersion"))}</span>
            <span class="mono" style="color:var(--muted)">${new Date(e.createdAt).toLocaleString()} \xB7 ${e.width}\xD7${e.height} \xB7 ${e.layers} ${a("layersCount")}</span>
          </span>
          <span style="display:flex;gap:4px">
            <button class="chip" data-restore="${e.id}">${a("restore")}</button>
            <button class="chip" data-del="${e.id}">${a("delete")}</button>
          </span>
        </li>`).join("")}</ul>`,n.querySelectorAll("[data-restore]").forEach(e=>e.addEventListener("click",async()=>{let c=await t.restoreVersion(e.dataset.restore);t.bus.emit("toast",c?"versionRestored":"loadFailed"),c&&(t.bus.emit("doc:loaded",t.doc),i())})),n.querySelectorAll("[data-del]").forEach(e=>e.addEventListener("click",async()=>{await t.deleteVersion(e.dataset.del),i()}))};l.querySelector("#ver-save").addEventListener("click",async()=>{let s=l.querySelector("#ver-label").value,e=await t.createVersion(s);t.bus.emit("toast",e?"versionSaved":"saveFailed"),l.querySelector("#ver-label").value="",i()}),await i()}return{title:a("versionHistory"),html:d,bind:p}}export{$ as versionsSheet};
