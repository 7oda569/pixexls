import{b as de,d as ue,e as pe,f as ye,g as fe}from"./chunk-A2D2R55J.js";import{a as oe}from"./chunk-JZBZPVJK.js";import{a as m,b as L,c as w,f as G}from"./chunk-MMQXM2HW.js";import{b as h,c as l}from"./chunk-J3TSBIVK.js";import{m as re}from"./chunk-6B7ZXXQF.js";var T="";function Ee(a,{compact:S=!1}={}){let g=a.doc,c=a.active,F=g.groups||[],q=a.layersFilter||{query:"",kind:"all"},ve=a.layerFilterCounts(),P=e=>a.layerMatchesFilter(e,q),A=e=>F.find(i=>i.id===e)||null,O=(e,i)=>{let u=g.layers.findIndex(k=>k.id===e.id),f=a.isLayerSelected(e.id);return`<div class="layer-item ${i?"in-group":""} ${e.id===g.activeLayerId?"active":""} ${f?"picked":""}" data-id="${e.id}" data-index="${u}" tabindex="0" role="option" aria-selected="${e.id===g.activeLayerId}">
      <div class="drag-handle" data-drag="1" aria-hidden="true">${f?"\u2713":"\u283F"}</div>
      <canvas class="layer-thumb" width="34" height="34" data-thumb="${e.id}"></canvas>
      <div class="layer-meta">
        <div class="layer-name">${m(e.name)}</div>
        <div class="layer-sub">${e.smartId?"Smart \xB7 ":""}${m(l(e.type))} \xB7 ${Math.round(e.opacity*100)}%${e.blend!=="normal"?` \xB7 ${m(e.blend)}`:""}</div>
      </div>
      <div class="layer-btns">
        <button class="mini-btn ${e.visible?"on":""}" data-act="visible" title="${l("visible")}">
          <svg viewBox="0 0 24 24">${e.visible?'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>':'<path d="M3 3l18 18"/><path d="M2 12s3.5-7 10-7c2 0 3.7.7 5.2 1.7M22 12s-3.5 7-10 7c-2 0-3.7-.7-5.2-1.7"/>'}</svg>
        </button>
        <button class="mini-btn ${e.locked?"on":""}" data-act="lock" title="${l("locked")}">
          <svg viewBox="0 0 24 24">${e.locked?'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>':'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7-2.6"/>'}</svg>
        </button>
        <button class="mini-btn" data-act="up" title="${l("up")}"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
        <button class="mini-btn" data-act="down" title="${l("down")}"><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>
        <button class="mini-btn" data-act="copy" title="${l("copyLayerToPages")}"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="12" height="14" rx="2"/><path d="M9 18h9a2 2 0 0 0 2-2V8"/></svg></button>
        <button class="mini-btn" data-act="dup" title="${l("duplicateLayer")}"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5H6a1 1 0 0 0-1 1v9"/></svg></button>
        <button class="mini-btn" data-act="del" title="${l("deleteLayer")}"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>
      </div>
    </div>`},be=e=>{let i=g.layers.filter(u=>u.group===e.id&&P(u)).length;return`<div class="layer-group ${e.visible?"":"off"}" data-gid="${e.id}">
      <button class="mini-btn" data-gact="collapse" title="${e.collapsed?l("expandGroup"):l("collapseGroup")}">
        <svg viewBox="0 0 24 24">${e.collapsed?'<path d="M9 6l6 6-6 6"/>':'<path d="M6 9l6 6 6-6"/>'}</svg>
      </button>
      <span class="folder-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
      </span>
      <div class="layer-meta">
        <div class="layer-name">${m(e.name)}</div>
        <div class="layer-sub">${i} ${l("layersCount")}</div>
      </div>
      <div class="layer-btns">
        <button class="mini-btn ${e.visible?"on":""}" data-gact="visible" title="${l("visible")}">
          <svg viewBox="0 0 24 24">${e.visible?'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>':'<path d="M3 3l18 18"/><path d="M2 12s3.5-7 10-7c2 0 3.7.7 5.2 1.7M22 12s-3.5 7-10 7c-2 0-3.7-.7-5.2-1.7"/>'}</svg>
        </button>
        <button class="mini-btn" data-gact="del" title="${l("ungroup")}"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>
      </div>
    </div>`},he=(()=>{let e=new Set,i="";for(let u of[...g.layers].reverse().filter(P))if(u.group){let f=A(u.group);if(f&&!e.has(f.id)&&(e.add(f.id),i+=be(f)),f&&f.collapsed)continue;i+=O(u,!0)}else i+=O(u,!1);return i})(),ge=`${S?"":`<div class="group">
      <div class="row wrap">
        <button class="chip" data-add="raster">${l("addRaster")}</button>
        <button class="chip" data-add="text">${l("addText")}</button>
        <button class="chip" data-add="shape">${l("addShape")}</button>
        <button class="chip" data-add="image">${l("addImage")}</button>
        <button class="chip" data-add="path">${l("pen")}</button>
        <button class="chip" id="layer-merge">${l("mergeDown")}</button>
        <button class="chip" id="layer-flatten">${l("flatten")}</button>
        <button class="chip" id="layer-group-new">${l("newGroup")}</button>
        <button class="chip" id="layer-paste" title="${l("pasteLayersHint")}">${l("pasteLayers")}${(a.readLayerClipboard()||{layers:[]}).layers.length?` (${a.readLayerClipboard().layers.length})`:""}</button>
        ${a.pageCount()>1?`<select id="layer-paste-page" title="${l("pastePageHint")}" style="max-width:150px">
          ${(a.doc.pages||[]).map((e,i)=>`<option value="${i}" ${i===(a.doc.activePage||0)?"selected":""}>${l("pasteInto")} ${m(e.name||`\u0635\u0641\u062D\u0629 ${i+1}`)}</option>`).join("")}
        </select>`:""}
        <button class="chip ${a.multiSelectMode?"on":""}" id="layer-multi" title="${document.documentElement.lang==="en"?"Shift+click on the canvas adds or removes a layer \xB7 Alt+click picks the layer underneath the active one":"Shift+\u0636\u063A\u0637 \u0639\u0644\u0649 \u0627\u0644\u0643\u0627\u0646\u0641\u0633 \u0628\u064A\u0636\u064A\u0641 \u0623\u0648 \u064A\u0634\u064A\u0644 \u0637\u0628\u0642\u0629 \xB7 Alt+\u0636\u063A\u0637 \u0628\u064A\u062E\u062A\u0627\u0631 \u0627\u0644\u0637\u0628\u0642\u0629 \u0627\u0644\u0644\u064A \u062A\u062D\u062A \u0627\u0644\u0646\u0634\u0637\u0629"}">${l("multiSelect")}</button>
        <button class="chip" id="layers-lock-all">${l("lockAll")}</button>
        <button class="chip" id="layers-unlock-all">${l("unlockAll")}</button>
        <button class="chip" id="layers-hide-all">${l("hideAll")}</button>
        <button class="chip" id="layers-show-all">${l("showAll")}</button>
      </div>
    </div>`}
    <div class="group">
      <input type="text" id="layer-search" class="grow" placeholder="${l("searchLayers")}" value="${m(q.query||"")}">
      <div class="row wrap" style="margin-top:8px">
        ${[["all","allLayers"],["hidden","hiddenLayers"],["locked","lockedLayers"],["text","textLayers"],["shape","shapeLayers"],["image","imageLayers"],["smart","smartLayers"]].map(([e,i])=>`<button class="chip ${q.kind===e?"on":""}" data-filter="${e}">${l(i)} (${ve[e]})</button>`).join("")}
      </div>
      <p class="small-note">${l("showingLayers")}: ${g.layers.filter(P).length} / ${g.layers.length}</p>
    </div>
    <p class="small-note" id="layer-kb-hint">${h()==="ar"?"\u0628\u0627\u0644\u0643\u064A\u0628\u0648\u0631\u062F: Tab \u0644\u0644\u0642\u0627\u0626\u0645\u0629 \xB7 \u0623\u0633\u0647\u0645 \u0644\u0644\u062A\u0646\u0642\u0644 \xB7 Alt+\u0633\u0647\u0645 \u0644\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0637\u0628\u0642\u0629 \xB7 Delete \u0644\u0644\u062D\u0630\u0641":"Keyboard: Tab to the list \xB7 arrows to move \xB7 Alt+arrow to reorder \xB7 Delete to remove"}</p>
    <div class="layer-list" id="${S?"layer-list-side":"layer-list"}">${he||`<p class="small-note">${q.query||q.kind!=="all"?l("noMatchingLayers"):l("noLayer")}</p>`}</div>
    ${(()=>{let e=a.selectedLayerIds.length,i=e>1?h()==="ar"?`\u0627\u0644\u0645\u062D\u0627\u0630\u0627\u0629 \u0639\u0644\u0649 <b>\u062D\u062F\u0648\u062F \u0627\u0644\u062A\u062D\u062F\u064A\u062F</b> (${e} \u0637\u0628\u0642\u0627\u062A)`:`Aligning inside the <b>selection box</b> (${e} layers)`:h()==="ar"?"\u0627\u0644\u0645\u062D\u0627\u0630\u0627\u0629 \u0639\u0644\u0649 <b>\u0627\u0644\u0643\u0627\u0646\u0641\u0633</b> (\u0637\u0628\u0642\u0629 \u0648\u0627\u062D\u062F\u0629)":"Aligning to the <b>canvas</b> (one layer)";return`<div class="group">
      <h3>${l("alignDistribute")}${e>1?` (${e})`:""}</h3>
      <p class="small-note" id="align-target">${i}</p>
      <div class="row wrap">
        <button class="chip" data-align="left">${l("alignLeft")}</button>
        <button class="chip" data-align="hcenter">${l("alignCenterH")}</button>
        <button class="chip" data-align="right">${l("alignRight")}</button>
        <button class="chip" data-align="top">${l("alignTop")}</button>
        <button class="chip" data-align="vcenter">${l("alignCenterV")}</button>
        <button class="chip" data-align="bottom">${l("alignBottom")}</button>
        <button class="chip" data-dist="h">${l("distributeH")}</button>
        <button class="chip" data-dist="v">${l("distributeV")}</button>
        <button class="chip" data-space="h" title="${h()==="ar"?"\u0645\u0633\u0627\u0641\u0627\u062A \u0645\u062A\u0633\u0627\u0648\u064A\u0629 \u0628\u064A\u0646 \u0627\u0644\u0637\u0628\u0642\u0627\u062A (\u0645\u0634 \u0627\u0644\u0645\u0631\u0627\u0643\u0632)":"Equal gaps between the layers (not equal centres)"}">${h()==="ar"?"\u0645\u0633\u0627\u0641\u0627\u062A \u0645\u062A\u0633\u0627\u0648\u064A\u0629 \u2194":"Equal gaps \u2194"}</button>
        <button class="chip" data-space="v" title="${h()==="ar"?"\u0645\u0633\u0627\u0641\u0627\u062A \u0645\u062A\u0633\u0627\u0648\u064A\u0629 \u0628\u064A\u0646 \u0627\u0644\u0637\u0628\u0642\u0627\u062A (\u0645\u0634 \u0627\u0644\u0645\u0631\u0627\u0643\u0632)":"Equal gaps between the layers (not equal centres)"}">${h()==="ar"?"\u0645\u0633\u0627\u0641\u0627\u062A \u0645\u062A\u0633\u0627\u0648\u064A\u0629 \u2195":"Equal gaps \u2195"}</button>
        <button class="chip" data-clip="below">\u0642\u0635 \u0644\u0644\u0637\u0628\u0642\u0629 \u0627\u0644\u0644\u064A \u062A\u062D\u062A\u0647\u0627</button>
        <button class="chip" data-clip="clear">\u0634\u064A\u0644 \u0627\u0644\u0642\u0635</button>
        <button class="chip" data-bool="union">\u0627\u062A\u062D\u0627\u062F</button>
        <button class="chip" data-bool="subtract">\u0637\u0631\u062D</button>
        <button class="chip" data-bool="intersect">\u062A\u0642\u0627\u0637\u0639</button>
        <button class="chip" id="layers-front">${l("bringToFront")}</button>
        <button class="chip" id="layers-back">${l("sendToBack")}</button>
        <button class="chip" id="sel-all-layers">${l("selectAllLayers")}</button>
        <button class="chip" id="sel-clear-layers">${l("clearSelection")}</button>
      </div>
      <p class="small-note">${l("alignHint")}</p>
    </div>`})()}
    ${!S&&c&&c.ops?.some(e=>e.type==="image")?`<div class="group">
      <h3>${l("smartObject")}</h3>
      <div class="row wrap">
        ${c.smartId?`<span class="badge ok">Smart</span>
             <button class="chip" id="smart-replace">${l("replaceSource")}</button>
             <button class="chip" id="smart-reset">${l("resetTransform")}</button>
             <button class="chip" id="smart-detach">${l("detachSmart")}</button>`:`<button class="chip" id="smart-make">${l("makeSmart")}</button>`}
      </div>
      <p class="small-note">${l("smartHint")}</p>
    </div>`:""}
    ${!S&&c?`<div class="group">
      <div class="field"><span class="lbl">${l("group")}</span>
        ${G({id:"layer-group",options:[{value:"",label:l("noGroup")}].concat(F.map(e=>({value:e.id,label:e.name}))),value:c.group||""})}
      </div>
      ${c.group?`<div class="field"><span class="lbl">${l("groupName")}</span>
        <input type="text" id="group-rename" value="${m((A(c.group)||{}).name||"")}" maxlength="60"></div>`:""}
      <div class="field"><span class="lbl">${l("rename")}</span>
        <input type="text" id="layer-rename" value="${m(c.name)}" maxlength="60"></div>
      ${L({id:"layer-opacity",label:l("opacity"),value:Math.round(c.opacity*100),min:0,max:100,step:1})}
      <div class="field"><span class="lbl">${l("blendMode")}</span>
        ${G({id:"layer-blend",options:oe.map(e=>({value:e,label:l(e.replace(/-([a-z])/g,(i,u)=>u.toUpperCase()))||e})),value:c.blend})}
      </div>
    </div>`:""}
    ${!S&&c?`<div class="group">
      <h3>${l("layerEffects")}</h3>
      <div class="row wrap">
        <button class="chip ${c.effects?.shadow?.on?"on":""}" data-fx-toggle="shadow">${l("dropShadow")}</button>
        <button class="chip ${c.effects?.stroke?.on?"on":""}" data-fx-toggle="stroke">${l("outline")}</button>
        <button class="chip ${c.effects?.glow?.on?"on":""}" data-fx-toggle="glow">${l("outerGlow")}</button>
        <button class="chip" id="fx-reset">${l("resetEffects")}</button>
        ${c&&!["raster","video"].includes(c.type)?`<button class="chip" id="layer-rasterize" title="${l("rasterizeHint")}">${l("rasterize")}</button>`:""}
        ${c&&c.type==="raster"?`<button class="chip" id="layer-trim" title="${l("trimHint")}">${l("trimToContent")}</button>`:""}
        ${c?`<button class="chip" id="layer-cover" title="${l("coverHint")}">${l("coverCanvas")}</button>
        <button class="chip" id="layer-contain" title="${l("containHint")}">${l("containCanvas")}</button>`:""}
        <button class="chip" id="style-copy" title="${l("copyStyleHint")}">${l("copyStyle")}</button>
        <button class="chip" id="style-paste" title="${l("pasteStyleHint")}">${l("pasteStyle")}${a.readLayerStyle()?` (${a.readLayerStyle().from||"?"})`:""}</button>
      </div>
      <div class="field"><span class="lbl">${l("dropShadow")}</span>
        <div class="row">
          <input type="color" id="fx-shadow-color" value="${c.effects?.shadow?.color||"#000000"}">
          ${L({id:"fx-shadow-blur",label:l("blurAmount"),value:Math.round(c.effects?.shadow?.blur??18),min:0,max:80,step:1})}
        </div>
        ${L({id:"fx-shadow-dy",label:l("offsetY"),value:Math.round(c.effects?.shadow?.dy??12),min:-80,max:80,step:1})}
        ${L({id:"fx-shadow-opacity",label:l("opacity"),value:Math.round((c.effects?.shadow?.opacity??.55)*100),min:0,max:100,step:1})}
      </div>
      <div class="field"><span class="lbl">${l("outline")}</span>
        <div class="row">
          <input type="color" id="fx-stroke-color" value="${c.effects?.stroke?.color||"#ffffff"}">
          ${L({id:"fx-stroke-width",label:l("width"),value:Math.round(c.effects?.stroke?.width??6),min:1,max:40,step:1})}
        </div>
      </div>
      <div class="field"><span class="lbl">${l("outerGlow")}</span>
        <div class="row">
          <input type="color" id="fx-glow-color" value="${c.effects?.glow?.color||"#e8b464"}">
          ${L({id:"fx-glow-blur",label:l("blurAmount"),value:Math.round(c.effects?.glow?.blur??22),min:0,max:80,step:1})}
        </div>
        ${L({id:"fx-glow-opacity",label:l("opacity"),value:Math.round((c.effects?.glow?.opacity??.8)*100),min:0,max:100,step:1})}
      </div>
      <div class="row wrap" id="fx-presets" style="gap:4px;margin-top:6px">
        ${pe().map(e=>`<span class="row" style="gap:2px;align-items:center">
          <button class="chip" data-fx-preset="${e.id}" title="${e.builtin?"\u0633\u062A\u0627\u064A\u0644 \u062C\u0627\u0647\u0632":"\u0633\u062A\u0627\u064A\u0644 \u0645\u062D\u0641\u0648\u0638"}">${m(e.name)}</button>
          ${e.builtin?"":`<button class="chip" data-fx-preset-del="${e.id}" title="\u0627\u062D\u0630\u0641">\u2715</button>`}
        </span>`).join("")}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <input class="text" id="fx-preset-name" placeholder="\u0627\u0633\u0645 \u0633\u062A\u0627\u064A\u0644 \u0627\u0644\u062A\u0623\u062B\u064A\u0631\u0627\u062A" style="flex:1;min-width:140px" maxlength="40" />
        <button class="btn" id="fx-preset-save">\u0627\u062D\u0641\u0638 \u0627\u0644\u062A\u0623\u062B\u064A\u0631\u0627\u062A \u0643\u0633\u062A\u0627\u064A\u0644</button>
      </div>
      <p class="small-note" id="fx-preset-note">${T}</p>
      <p class="small-note">${l("effectsHint")}</p>
    </div>`:""}`,R=e=>{if(!e||e.dataset.painted)return;let i=g.layers.find(u=>u.id===e.dataset.thumb);if(i){e.dataset.painted="1";try{let u=re(i);if(!u)return;let f=e.getContext("2d"),k=Math.min(34/u.width,34/u.height),M=u.width*k,x=u.height*k;f.clearRect(0,0,34,34),f.drawImage(u,(34-M)/2,(34-x)/2,M,x)}catch{}}};function me(e,i){let u=[...e.querySelectorAll("canvas[data-thumb]")];if(typeof IntersectionObserver=="function"){let t=new IntersectionObserver(s=>{for(let n of s)n.isIntersecting&&(R(n.target),t.unobserve(n.target))},{rootMargin:"140px"});u.forEach(s=>t.observe(s))}else u.forEach(R);let f=(t,s,n)=>{let o=e.querySelector(t);o&&o.addEventListener("click",()=>{let r=a.moveLayersToEdge(null,s);a.bus.emit("toast",r.ok?n:r.reason||"noLayer",r.ok),i()})},k=e.querySelector("#layer-flip-h"),M=e.querySelector("#layer-flip-v");k&&k.addEventListener("click",()=>{let t=a.flipLayer(null,"h");a.bus.emit("toast",t.ok?"layerFlipped":t.reason||"noLayer",t.ok),i()}),M&&M.addEventListener("click",()=>{let t=a.flipLayer(null,"v");a.bus.emit("toast",t.ok?"layerFlipped":t.reason||"noLayer",t.ok),i()}),f("#layers-front","front","movedToFront"),f("#layers-back","back","movedToBack");let x=(t,s,n,o)=>{let r=e.querySelector(t);r&&r.addEventListener("click",()=>{let d=a.setAllLayersFlag(s,n);a.bus.emit("toast",d.ok?d.changed?o:"nothingChanged":d.reason||"noDoc",d.ok),i()})};x("#layers-lock-all","locked",!0,"allLocked"),x("#layers-unlock-all","locked",!1,"allUnlocked"),x("#layers-hide-all","visible",!1,"allHidden"),x("#layers-show-all","visible",!0,"allShown");let z=e.querySelector("#layer-cover"),V=e.querySelector("#layer-contain");z&&z.addEventListener("click",()=>{let t=a.fitLayerToCanvas("cover");a.bus.emit("toast",t.ok?"fittedCover":t.reason||"noLayer",t.ok),i()}),V&&V.addEventListener("click",()=>{let t=a.fitLayerToCanvas("contain");a.bus.emit("toast",t.ok?"fittedContain":t.reason||"noLayer",t.ok),i()});let N=e.querySelector("#layer-trim");N&&N.addEventListener("click",()=>{let t=a.trimLayerToContent();a.bus.emit("toast",t.ok?t.changed?"trimmed":"trimNothing":t.reason||"noLayer",t.ok),i()});let U=e.querySelector("#layer-rasterize");U&&U.addEventListener("click",()=>{let t=a.rasterizeLayer();a.bus.emit("toast",t.ok?"rasterized":t.reason||"noLayer",t.ok),i()});let j=e.querySelector("#style-copy"),K=e.querySelector("#style-paste");j&&j.addEventListener("click",()=>{let t=a.copyLayerStyle();a.bus.emit("toast",t.ok?"styleCopied":t.reason||"noLayer",t.ok),i()}),K&&K.addEventListener("click",()=>{let t=a.pasteLayerStyle();a.bus.emit("toast",t.ok?"stylePasted":t.reason||"emptyClipboard",t.ok),i()});let Y=e.querySelector("#layer-paste"),_=e.querySelector("#layer-paste-page");Y&&Y.addEventListener("click",()=>{let t=_?Number(_.value):null,s=t!=null&&Number.isInteger(t)&&t!==(a.doc.activePage||0),n=s?a.pasteLayersIntoPage(t):a.pasteLayers();a.bus.emit("toast",n.ok?s?"layersPastedOnPage":"layersPasted":n.reason||"emptyClipboard",n.ok),i()}),e.querySelectorAll("[data-add]").forEach(t=>{t.addEventListener("click",()=>{let s=t.dataset.add;if(s==="image"){e.dispatchEvent(new CustomEvent("pick-image",{bubbles:!0}));return}a.addLayer(s),i()})}),e.querySelectorAll(".layer-item").forEach(t=>{let s=0,n=()=>{s=setTimeout(()=>{s=0;let r=t.dataset.id,d=!a.multiSelectMode;d&&a.setMultiSelectMode(!0),a.isLayerSelected(r)&&d||a.toggleLayerSelection(r),a.bus.emit("toast",h()==="ar"?`\u062A\u062D\u062F\u064A\u062F \u0645\u062A\u0639\u062F\u062F: ${a.selectedLayerIds.length} \u0637\u0628\u0642\u0629`:`Multi-selection: ${a.selectedLayerIds.length} layers`,!0),i()},550)},o=()=>{s&&(clearTimeout(s),s=0)};t.addEventListener("pointerdown",r=>{r.target.closest("button, [data-drag]")||n()}),t.addEventListener("pointerup",o),t.addEventListener("pointerleave",o),t.addEventListener("pointercancel",o)});let I=t=>{let s=e.querySelector(`.layer-item[data-id="${t}"]`);s&&s.focus()};e.querySelectorAll(".layer-item").forEach(t=>{t.addEventListener("keydown",s=>{if(s.target.closest("input, textarea, select")||!["ArrowUp","ArrowDown","Delete","Backspace"].includes(s.key))return;s.stopPropagation();let n=[...e.querySelectorAll(".layer-list .layer-item")].map(p=>p.dataset.id),o=n.indexOf(t.dataset.id);if(o<0)return;if(s.key==="ArrowUp"||s.key==="ArrowDown"){s.preventDefault();let p=s.key==="ArrowDown"?1:-1;if(s.altKey||s.metaKey){let y=o+p;if(y<0||y>=n.length)return;let b=n.slice();b[o]=n[y],b[y]=n[o],a.setLayerOrder(b),i(),I(t.dataset.id)}else{let y=Math.min(n.length-1,Math.max(0,o+p));if(y===o)return;a.setActiveLayer(n[y]),i(),I(n[y])}return}s.preventDefault();let r=t.dataset.id,d=n.indexOf(r);a.deleteLayer(r),i();let v=[...e.querySelectorAll(".layer-list .layer-item")].map(p=>p.dataset.id);I(v[Math.min(d,v.length-1)])})}),e.querySelectorAll(".layer-item").forEach(t=>{let s=t.dataset.id;t.addEventListener("click",n=>{n.target.closest("[data-act]")||(a.multiSelectMode?a.toggleLayerSelection(s):a.setActiveLayer(s),i())}),t.querySelectorAll("[data-act]").forEach(n=>{n.addEventListener("click",o=>{o.stopPropagation();let r=a.doc.layers.find(v=>v.id===s);if(!r)return;let d=n.dataset.act;if(d==="visible"&&a.updateLayer(s,{visible:!r.visible},{label:"layer-visible",coalesce:!1}),d==="lock"&&a.updateLayer(s,{locked:!r.locked},{label:"layer-lock",coalesce:!1}),d==="up"&&a.nudgeLayer(s,"up"),d==="down"&&a.nudgeLayer(s,"down"),d==="copy"){let v=a.selectedLayerIds?.includes(s)?a.selectedLayerIds:[s],p=a.copyLayersToClipboard(v);a.bus.emit("toast",p.ok?"layersCopied":p.reason||"noLayer",p.ok),i();return}d==="dup"&&a.duplicateLayerById(s),d==="del"&&a.deleteLayer(s),i()})})});let $=null;e.querySelectorAll(".layer-item").forEach(t=>{t.querySelector("[data-drag]").addEventListener("pointerdown",n=>{n.preventDefault(),$=t,t.classList.add("dragging");let o=v=>{let p=$.closest(".layer-list");if(!p)return;let y=[...p.querySelectorAll(".layer-item")],b=y.find(ne=>{if(ne===$)return!1;let ce=ne.getBoundingClientRect();return v.clientY>=ce.top&&v.clientY<=ce.bottom});if(!b)return;let E=y.indexOf($),ie=y.indexOf(b);E<0||ie<0||(E<ie?b.after($):b.before($))},r=()=>{window.removeEventListener("pointermove",o),window.removeEventListener("pointerup",r),window.removeEventListener("pointercancel",d),t.classList.remove("dragging");let v=t.closest(".layer-list"),p=[];for(let y of[...v.children]){if(y.classList.contains("layer-item")){p.push(y.dataset.id);continue}if(y.classList.contains("layer-group")){let b=A(y.dataset.gid);b&&b.collapsed&&g.layers.filter(E=>E.group===b.id).slice().reverse().forEach(E=>p.push(E.id))}}$=null,a.setLayerOrder(p),i()},d=()=>{window.removeEventListener("pointermove",o),window.removeEventListener("pointerup",r),window.removeEventListener("pointercancel",d),t.classList.remove("dragging"),$=null};window.addEventListener("pointermove",o),window.addEventListener("pointerup",r),window.addEventListener("pointercancel",d)})}),e.querySelectorAll(".layer-group").forEach(t=>{let s=t.dataset.gid,n=A(s);n&&t.querySelectorAll("[data-gact]").forEach(o=>{o.addEventListener("click",r=>{r.stopPropagation();let d=o.dataset.gact;d==="visible"&&a.setGroupVisible(s,!n.visible),d==="collapse"&&a.setGroupCollapsed(s,!n.collapsed),d==="del"&&a.deleteGroup(s),i()})})});let D=e.querySelector("#layer-search");D&&D.addEventListener("input",()=>{a.setLayersFilter({query:D.value}),i();let t=document.querySelector("#layer-search");t&&(t.focus(),t.setSelectionRange(t.value.length,t.value.length))}),e.querySelectorAll("[data-filter]").forEach(t=>{t.addEventListener("click",()=>{a.setLayersFilter({kind:t.dataset.filter}),i()})});let J=e.querySelector("#layer-multi");J&&J.addEventListener("click",()=>{a.setMultiSelectMode(!a.multiSelectMode),i()}),e.querySelectorAll("[data-align]").forEach(t=>{t.addEventListener("click",()=>{let s=a.alignSelected(t.dataset.align);a.bus.emit("toast",s.ok?"layersAligned":s.reason||"noLayer"),i()})}),e.querySelectorAll("[data-clip]").forEach(t=>{t.addEventListener("click",()=>{let s=t.dataset.clip==="clear"?a.setLayerClip(null):a.clipToLayerBelow(),n=s.ok?t.dataset.clip==="clear"?"\u0627\u062A\u0634\u0627\u0644 \u0627\u0644\u0642\u0635":"\u0627\u0644\u0637\u0628\u0642\u0629 \u0628\u0642\u062A \u0645\u0642\u0635\u0648\u0635\u0629 \u0639\u0644\u0649 \u0627\u0644\u0644\u064A \u062A\u062D\u062A\u0647\u0627":s.reason==="noLayerBelow"?"\u0645\u0641\u064A\u0634 \u0637\u0628\u0642\u0629 \u062A\u062D\u062A \u062F\u064A":s.reason==="noLayer"?"\u0627\u062E\u062A\u0627\u0631 \u0637\u0628\u0642\u0629 \u0627\u0644\u0623\u0648\u0644":s.reason||"noLayer";a.bus.emit("toast",n,s.ok),i()})}),e.querySelectorAll("[data-bool]").forEach(t=>{t.addEventListener("click",()=>{let s=a.booleanPaths(t.dataset.bool),n=s.ok?`\u0627\u062A\u062D\u0627\u062F/\u0637\u0631\u062D: ${s.contours} \u0645\u0633\u0627\u0631`:s.reason==="needTwoLayers"?"\u0627\u062E\u062A\u0627\u0631 \u0637\u0628\u0642\u062A\u064A\u0646 \u0623\u0648 \u0623\u0643\u062A\u0631":s.reason==="emptyResult"?"\u0627\u0644\u0646\u062A\u064A\u062C\u0629 \u0641\u0627\u0636\u064A\u0629 \u2014 \u0627\u0644\u0634\u0643\u0644\u064A\u0646 \u0628\u064A\u062A\u0644\u0627\u0645\u0633\u0648\u0627 \u0645\u0646 \u063A\u064A\u0631 \u0645\u0627 \u064A\u062A\u0642\u0627\u0637\u0639\u0648\u0627\u060C \u062D\u0631\u0651\u0643 \u0648\u0627\u062D\u062F \u0634\u0648\u064A\u0629":s.reason||"noLayer";a.bus.emit("toast",n,s.ok),i()})}),e.querySelectorAll("[data-space]").forEach(t=>{t.addEventListener("click",()=>{let s=a.spaceEvenlySelected(t.dataset.space);a.bus.emit("toast",s.ok?h()==="ar"?`\u0645\u0633\u0627\u0641\u0627\u062A \u0645\u062A\u0633\u0627\u0648\u064A\u0629: ${s.gap}px \u0628\u064A\u0646 ${s.count} \u0637\u0628\u0642\u0627\u062A`:`Equal gaps: ${s.gap}px between ${s.count} layers`:s.reason==="needThreeLayers"?h()==="ar"?"\u0645\u062D\u062A\u0627\u062C \u0663 \u0637\u0628\u0642\u0627\u062A \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644":"Needs at least 3 layers":s.reason||"noLayer",s.ok),i()})}),e.querySelectorAll("[data-dist]").forEach(t=>{t.addEventListener("click",()=>{let s=a.distributeSelected(t.dataset.dist);a.bus.emit("toast",s.ok?"layersDistributed":s.reason||"needThreeLayers"),i()})});let Q=e.querySelector("#sel-all-layers");Q&&Q.addEventListener("click",()=>{a.selectAllLayers(),i()});let W=e.querySelector("#sel-clear-layers");W&&W.addEventListener("click",()=>{a.clearLayerSelection(),i()});let X=e.querySelector("#layer-group-new");X&&X.addEventListener("click",()=>{let t=a.addGroup();a.bus.emit("toast",t?"groupCreated":"noLayer"),i()});let H=e.querySelector("#layer-group");H&&c&&H.addEventListener("change",()=>{a.moveLayerToGroup(c.id,H.value||null),i()});let C=e.querySelector("#group-rename");if(C&&c&&c.group&&C.addEventListener("input",()=>{a.renameGroup(c.group,C.value);let t=e.querySelector(`.layer-group[data-gid="${c.group}"] .layer-name`);t&&(t.textContent=C.value)}),c){e.querySelectorAll("[data-fx-toggle]").forEach(n=>{n.addEventListener("click",()=>{let o=n.dataset.fxToggle,r=c.effects?.[o]?.on===!0;a.setLayerEffect(c.id,o,{on:!r}),i()})});let t=(n,o)=>{let r=e.querySelector(n);r&&r.addEventListener("input",()=>a.setLayerEffect(c.id,o,{color:r.value}))};t("#fx-shadow-color","shadow"),t("#fx-stroke-color","stroke"),t("#fx-glow-color","glow"),w(e,"fx-shadow-blur",n=>a.setLayerEffect(c.id,"shadow",{blur:n})),w(e,"fx-shadow-dy",n=>a.setLayerEffect(c.id,"shadow",{dy:n})),w(e,"fx-shadow-opacity",n=>a.setLayerEffect(c.id,"shadow",{opacity:n/100})),w(e,"fx-stroke-width",n=>a.setLayerEffect(c.id,"stroke",{width:n})),w(e,"fx-glow-blur",n=>a.setLayerEffect(c.id,"glow",{blur:n})),w(e,"fx-glow-opacity",n=>a.setLayerEffect(c.id,"glow",{opacity:n/100})),e.querySelectorAll("[data-fx-preset]").forEach(n=>{n.addEventListener("click",()=>{let o=ye(n.dataset.fxPreset),r=fe(o);if(!r)return;let d=a.selectionIds(),v=a.applyEffectsTo(d,r.effects);T=v.ok?`\u0627\u062A\u0637\u0628\u0651\u0642 \xAB${o.name}\xBB \u0639\u0644\u0649 ${v.count} ${v.count===1?"\u0637\u0628\u0642\u0629":"\u0637\u0628\u0642\u0627\u062A"}`:"\u0645\u0641\u064A\u0634 \u0637\u0628\u0642\u0629 \u0645\u062D\u062F\u062F\u0629",i()})}),e.querySelectorAll("[data-fx-preset-del]").forEach(n=>{n.addEventListener("click",()=>{ue(n.dataset.fxPresetDel),i()})}),e.querySelector("#fx-preset-save")?.addEventListener("click",()=>{let n=de(e.querySelector("#fx-preset-name")?.value,c);if(T=n.ok?`\u0627\u062A\u062D\u0641\u0638 \xAB${n.name}\xBB`:n.reason==="noName"?"\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0644\u0644\u0633\u062A\u0627\u064A\u0644":"\u0627\u0644\u0637\u0628\u0642\u0629 \u0645\u0641\u064A\u0647\u0627\u0634 \u062A\u0623\u062B\u064A\u0631\u0627\u062A",n.ok)i();else{let o=e.querySelector("#fx-preset-note");o&&(o.textContent=T)}});let s=e.querySelector("#fx-reset");s&&s.addEventListener("click",()=>{a.resetLayerEffects(c.id),i()})}let Z=e.querySelector("#layer-merge");Z&&Z.addEventListener("click",()=>{let t=a.mergeDown();a.bus.emit("toast",t.ok?"merged":t.reason||"noLayerBelow"),i()});let ee=e.querySelector("#layer-flatten");ee&&ee.addEventListener("click",()=>{let t=a.flattenLayers();a.bus.emit("toast",t.ok?"flattened":t.reason||"nothingToFlatten"),i()});let te=e.querySelector("#smart-make");te&&te.addEventListener("click",()=>{let t=a.makeSmart(c.id);a.bus.emit("toast",t.ok?"smartDone":t.reason||"noLayer"),i()});let ae=e.querySelector("#smart-replace");ae&&ae.addEventListener("click",()=>{e.dispatchEvent(new CustomEvent("pick-image",{bubbles:!0,detail:{mode:"replace"}}))});let le=e.querySelector("#smart-reset");le&&le.addEventListener("click",()=>{a.resetSmart(c.id),i()});let se=e.querySelector("#smart-detach");se&&se.addEventListener("click",()=>{a.detachSmart(c.id),i()});let B=e.querySelector("#layer-rename");if(B&&c&&B.addEventListener("input",()=>{a.updateLayer(c.id,{name:B.value.slice(0,60)},{label:"rename"});let t=e.querySelector(`.layer-item[data-id="${c.id}"] .layer-name`);t&&(t.textContent=B.value)}),c){w(e,"layer-opacity",s=>a.updateLayer(c.id,{opacity:s/100},{label:"layer-opacity"}));let t=e.querySelector("#layer-blend");t&&t.addEventListener("change",()=>a.updateLayer(c.id,{blend:t.value},{label:"layer-blend",coalesce:!1}))}}return{title:l("layers"),html:ge,bind:me}}export{Ee as a};
