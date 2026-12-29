import{a as s}from"./chunk-PLRI72YI.js";import{b as n,c as t}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";function m(a){let o=`
    <div class="group">
      <h3>${t("shapeLibrary")}</h3>
      <div class="preset-grid">
        ${s.map(e=>`<button class="preset" data-shape="${e.id}">${n()==="ar"?e.ar:e.en}<small>${e.nodes.length} ${t("points")}</small></button>`).join("")}
      </div>
      <p class="small-note">${t("shapeLibraryHint")}</p>
    </div>`;function p(e){e.querySelectorAll("[data-shape]").forEach(r=>{r.addEventListener("click",()=>{let i=s.find(l=>l.id===r.dataset.shape);i&&(a.insertShapePreset(i,{size:.5}),a.bus.emit("toast","shapeInserted"))})})}return{title:t("shapeLibrary"),html:o,bind:p}}export{m as shapesSheet};
