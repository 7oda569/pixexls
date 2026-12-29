import{a as m}from"./chunk-VUNABCZX.js";import{b as n,c as s}from"./chunk-MMQXM2HW.js";import{b as f,c as a}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";function $(i){let r=i.active;if(!r)return{title:a("filters"),html:`<p class="small-note">${a("noLayer")}</p>`,bind:()=>{}};let t=r.filters||{},v=`
    <div class="group">
      <h3>${a("looks")}</h3>
      <div class="row wrap">
        ${m.map(e=>`<button class="chip" data-look="${e.id}">${f()==="ar"?e.ar:e.en}</button>`).join("")}
        <button class="chip" id="look-clear">${a("clearLook")}</button>
      </div>
      <p class="small-note">${a("looksHint")}</p>
    </div>
    <div class="group">
      ${n({id:"fl-blur",label:a("blur"),value:Math.round(t.blur||0),min:0,max:100})}
      ${n({id:"fl-sharpen",label:a("sharpen"),value:Math.round(t.sharpen||0),min:0,max:100})}
      ${n({id:"fl-glow",label:a("glow"),value:Math.round(t.glow||0),min:0,max:100})}
      ${n({id:"fl-noise",label:a("noise"),value:Math.round(t.noise||0),min:0,max:100})}
      ${n({id:"fl-vignette",label:a("vignette"),value:Math.round(t.vignette||0),min:0,max:100})}
      ${n({id:"fl-denoise",label:a("denoise"),value:Math.round(t.denoise||0),min:0,max:100})}
      ${n({id:"fl-clarity",label:a("clarity"),value:Math.round(t.clarity||0),min:0,max:100})}
    </div>
    <div class="group">
      <h3>${a("motionBlur")}</h3>
      ${n({id:"fl-motion",label:a("motionBlur"),value:Math.round(t.motion||0),min:0,max:100})}
      ${n({id:"fl-motion-angle",label:a("angle"),value:Math.round(t.motionAngle||0),min:0,max:360})}
    </div>
    <div class="group">
      <h3>${a("gradMap")}</h3>
      ${n({id:"fl-gradmap",label:a("gradMap"),value:Math.round(t.gradMap||0),min:0,max:100})}
      <div class="row">
        <div class="field"><span class="lbl">${a("shadowColor")}</span><input type="color" id="fl-grad-from" value="${t.gradFrom||"#1b1b3a"}"></div>
        <div class="field"><span class="lbl">${a("highlightColor")}</span><input type="color" id="fl-grad-to" value="${t.gradTo||"#e8b464"}"></div>
      </div>
    </div>
    <button class="btn block" id="fl-reset">${a("resetFilters")}</button>`;function p(e){s(e,"fl-blur",l=>i.setFilters({blur:l})),s(e,"fl-sharpen",l=>i.setFilters({sharpen:l})),s(e,"fl-glow",l=>i.setFilters({glow:l})),s(e,"fl-noise",l=>i.setFilters({noise:l})),s(e,"fl-vignette",l=>i.setFilters({vignette:l})),s(e,"fl-denoise",l=>i.setFilters({denoise:l})),s(e,"fl-clarity",l=>i.setFilters({clarity:l})),s(e,"fl-motion",l=>i.setFilters({motion:l})),s(e,"fl-motion-angle",l=>i.setFilters({motionAngle:l})),s(e,"fl-gradmap",l=>i.setFilters({gradMap:l}));let d=e.querySelector("#fl-grad-from"),o=e.querySelector("#fl-grad-to");d.addEventListener("input",()=>i.setFilters({gradFrom:d.value})),o.addEventListener("input",()=>i.setFilters({gradTo:o.value})),e.querySelectorAll("[data-look]").forEach(l=>{l.addEventListener("click",()=>{let c=i.applyLook(l.dataset.look);i.bus.emit("toast",c.ok?"lookApplied":c.reason||"noLayer"),e.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))})});let u=e.querySelector("#look-clear");u&&u.addEventListener("click",()=>{i.clearLook(),i.bus.emit("toast","lookCleared"),e.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))}),e.querySelector("#fl-reset").addEventListener("click",()=>{i.resetFilters(),e.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))})}return{title:a("filters"),html:v,bind:p}}export{$ as filtersSheet};
