import{b as i,c as d}from"./chunk-MMQXM2HW.js";import{c as t}from"./chunk-J3TSBIVK.js";import{f as r}from"./chunk-4MQE2TXI.js";import"./chunk-JTL2RAAV.js";import"./chunk-M7AD2PUT.js";function o(e){let a=e.active;if(!a)return{title:t("mask"),html:`<p class="small-note">${t("noLayer")}</p>`,bind:()=>{}};let l=a.mask,c=e.toolSettings.wand,b=l&&l.ops.length?r(a):"",m=`
    <div class="group">
      <h3>${t("bgRemove")}</h3>
      <div class="row">
        ${b?`<img class="layer-thumb" src="${b}" alt="">`:""}
        <span class="small-note">${t("bgSeed")} / ${t("bgEdges")}</span>
      </div>
      ${i({id:"bg-tol",label:t("tolerance"),value:c.tolerance,min:4,max:120})}
      ${i({id:"bg-feather",label:t("feather"),value:c.feather,min:0,max:12})}
      <div class="row wrap">
        <button class="chip" id="bg-edges">${t("bgEdges")}</button>
        <button class="chip" id="bg-point">${t("bgSeed")}</button>
      </div>
    </div>
    <div class="group">
      <h3>${t("mask")}</h3>
      <div class="row wrap">
        <button class="chip ${e.maskEditing?"on":""}" id="mk-edit">${t("editMask")}</button>
        <button class="chip" id="mk-add">${t("addMask")}</button>
        <button class="chip" id="mk-invert">${t("invertMask")}</button>
        <button class="chip" id="mk-reset">${t("resetMask")}</button>
        <button class="chip" id="mk-remove">${t("removeMask")}</button>
      </div>
      <p class="small-note">${t("maskHint")}</p>
    </div>`;function u(s){d(s,"bg-tol",n=>{e.toolSettings.wand.tolerance=n}),d(s,"bg-feather",n=>{e.toolSettings.wand.feather=n}),s.querySelector("#bg-edges").addEventListener("click",async()=>{let n=await e.removeBackground({mode:"edges"});e.bus.emit("toast",n.ok?"bgDone":n.reason||"bgNothing"),s.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),s.querySelector("#bg-point").addEventListener("click",()=>{e.setTool("wand"),e.bus.emit("toast","bgSeed")}),s.querySelector("#mk-edit").addEventListener("click",()=>{if(!a.mask){e.bus.emit("toast","maskNeeded");return}e.setMaskEditing(!e.maskEditing),e.maskEditing&&e.setTool("brush"),s.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),s.querySelector("#mk-add").addEventListener("click",()=>{e.addMask(),s.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),s.querySelector("#mk-invert").addEventListener("click",()=>{e.invertMask(),s.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),s.querySelector("#mk-reset").addEventListener("click",()=>{e.resetMask(),s.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),s.querySelector("#mk-remove").addEventListener("click",()=>{e.removeMask(),s.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))})}return{title:t("mask"),html:m,bind:u}}export{o as maskSheet};
