import{b as D,f as E,g as B}from"./chunk-LJ52P3FH.js";import{c as e}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";var k={primary:{quality:95e3,fast:32e3},backup:{quality:9e3,fast:9e3}};function O(t){return t instanceof Blob?t:null}function V(t){return new Promise((o,l)=>{let r=new FileReader;r.onload=()=>o(r.result),r.onerror=()=>l(r.error||new Error("read")),r.readAsDataURL(t)})}function X(t,o={}){let l=t.faceSwapTarget?t.faceSwapTarget():{ok:!1,reason:"noLayer"},r=!!l.ok,T=`
    <div class="group">
      <h3>${e("faceSwap")}</h3>
      <p class="small-note">${e("faceSwapHint")}</p>
      <p class="small-note" style="color:#d9b48a">${e("faceSwapQualityDown")}</p>
      <label class="small-note">${e("faceSwapFace")}</label>
      <input type="file" id="fs-face" class="input" accept="image/*">
      <label class="small-note">${e("faceSwapTarget")}</label>
      <input type="file" id="fs-target" class="input" accept="image/*">
      <label class="row" style="gap:6px;align-items:center">
        <input type="checkbox" id="fs-use-layer" ${r?"checked":"disabled"}>
        <span class="small-note">${r?e("faceSwapUseLayer"):e("faceSwapNoLayer")}</span>
      </label>
      <label class="small-note">${e("faceSwapQuality")}</label>
      <select id="fs-model" class="input">
        ${D.map(a=>`<option value="${a.id}">${a.id==="quality"?e("faceSwapQualityOptionDown"):a.ar}</option>`).join("")}
      </select>
      <label class="small-note">${e("faceSwapWhichFace")}</label>
      <select id="fs-index" class="input">
        ${[0,1,2,3,4].map(a=>`<option value="${a}">${a+1}</option>`).join("")}
      </select>
      <label class="small-note">${e("faceSwapRestore")}</label>
      <select id="fs-restore" class="input">
        <option value="0.7">0.7</option>
        <option value="0.85">0.85</option>
        <option value="1">1.0</option>
      </select>
      <button class="chip" id="fs-go">${e("faceSwapStart")}</button>
      <div id="fs-progress-wrap" hidden>
        <div style="height:8px;border-radius:6px;background:#2a2521;overflow:hidden">
          <div id="fs-progress" style="height:100%;width:0%;background:var(--accent);transition:width .3s linear"></div>
        </div>
        <p class="small-note" id="fs-status"></p>
      </div>
      <p class="small-note" id="fs-error" style="color:#e08a7a"></p>
    </div>
    <div class="group" id="fs-result" hidden>
      <h3>${e("faceSwapResult")}</h3>
      <img id="fs-preview" alt="" style="max-width:320px;max-height:320px;border-radius:8px;display:block;object-fit:contain">
      <div class="row wrap">
        <button class="chip" id="fs-apply">${e("faceSwapApply")}</button>
        <button class="chip" id="fs-discard">${e("faceSwapDiscard")}</button>
      </div>
    </div>`;function F(a){let x=a.querySelector("#fs-face"),q=a.querySelector("#fs-target"),M=a.querySelector("#fs-use-layer"),N=a.querySelector("#fs-model"),U=a.querySelector("#fs-index"),C=a.querySelector("#fs-restore"),g=a.querySelector("#fs-go"),h=a.querySelector("#fs-progress-wrap"),A=a.querySelector("#fs-progress"),P=a.querySelector("#fs-status"),u=a.querySelector("#fs-error"),p=a.querySelector("#fs-result"),R=a.querySelector("#fs-preview"),c=null,S=null;function W(){S&&(clearInterval(S),S=null)}function i(n,d){A.style.width=`${Math.max(0,Math.min(100,n))}%`,d!=null&&(P.textContent=d)}g.addEventListener("click",async()=>{u.textContent="",p.hidden=!0,c=null;let n=x.files&&x.files[0];if(!n){u.textContent=e("faceSwapNeedFace");return}let d=q.files&&q.files[0];if(M.checked&&l.ok){let s=await new Promise(m=>{let w=l.bitmap;w&&w.toBlob?w.toBlob(v=>m(v),"image/png"):m(null)});s&&(d=s)}if(!d){u.textContent=e("faceSwapNeedTarget");return}let y=N.value,L=k.primary[y]||95e3,I=Date.now(),b="primary";g.disabled=!0,h.hidden=!1,i(3,e("faceSwapUploading")),S=setInterval(()=>{let s=Date.now()-I,m=Math.min(95,5+s/L*90),w=Math.round(s/1e3),v=b==="backup"?` \xB7 ${e("faceSwapTryingBackup")}`:"";i(m,`${e("faceSwapWorking")} ${w} ${e("faceSwapSeconds")}${v} \xB7 ${e("faceSwapEstimate")}`)},500);let f=await E({sourceBlob:O(n),targetBlob:d,model:y,targetIndex:Number(U.value)||0,restore:Number(C.value)||.7,onStage:s=>{s.space&&s.space!==b&&(b=s.space,I=Date.now(),L=k[b]?.[y]||k.primary[y]||95e3),s.stage==="upload"?i(4,e("faceSwapUploading")):i(6,e("faceSwapWorking"))}});if(W(),g.disabled=!1,!f.ok){i(0,""),h.hidden=!0,u.textContent=B(f.reason,!0);return}let $=await V(f.blob);c={dataUrl:$,layerId:l.ok?l.layerId:null,ms:f.ms},R.src=$,p.hidden=!1,p.scrollIntoView&&p.scrollIntoView({block:"center"});let j=Math.round(f.ms/1e3),Q=f.space==="backup"?` \xB7 ${e("faceSwapBackupNote")}`:"";i(100,`${e("faceSwapDone")} \xB7 ${j} ${e("faceSwapSeconds")}${Q}`),l.ok||(o.addImageLayer&&o.addImageLayer($),u.textContent=e("faceSwapAsNewLayer"))}),a.querySelector("#fs-apply").addEventListener("click",()=>{if(!c)return;if(!c.layerId){t.bus.emit("toast","faceSwapAsNewLayer");return}let n=t.applyFaceSwap(c.layerId,c.dataUrl);t.bus.emit("toast",n.ok?"faceSwapApplied":n.reason||"faceSwapFailed"),n.ok&&(p.hidden=!0,c=null,o.refresh&&o.refresh())}),a.querySelector("#fs-discard").addEventListener("click",()=>{t.clearStagedEdits&&t.clearStagedEdits(),p.hidden=!0,c=null,h.hidden=!0,i(0,""),t.bus.emit("toast","faceSwapDiscarded")})}return{title:e("faceSwap"),html:T,bind:F}}export{X as faceSwapSheet};
