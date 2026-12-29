import{a as l,b,c as u,e as m}from"./chunk-3SQELEUM.js";import{a as r}from"./chunk-MMQXM2HW.js";import{c as t}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";function S(s,n){let o=s.doc,i=b(),g=`
    <div class="group">
      <h3>${t("docInfo")}</h3>
      <div class="row"><span class="lbl">${t("fileName")}</span><span class="grow"></span><span class="mono">${r(o.name)}</span></div>
      <div class="row"><span class="lbl">${t("width")} \xD7 ${t("height")}</span><span class="grow"></span><span class="mono">${o.width} \xD7 ${o.height}</span></div>
      <div class="row"><span class="lbl">${t("layersCount")}</span><span class="grow"></span><span class="mono">${o.layers.length}</span></div>
      <div class="row"><span class="lbl">${t("historySteps")}</span><span class="grow"></span><span class="mono">${s.history.depth}</span></div>
      <div class="row"><span class="lbl">${t("background")}</span><span class="grow"></span>
        <input type="color" id="doc-bg" value="${r(o.backgroundColor)}">
        <button class="chip ${o.background==="transparent"?"on":""}" id="doc-bg-toggle">${o.background==="transparent"?t("transparent"):t("solidColor")}</button>
      </div>
    </div>
    <div class="group">
      <h3>${t("importImage")} / ${t("exportPng")}</h3>
      <div class="row wrap">
        <button class="btn" id="doc-import">${t("importImage")}</button>
        <button class="btn" id="doc-export-png">${t("exportPng")}</button>
        <button class="btn" id="doc-export-jpg">${t("exportJpg")}</button>
      </div>
      <div class="row wrap">
        <button class="btn" id="doc-export-psd">${t("exportPsd")}</button>
        <button class="btn" id="doc-export-svg">${t("exportSvg")}</button>
        <button class="btn" id="doc-export-pdf">${t("exportPdf")}</button>
      </div>
      <p class="small-note">${t("exportHint")}</p>
      <div class="row wrap">
        <button class="btn" id="doc-save-file">${t("saveProjectFile")}</button>
        <button class="btn" id="doc-open-file">${t("openProjectFile")}</button>
      </div>
      <p class="small-note">${t("projectFileHint")}</p>
      <div class="row"><span class="lbl">${t("exportJpegQuality")}</span><span class="grow"></span>
        <input type="number" class="num" id="doc-jpg-q" value="92" min="30" max="100">
      </div>
    </div>
    <div class="group" id="doc-safezone-group">
      <h3>\u0645\u0646\u0627\u0637\u0642 \u0623\u0645\u0627\u0646 \u0627\u0644\u0645\u0646\u0635\u0627\u062A</h3>
      <p class="small-note">\u0623\u0634\u0631\u0637\u0629 \u0634\u0641\u0627\u0641\u0629 \u0628\u062A\u0648\u0631\u064A\u0643 \u0627\u0644\u062C\u0632\u0621 \u0627\u0644\u0644\u064A \u0648\u0627\u062C\u0647\u0629 \u0627\u0644\u0645\u0646\u0635\u0629 \u0628\u062A\u063A\u0637\u064A\u0647 (\u0647\u064A\u062F\u0631 \u0627\u0644\u0633\u062A\u0648\u0631\u064A\u060C \u0634\u0631\u064A\u0637 \u0627\u0644\u0631\u062F\u060C \u0627\u0644\u0643\u0627\u0628\u0634\u0646). \u0627\u0644\u0623\u0631\u0642\u0627\u0645 <b>\u062A\u0642\u062F\u064A\u0631\u064A\u0629</b> \u0648\u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u062A\u0639\u062F\u064A\u0644\u060C \u0648<b>\u0645\u0627\u0628\u062A\u0637\u0644\u0639\u0634 \u0641\u064A \u0627\u0644\u062A\u0635\u062F\u064A\u0631</b> \u2014 \u0645\u0631\u0633\u0648\u0645\u0629 \u0639\u0644\u0649 \u0637\u0628\u0642\u0629 \u0627\u0644\u0639\u0631\u0636 \u0628\u0633.</p>
      <div class="row wrap" style="gap:6px">
        <div class="field grow" style="min-width:170px"><span class="lbl">\u0627\u0644\u0645\u0646\u0635\u0629</span>
          <select id="zone-preset">
            ${l.map(e=>`<option value="${e.id}" ${i&&i.id===e.id||!i&&e.id==="none"?"selected":""}>${r(e.name)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="row wrap" style="gap:6px">
        <div class="field" style="min-width:80px"><span class="lbl">\u0641\u0648\u0642 (px)</span>
          <input type="number" class="num" id="zone-top" value="${i?i.top:0}" min="0" max="2000"></div>
        <div class="field" style="min-width:80px"><span class="lbl">\u062A\u062D\u062A (px)</span>
          <input type="number" class="num" id="zone-bottom" value="${i?i.bottom:0}" min="0" max="2000"></div>
        <div class="field" style="min-width:80px"><span class="lbl">\u0627\u0644\u062D\u0627\u0641\u0629 (px)</span>
          <input type="number" class="num" id="zone-side" value="${i?i.side:0}" min="0" max="1000"></div>
      </div>
      <div class="row wrap">
        <button class="btn primary" id="zone-apply">\u0637\u0628\u0651\u0642 \u0627\u0644\u0645\u0646\u0627\u0637\u0642</button>
        <button class="btn" id="zone-clear">\u0634\u064A\u0644\u0647\u0627</button>
      </div>
      <p class="small-note" id="zone-note">${i?`\u0627\u0644\u0645\u0646\u0627\u0637\u0642 \u0628\u062A\u063A\u0637\u064A ${Math.round(m(i,o)*100)}\u066A \u0645\u0646 \u0627\u0644\u0644\u0648\u062D\u0629`:"\u0645\u0641\u064A\u0634 \u0645\u0646\u0627\u0637\u0642 \u0638\u0627\u0647\u0631\u0629"}</p>
    </div>
    <div class="group" id="doc-guides-group">
      <h3>\u0623\u062F\u0644\u0629 \u062D\u0631\u0629 (Guides)</h3>
      <p class="small-note">\u062F\u0644\u064A\u0644 = \u062E\u0637 \u0628\u062A\u062D\u062F\u062F\u0647 \u0628\u0646\u0641\u0633\u0643\u060C \u0628\u064A\u0641\u0636\u0644 \u0645\u0631\u0633\u0648\u0645 \u0639\u0644\u0649 \u0627\u0644\u0644\u0648\u062D\u0629 \u0648\u0627\u0644\u0637\u0628\u0642\u0627\u062A \u0628\u062A\u0644\u0632\u0642 \u0641\u064A\u0647 \u0648\u0642\u062A \u0627\u0644\u0633\u062D\u0628 (\u0632\u064A \u062D\u0648\u0627\u0641 \u0627\u0644\u0644\u0648\u062D\u0629 \u0648\u0627\u0644\u0637\u0628\u0642\u0627\u062A). \u0628\u0623\u062F\u0627\u0629 \u0627\u0644\u062A\u062D\u0631\u064A\u0643: \u0627\u0633\u062D\u0628 \u0627\u0644\u062F\u0644\u064A\u0644 \u0646\u0641\u0633\u0647 \u0644\u062A\u063A\u064A\u064A\u0631 \u0645\u0643\u0627\u0646\u0647\u060C \u0648\u0627\u0633\u062D\u0628\u0647 \u0628\u0631\u0651\u0647 \u0627\u0644\u0644\u0648\u062D\u0629 \u0639\u0634\u0627\u0646 \u062A\u062D\u0630\u0641\u0647.</p>
      <div class="row wrap">
        <div class="field" style="min-width:90px"><span class="lbl">\u0631\u0623\u0633\u064A (x)</span>
          <input type="number" class="num" id="doc-guide-x" value="${Math.round(o.width/2)}" min="0" max="${o.width}"></div>
        <button class="chip" id="doc-guide-add-x">\u0623\u0636\u0641 \u062F\u0644\u064A\u0644 \u0631\u0623\u0633\u064A</button>
        <div class="field" style="min-width:90px"><span class="lbl">\u0623\u0641\u0642\u064A (y)</span>
          <input type="number" class="num" id="doc-guide-y" value="${Math.round(o.height/2)}" min="0" max="${o.height}"></div>
        <button class="chip" id="doc-guide-add-y">\u0623\u0636\u0641 \u062F\u0644\u064A\u0644 \u0623\u0641\u0642\u064A</button>
      </div>
      <div class="row wrap" id="doc-guide-list" style="gap:4px">
        ${(o.guides||[]).length?o.guides.map(e=>`<button class="chip" data-guide-del="${e.id}" title="\u0627\u0636\u063A\u0637 \u0644\u0644\u062D\u0630\u0641">${e.axis==="x"?"\u0631\u0623\u0633\u064A":"\u0623\u0641\u0642\u064A"} ${e.pos} \u2715</button>`).join(""):'<span class="small-note">\u0645\u0641\u064A\u0634 \u0623\u062F\u0644\u0629 \u0644\u0633\u0647.</span>'}
      </div>
      <div class="row wrap">
        <button class="btn" id="doc-guide-clear">\u0627\u0645\u0633\u062D \u0643\u0644 \u0627\u0644\u0623\u062F\u0644\u0629</button>
        <button class="chip ${s.rulers!==!1?"on":""}" id="doc-rulers">\u0645\u0633\u0627\u0637\u0631</button>
      </div>
    </div>
    <div class="group">
      <h3>${t("canvasTransform")}</h3>
      <div class="row wrap">
        <div class="field" style="min-width:100px"><span class="lbl">${t("width")}</span>
          <input type="number" class="num" id="doc-w" value="${o.width}" min="16" max="5000"></div>
        <div class="field" style="min-width:100px"><span class="lbl">${t("height")}</span>
          <input type="number" class="num" id="doc-h" value="${o.height}" min="16" max="5000"></div>
        <button class="chip ${s.resizeScaleContent?"on":""}" id="doc-scale-toggle">${t("scaleContent")}</button>
        <button class="btn" id="doc-resize">${t("applyResize")}</button>
      </div>
      <div class="row wrap">
        <button class="chip" id="doc-rot-cw">${t("rotateCw")}</button>
        <button class="chip" id="doc-rot-ccw">${t("rotateCcw")}</button>
        <button class="chip" id="doc-flip-h">${t("flipH")}</button>
        <button class="chip" id="doc-flip-v">${t("flipV")}</button>
        <button class="chip" id="doc-crop-sel" title="${t("cropToSelectionHint")}">${t("cropToSelection")}</button>
      </div>
      <div class="row wrap">
        <div class="field" style="min-width:90px"><span class="lbl">${t("marginPx")}</span>
          <input type="number" class="num" id="doc-margin" value="40" min="1" max="2000"></div>
        <button class="chip" id="doc-expand" title="${t("expandHint")}">${t("expandCanvas")}</button>
        <button class="chip" id="doc-crop-art" title="${t("cropToArtworkHint")}">${t("cropToArtwork")}</button>
      </div>
      <p class="small-note">${t("canvasTransformHint")}</p>
    </div>
    <div class="group">
      <h3>${t("projects")}</h3>
      <div class="row wrap">
        <button class="btn primary" id="doc-save">${t("save")}</button>
        <button class="btn" id="doc-new">${t("newDoc")}</button>
        <button class="btn" id="doc-duplicate">${t("duplicateLayer")}</button>
      </div>
    </div>`;function y(e){let v=e.querySelector("#doc-bg");v.addEventListener("input",()=>{s.doc.backgroundColor=v.value,s.doc.background="color",s.commit("doc-bg",{coalesce:!0}),e.querySelector("#doc-bg-toggle").textContent=t("solidColor")}),e.querySelector("#doc-bg-toggle").addEventListener("click",()=>{s.doc.background=s.doc.background==="color"?"transparent":"color",s.commit("doc-bg",{coalesce:!1}),e.querySelector("#doc-bg-toggle").textContent=s.doc.background==="transparent"?t("transparent"):t("solidColor")}),e.querySelector("#doc-import").addEventListener("click",()=>n.importImage()),e.querySelector("#doc-export-png").addEventListener("click",()=>n.exportAs("png")),e.querySelector("#doc-export-jpg").addEventListener("click",()=>{let c=Math.max(30,Math.min(100,Number(e.querySelector("#doc-jpg-q").value)||92))/100;n.exportAs("jpg",c)}),e.querySelector("#doc-export-psd").addEventListener("click",()=>n.exportAs("psd")),e.querySelector("#doc-export-svg").addEventListener("click",()=>n.exportAs("svg")),e.querySelector("#doc-export-pdf").addEventListener("click",()=>n.exportAs("pdf")),e.querySelector("#zone-preset")?.addEventListener("change",c=>{let a=l.find(d=>d.id===c.target.value);a&&(e.querySelector("#zone-top").value=a.top,e.querySelector("#zone-bottom").value=a.bottom,e.querySelector("#zone-side").value=a.side)}),e.querySelector("#zone-apply")?.addEventListener("click",()=>{let c=e.querySelector("#zone-preset")?.value||"none",a=l.find($=>$.id===c),d={id:c,name:a?a.name:"\u0645\u0646\u0627\u0637\u0642 \u0623\u0645\u0627\u0646",top:Number(e.querySelector("#zone-top")?.value),bottom:Number(e.querySelector("#zone-bottom")?.value),side:Number(e.querySelector("#zone-side")?.value)},p=u(d);s.setSafeZone(p),n.toast?.(p?"\u0627\u0644\u0645\u0646\u0627\u0637\u0642 \u0638\u0627\u0647\u0631\u0629":"\u0645\u0641\u064A\u0634 \u0645\u0646\u0627\u0637\u0642",!!p),n.refresh?.()}),e.querySelector("#zone-clear")?.addEventListener("click",()=>{u(null),s.setSafeZone(null),n.toast?.("\u0627\u0644\u0645\u0646\u0627\u0637\u0642 \u0627\u062A\u0634\u0627\u0644\u062A",!0),n.refresh?.()}),e.querySelector("#doc-guide-add-x")?.addEventListener("click",()=>{let c=Number(e.querySelector("#doc-guide-x")?.value),a=s.addGuide("x",c);n.toast?.(a?`\u062F\u0644\u064A\u0644 \u0631\u0623\u0633\u064A \u0639\u0646\u062F ${a.pos}`:"\u0645\u0642\u062F\u0631\u062A\u0634 \u0623\u0636\u064A\u0641 \u0627\u0644\u062F\u0644\u064A\u0644",!!a),n.refresh?.()}),e.querySelector("#doc-guide-add-y")?.addEventListener("click",()=>{let c=Number(e.querySelector("#doc-guide-y")?.value),a=s.addGuide("y",c);n.toast?.(a?`\u062F\u0644\u064A\u0644 \u0623\u0641\u0642\u064A \u0639\u0646\u062F ${a.pos}`:"\u0645\u0642\u062F\u0631\u062A\u0634 \u0623\u0636\u064A\u0641 \u0627\u0644\u062F\u0644\u064A\u0644",!!a),n.refresh?.()}),e.querySelectorAll("[data-guide-del]").forEach(c=>{c.addEventListener("click",()=>{s.removeGuide(c.dataset.guideDel),n.refresh?.()})}),e.querySelector("#doc-rulers")?.addEventListener("click",()=>{let c=s.setRulers(s.rulers===!1);n.toast?.(c?"\u0627\u0644\u0645\u0633\u0627\u0637\u0631 \u0638\u0627\u0647\u0631\u0629":"\u0627\u0644\u0645\u0633\u0627\u0637\u0631 \u0627\u062A\u062E\u0641\u062A",c),n.refresh?.()}),e.querySelector("#doc-guide-clear")?.addEventListener("click",()=>{let c=s.clearGuides();n.toast?.(c?"\u0627\u062A\u0645\u0633\u062D\u062A \u0643\u0644 \u0627\u0644\u0623\u062F\u0644\u0629":"\u0645\u0641\u064A\u0634 \u0623\u062F\u0644\u0629",c),n.refresh?.()});let w=()=>{let c=Number(e.querySelector("#doc-w").value),a=Number(e.querySelector("#doc-h").value),d=s.resizeCanvas(c,a,{scaleContent:s.resizeScaleContent});s.bus.emit("toast",d.ok?"canvasResized":d.reason||"noDoc"),n.refresh()};e.querySelector("#doc-scale-toggle").addEventListener("click",c=>{s.resizeScaleContent=!s.resizeScaleContent,c.currentTarget.classList.toggle("on",s.resizeScaleContent)}),e.querySelector("#doc-resize").addEventListener("click",w),e.querySelector("#doc-rot-cw").addEventListener("click",()=>{let c=s.rotateCanvas("cw");s.bus.emit("toast",c.ok?"canvasRotated":c.reason||"noDoc"),c.droppedMasks&&s.bus.emit("toast","masksDropped"),n.refresh()}),e.querySelector("#doc-rot-ccw").addEventListener("click",()=>{let c=s.rotateCanvas("ccw");s.bus.emit("toast",c.ok?"canvasRotated":c.reason||"noDoc"),c.droppedMasks&&s.bus.emit("toast","masksDropped"),n.refresh()}),e.querySelector("#doc-flip-h").addEventListener("click",()=>{s.flipCanvas("h"),n.refresh()}),e.querySelector("#doc-flip-v").addEventListener("click",()=>{s.flipCanvas("v"),n.refresh()}),e.querySelector("#doc-crop-sel").addEventListener("click",()=>{let c=s.selection&&s.selection.active?s.selection.bounds:null;if(!c){s.bus.emit("toast","cropNeedsSelection");return}let a=s.cropCanvasTo({x:c.x,y:c.y,w:c.w,h:c.h});s.bus.emit("toast",a.ok?"croppedToSelection":a.reason||"cropNeedsSelection",a.ok),a.ok&&n.refresh&&n.refresh()}),e.querySelector("#doc-expand").addEventListener("click",()=>{let c=Math.max(1,Math.min(2e3,Math.round(Number(e.querySelector("#doc-margin").value)||40))),a=s.expandCanvas(c);s.bus.emit("toast",a.ok?"canvasExpanded":a.reason||"noMargin",a.ok),a.ok&&n.refresh&&n.refresh()}),e.querySelector("#doc-crop-art").addEventListener("click",()=>{let c=Math.max(0,Math.min(2e3,Math.round(Number(e.querySelector("#doc-margin").value)||0))),a=s.cropCanvasToArtwork({padding:c});s.bus.emit("toast",a.ok?"croppedToArtwork":a.reason||"noArtwork",a.ok),a.ok&&n.refresh&&n.refresh()}),e.querySelector("#doc-save-file").addEventListener("click",()=>{let c=s.saveProjectFile();s.bus.emit("toast",c.ok?"projectFileSaved":c.reason||"noDoc")}),e.querySelector("#doc-open-file").addEventListener("click",()=>n.openProjectFile()),e.querySelector("#doc-save").addEventListener("click",()=>n.saveNow()),e.querySelector("#doc-new").addEventListener("click",()=>n.newDocument()),e.querySelector("#doc-duplicate").addEventListener("click",()=>n.duplicateDocument())}return{title:t("document"),html:g,bind:y}}export{S as docSheet};
