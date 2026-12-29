import{c as t}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";function l(e){let a=e.active,c=!!e.persp,n=`
    <div class="group">
      <h3>${t("perspective")}</h3>
      <p class="small-note">${t("perspHint")}</p>
      <div class="row wrap">
        <button class="chip" id="ps-start">${t("perspStart")}</button>
        <button class="chip" id="ps-apply">${t("perspApply")}</button>
        <button class="chip" id="ps-cancel">${t("cancel")}</button>
      </div>
      <p class="small-note">${c?t("perspActive"):""}</p>
    </div>`;function i(p){p.querySelector("#ps-start").addEventListener("click",()=>{let s=e.startPerspective();if(!s.ok){e.bus.emit("toast",s.reason||"noLayer");return}e.setTool("persp"),e.bus.emit("toast","perspDrag")}),p.querySelector("#ps-apply").addEventListener("click",()=>{let s=e.applyPerspective();e.bus.emit("toast",s.ok?"perspDone":s.reason||"perspFailed"),s.ok&&(e.setTool("move"),p.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0})))}),p.querySelector("#ps-cancel").addEventListener("click",()=>{e.cancelPerspective(),e.setTool("move"),p.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))})}return{title:t("perspective"),html:n,bind:i}}export{l as perspectiveSheet};
