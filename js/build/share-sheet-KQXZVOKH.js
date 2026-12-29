import{a as o,e as d}from"./chunk-I3VTUWE3.js";import{c as e}from"./chunk-J3TSBIVK.js";import"./chunk-JFG3EUYQ.js";import"./chunk-IE7F2M7M.js";import"./chunk-JTL2RAAV.js";import"./chunk-M7AD2PUT.js";function v(r,h={}){let y=(r.doc?.name||"pixexls").slice(0,40),p=`
    <div class="group">
      <h3>${e("shareLink")}</h3>
      <p class="small-note">${e("shareLinkHint")}</p>
      <div class="row wrap">
        <button class="btn primary" id="sh-make">${e("shareMakeLink")}</button>
        <button class="btn" id="sh-copy" hidden>${e("shareCopyLink")}</button>
      </div>
      <div class="row" id="sh-link-row" hidden>
        <input class="text" id="sh-link" readonly style="flex:1;direction:ltr;font-size:11px">
      </div>
      <p class="small-note" id="sh-size" hidden></p>
      <p class="small-note">${e("shareLinkLimit")}</p>
    </div>
    <div class="group">
      <h3>${e("shareImage")}</h3>
      <p class="small-note">${e("shareImageHint")}</p>
      <div class="row wrap">
        <button class="btn" id="sh-png">${e("shareSendPng")}</button>
      </div>
    </div>
  `;return{title:e("share"),html:p,bind:s=>{let u=s.querySelector("#sh-link-row"),n=s.querySelector("#sh-link"),l=s.querySelector("#sh-copy"),i=s.querySelector("#sh-size"),a=s.querySelector("#sh-make");a?.addEventListener("click",async()=>{a.disabled=!0,a.textContent=e("shareWorking");try{let{url:t,length:c,tooLong:k}=await d(r.doc);n.value=t,u.hidden=!1,l.hidden=!1,i.hidden=!1,i.textContent=k?e("shareLinkTooLong").replace("{n}",String(c)).replace("{max}",String(o)):e("shareLinkSize").replace("{n}",String(c)),n.focus(),n.select()}catch(t){console.warn("[share] link failed",t),i.hidden=!1,i.textContent=e("shareLinkFailed")}finally{a.disabled=!1,a.textContent=e("shareMakeLink")}}),l?.addEventListener("click",async()=>{if(!n.value)return;let t=!1;try{await navigator.clipboard.writeText(n.value),t=!0}catch{t=!1}if(!t){n.focus(),n.select();try{t=document.execCommand("copy")}catch{t=!1}}l.textContent=t?e("shareCopied"):e("shareCopyManual")}),s.querySelector("#sh-png")?.addEventListener("click",()=>h.sharePng?.())}}}export{v as shareSheet};
