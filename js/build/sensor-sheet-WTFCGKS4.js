import{a as y}from"./chunk-PTCHW4RM.js";import"./chunk-6RP5CQPK.js";import{d as h}from"./chunk-Y2B7WRZ3.js";import{c as f}from"./chunk-OKHGHCTQ.js";import"./chunk-M7AD2PUT.js";function I(l,d={}){let p=f()==="ar",t=(n,o)=>p?n:o,x=h({idea:l.promptIdea||"",presetId:l.promptPreset||null,emptySpace:"none",aspect:"1:1"}),w=`
    <div class="group">
      <h3>${t("\u062D\u0627\u0633\u0651\u0633 \u0627\u0644\u0635\u0648\u0631\u0629","Picture sensor")}</h3>
      <p class="small-note">${t("\u0628\u064A\u0642\u064A\u0633 \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0644\u064A \u0627\u062A\u0648\u0644\u062F\u062A \u0628\u0646\u0641\u0633 \u0623\u062F\u0648\u0627\u062A \u0642\u064A\u0627\u0633 \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0645\u0631\u062C\u0639\u064A\u0629\u060C \u0648\u064A\u0642\u0627\u0631\u0646\u0647\u0627 \u0628\u0627\u0644\u0644\u064A \u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062A \u0637\u0644\u0628\u0647 \u2014 \u0639\u0644\u0649 \u062C\u0647\u0627\u0632\u0643\u060C \u0645\u0641\u064A\u0634 \u0631\u0641\u0639\u060C \u0648\u0645\u0641\u064A\u0634 \u062A\u0648\u0644\u064A\u062F \u0647\u0646\u0627.","Measures the generated picture with the same instruments as a reference picture and compares it to what the prompt asked \u2014 on your device, no upload, no generation here.")}</p>
      <div class="row wrap" style="gap:8px;margin-top:8px">
        <input type="file" id="sn-file" accept="image/*" style="max-width:100%">
      </div>
      <div class="small-note" id="sn-state" role="status" aria-live="polite" style="margin-top:8px">${t("\u0627\u062E\u062A\u0627\u0631 \u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0644\u064A \u0627\u062A\u0648\u0644\u062F\u062A.","Pick the generated picture.")}</div>
    </div>
    <div class="group" id="sn-out" hidden>
      <div id="sn-rows"></div>
      <div class="small-note" id="sn-verdict" style="margin-top:8px;font-weight:600"></div>
      <div class="small-note" id="sn-caveat" style="margin-top:6px;opacity:.8"></div>
      <div class="small-note" id="sn-fix" style="margin-top:8px"></div>
      <div class="row wrap" style="gap:8px;margin-top:10px">
        <button class="btn" id="sn-regen" type="button" hidden>${t("\u0639\u064A\u062F \u0627\u0644\u062A\u0648\u0644\u064A\u062F","Generate again")}</button>
      </div>
    </div>`;function $(n){let o=n.querySelector("#sn-file"),b=n.querySelector("#sn-out"),S=n.querySelector("#sn-rows"),u=n.querySelector("#sn-verdict"),q=n.querySelector("#sn-caveat"),L=n.querySelector("#sn-fix"),c=n.querySelector("#sn-regen"),i=n.querySelector("#sn-state");o?.addEventListener("change",async()=>{let g=o.files&&o.files[0];if(!g)return;i&&(i.textContent=t("\u0628\u064A\u062A\u0642\u0627\u0633\u2026","Measuring\u2026"));let m=URL.createObjectURL(g),a=new Image;if(await new Promise(e=>{a.onload=e,a.onerror=e,a.src=m}),!a.naturalWidth){i&&(i.textContent=t("\u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0634 \u0645\u0642\u0631\u0648\u0621\u0629.","The picture could not be read."));return}let r=document.createElement("canvas");r.width=a.naturalWidth,r.height=a.naturalHeight;let v=r.getContext("2d",{willReadFrequently:!0});v.drawImage(a,0,0);let s=y(v.getImageData(0,0,r.width,r.height),x,p?"ar":"en");if(URL.revokeObjectURL(m),b.hidden=!1,S.innerHTML=s.rows.map(e=>`<div class="row" style="justify-content:space-between;gap:8px;margin:2px 0">
        <span class="small-note">${e.label}</span>
        <span class="small-note">${t("\u0627\u0644\u0645\u0637\u0644\u0648\u0628","asked")}: <b>${e.required}</b></span>
        <span class="small-note">${t("\u0627\u0644\u0644\u064A \u0637\u0644\u0639","got")}: <b>${e.actual}</b></span>
        <span class="small-note" style="color:${e.close?"#63c47a":"#e06c5a"}">${e.delta===null?"\u2014":`${e.delta>0?"+":""}${e.delta}${e.unit}`}</span>
      </div>`).join(""),u.textContent=s.sentence,u.style.color=s.verdict==="close"?"#63c47a":"#e06a58",q.textContent=s.caveat,L.textContent=s.suggestion?t(`\u0627\u0642\u062A\u0631\u0627\u062D \u0644\u0644\u0628\u0631\u0648\u0645\u0628\u062A: ${s.suggestion}`,`Prompt suggestion: ${s.suggestion}`):"",i&&(i.textContent=t("\u0627\u0644\u0642\u064A\u0627\u0633 \u062E\u0644\u0635.","Measured.")),c){let e=typeof d.regenerate=="function";c.hidden=!(s.verdict==="far"&&e),c.hidden||(c.onclick=()=>d.regenerate())}})}return{title:t("\u062D\u0627\u0633\u0651\u0633 \u0627\u0644\u0635\u0648\u0631\u0629","Picture sensor"),html:w,bind:$}}export{I as sensorSheet};
