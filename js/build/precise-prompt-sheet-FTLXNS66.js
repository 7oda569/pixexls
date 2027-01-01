import{a as L}from"./chunk-2S5IGUTE.js";import"./chunk-6RP5CQPK.js";import{c as g}from"./chunk-UDVX73OF.js";import{a as u}from"./chunk-YWO5B5ES.js";import{d as S,e as q}from"./chunk-QNFJK3Q5.js";import"./chunk-W3GP3PGJ.js";import"./chunk-U4EJGNHN.js";import{a as x}from"./chunk-FMVXA5NB.js";import"./chunk-FLYNQ2TN.js";import{c as $}from"./chunk-OKHGHCTQ.js";import"./chunk-M7AD2PUT.js";var t={idea:"",design:"post",realism:!1,built:null,reading:null,picture:null};function N(P,m={}){let d=$()==="ar",e=(i,p)=>d?i:p,k=x(),E=`
    <div class="group">
      <h3>${e("\u0661 \xB7 \u0627\u0628\u0646\u0650","1 \xB7 Build")}</h3>
      <textarea id="pp2-idea" class="text" rows="2" style="width:100%" placeholder="${e("\u0641\u0643\u0631\u062A\u0643 \u0628\u0627\u0644\u0639\u0631\u0628\u064A","Your idea")}">${t.idea}</textarea>
      <div class="row wrap" style="gap:4px;margin-top:6px">
        ${S.map(i=>`<button class="chip ${t.design===i.id?"on":""}" data-pp2-design="${i.id}">${d?i.ar:i.en}</button>`).join("")}
      </div>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <button class="btn" id="pp2-realism">${e("\u0637\u0628\u0642\u0629 \u0627\u0644\u0648\u0627\u0642\u0639\u064A\u0629 (\u0632\u064A\u0627\u062F\u0629)","Realism layer (extra)")} \xB7 ${t.realism?e("\u0645\u0641\u062A\u0648\u062D\u0629","on"):e("\u0645\u0642\u0641\u0648\u0644\u0629","off")}</button>
        <button class="btn primary" id="pp2-build">${e("\u0627\u0628\u0646\u0650 \u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062A","Build the prompt")}</button>
      </div>
      <div class="small-note" id="pp2-built" style="margin-top:8px;white-space:pre-wrap">${t.built?t.built.notes.join(`
`):e("\u0644\u0633\u0647 \u0645\u0641\u064A\u0634 \u0628\u0631\u0648\u0645\u0628\u062A.","No prompt yet.")}</div>
    </div>

    <div class="group">
      <h3>${e("\u0662 \xB7 \u0648\u0644\u0651\u062F","2 \xB7 Generate")}</h3>
      <div class="row wrap" style="gap:6px">
        <button class="btn" id="pp2-gen">${e("\u0648\u0644\u0651\u062F \u0645\u0646 \u0646\u0641\u0633 \u0627\u0644\u0634\u0627\u0634\u0629","Generate from this screen")}</button>
      </div>
      <div class="small-note" id="pp2-genstate" style="margin-top:6px">${k.note||""}</div>
    </div>

    <div class="group">
      <h3>${e("\u0663 \xB7 \u0642\u0650\u0633","3 \xB7 Measure")}</h3>
      <div class="row wrap" style="gap:6px">
        <input type="file" id="pp2-file" accept="image/*" style="max-width:100%">
      </div>
      <div id="pp2-rows" style="margin-top:8px"></div>
      <div class="small-note" id="pp2-verdict" style="margin-top:6px;font-weight:600"></div>
    </div>

    <div class="group">
      <h3>${e("\u0664 \xB7 \u0635\u062D\u0651\u062D","4 \xB7 Correct")}</h3>
      <div class="small-note" id="pp2-fix" style="white-space:pre-wrap">${e("\u0627\u0644\u0627\u0642\u062A\u0631\u0627\u062D \u0628\u064A\u0638\u0647\u0631 \u0628\u0639\u062F \u0627\u0644\u0642\u064A\u0627\u0633. \u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062A \u0645\u0634 \u0628\u064A\u062A\u0639\u062F\u0651\u0644 \u0644\u0648\u062D\u062F\u0647.","The suggestion appears after a measurement. The prompt is never edited by itself.")}</div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="pp2-regen" hidden>${e("\u0639\u064A\u062F \u0627\u0644\u062A\u0648\u0644\u064A\u062F","Generate again")}</button>
      </div>
      <p class="small-note" style="margin-top:8px">${e("\u0627\u0644\u0645\u0632\u0648\u0651\u062F \u0645\u0634 \u062B\u0627\u0628\u062A: \u0646\u0641\u0633 \u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062A \u0645\u0631\u062A\u064A\u0646 \u0628\u064A\u0637\u0644\u0639 \u0635\u0648\u0631\u062A\u064A\u0646 \u0645\u062E\u062A\u0644\u0641\u062A\u064A\u0646 (\u0667\u0669\u066A \u0645\u0646 \u0627\u0644\u0628\u0643\u0633\u0644\u0627\u062A). \u0627\u0644\u0631\u0642\u0645 \u0647\u0646\u0627 \u0628\u064A\u0642\u064A\u0633 \u0642\u0631\u0628 \u0645\u0646 \u0627\u0644\u0644\u064A \u0637\u0644\u0628\u062A\u0647\u060C \u0645\u0634 \u062A\u0637\u0627\u0628\u0642.","The provider has no seed: the same prompt twice gives two different pictures (79% of pixels). This measures closeness, not a match.")}</p>
    </div>`;function C(i){let p=i.querySelector("#pp2-idea"),h=i.querySelector("#pp2-built"),T=i.querySelector("#pp2-rows"),v=i.querySelector("#pp2-verdict"),j=i.querySelector("#pp2-fix"),f=i.querySelector("#pp2-regen"),b=i.querySelector("#pp2-genstate"),c=()=>{let s=g({idea:p.value,presetId:null,emptySpace:"none",aspect:"1:1"}),n=q(p.value,{design:t.design,style:"photo",realism:t.realism});if(!n.ok){h.textContent=e("\u0627\u0643\u062A\u0628 \u0641\u0643\u0631\u0629 \u0627\u0644\u0623\u0648\u0644.","Write an idea first."),t.built=null;return}t.built=n,t.asked=s,h.textContent=`${n.notes.join(`
`)}

${n.prompt}`};i.querySelectorAll("[data-pp2-design]").forEach(s=>s.addEventListener("click",()=>{t.design=s.dataset.pp2Design,i.querySelectorAll("[data-pp2-design]").forEach(n=>n.classList.toggle("on",n.dataset.pp2Design===t.design)),p.value.trim()&&c()})),i.querySelector("#pp2-realism")?.addEventListener("click",s=>{t.realism=!t.realism,s.currentTarget.textContent=`${e("\u0637\u0628\u0642\u0629 \u0627\u0644\u0648\u0627\u0642\u0639\u064A\u0629 (\u0632\u064A\u0627\u062F\u0629)","Realism layer (extra)")} \xB7 ${t.realism?e("\u0645\u0641\u062A\u0648\u062D\u0629","on"):e("\u0645\u0642\u0641\u0648\u0644\u0629","off")}`,p.value.trim()&&c()}),i.querySelector("#pp2-build")?.addEventListener("click",c),i.querySelector("#pp2-gen")?.addEventListener("click",()=>{if(!t.built){b.textContent=e("\u0627\u0628\u0646\u0650 \u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062A \u0627\u0644\u0623\u0648\u0644.","Build the prompt first.");return}let s=t.built;u({prompt:s.prompt,width:1024,height:1024,seed:s.seed,negative:s.negative,design:s.design}),b.textContent=e("\u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062A \u0627\u062A\u062D\u0637 \u0641\u064A \u0627\u0644\u0645\u0648\u0644\u0651\u062F \u2014 \u0643\u0645\u0651\u0644 \u0627\u0644\u062A\u0648\u0644\u064A\u062F \u0647\u0646\u0627\u0643.","The prompt is loaded in the generator \u2014 finish there."),m.openSheet?.("ai")}),i.querySelector("#pp2-file")?.addEventListener("change",async s=>{let n=s.target.files&&s.target.files[0];if(!n)return;let y=URL.createObjectURL(n),r=new Image;if(await new Promise(a=>{r.onload=a,r.onerror=a,r.src=y}),!r.naturalWidth)return;let o=document.createElement("canvas");o.width=r.naturalWidth,o.height=r.naturalHeight;let w=o.getContext("2d",{willReadFrequently:!0});w.drawImage(r,0,0);let l=L(w.getImageData(0,0,o.width,o.height),t.asked||g({}),d?"ar":"en");URL.revokeObjectURL(y),t.reading=l,T.innerHTML=l.rows.map(a=>`<div class="row" style="justify-content:space-between;gap:8px;margin:2px 0">
        <span class="small-note">${a.label}</span>
        <span class="small-note">${e("\u0627\u0644\u0645\u0637\u0644\u0648\u0628","asked")}: <b>${a.required}</b></span>
        <span class="small-note">${e("\u0627\u0644\u0644\u064A \u0637\u0644\u0639","got")}: <b>${a.actual}</b></span>
        <span class="small-note" style="color:${a.close?"#63c47a":"#e06c5a"}">${a.delta===null?"\u2014":`${a.delta>0?"+":""}${a.delta}${a.unit}`}</span>
      </div>`).join(""),v.textContent=l.sentence,v.style.color=l.verdict==="close"?"#63c47a":"#e06a58",j.textContent=l.suggestion?`${e("\u0627\u0642\u062A\u0631\u0627\u062D","Suggestion")}: ${l.suggestion}`:e("\u0645\u0641\u064A\u0634 \u0627\u0642\u062A\u0631\u0627\u062D \u2014 \u0627\u0644\u0642\u064A\u0627\u0633 \u062C\u0648\u0651\u0647 \u0627\u0644\u0633\u0645\u0627\u062D\u064A\u0629.","No suggestion \u2014 the reading is within tolerance."),f.hidden=l.verdict!=="far"}),f?.addEventListener("click",()=>{t.built&&(u({prompt:t.built.prompt,width:1024,height:1024,seed:t.built.seed+1,negative:t.built.negative,design:t.built.design}),m.openSheet?.("ai"))})}return{title:e("\u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062A \u0627\u0644\u062F\u0642\u064A\u0642","Precise prompt"),html:E,bind:C}}export{N as precisePromptSheet};
