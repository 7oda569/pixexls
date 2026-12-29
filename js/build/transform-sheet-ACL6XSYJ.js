import{b as n,c as i}from"./chunk-MMQXM2HW.js";import{c as e}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";function p(r){let t=r.active;if(!t)return{title:e("transform"),html:`<p class="small-note">${e("noLayer")}</p>`,bind:()=>{}};let c=`
    ${n({id:"tr-x",label:e("posX"),value:Math.round(t.x),min:-2e3,max:6e3,step:1})}
    ${n({id:"tr-y",label:e("posY"),value:Math.round(t.y),min:-2e3,max:6e3,step:1})}
    ${n({id:"tr-scale",label:e("scale"),value:Math.round((t.scaleX||1)*100),min:5,max:400,step:1})}
    ${n({id:"tr-rot",label:e("rotation"),value:Math.round(t.rotation||0),min:-180,max:180,step:1})}
    <div class="row wrap">
      <button class="btn" id="tr-reset">${e("resetTransform")}</button>
      <button class="btn" id="tr-center">${e("center")}</button>
    </div>
    <p class="small-note">${e("tipPinch")} \xB7 ${e("tipPan")}</p>`;function s(l){i(l,"tr-x",a=>r.updateLayer(t.id,{x:a},{label:"tr-x"})),i(l,"tr-y",a=>r.updateLayer(t.id,{y:a},{label:"tr-y"})),i(l,"tr-scale",a=>r.updateLayer(t.id,{scaleX:a/100,scaleY:a/100},{label:"tr-scale"})),i(l,"tr-rot",a=>r.updateLayer(t.id,{rotation:a},{label:"tr-rot"})),l.querySelector("#tr-reset").addEventListener("click",()=>{r.updateLayer(t.id,{x:0,y:0,scaleX:1,scaleY:1,rotation:0},{label:"tr-reset",coalesce:!1})}),l.querySelector("#tr-center").addEventListener("click",()=>{let a=Math.round((r.doc.width-t.w*(t.scaleX||1))/2),d=Math.round((r.doc.height-t.h*(t.scaleY||1))/2);r.updateLayer(t.id,{x:a,y:d},{label:"tr-center",coalesce:!1})})}return{title:e("transform"),html:c,bind:s}}export{p as transformSheet};
