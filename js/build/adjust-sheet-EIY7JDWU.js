import{b as r,c as g}from"./chunk-MMQXM2HW.js";import{c as n}from"./chunk-J3TSBIVK.js";import{a as S}from"./chunk-TGTR45DB.js";import"./chunk-JTL2RAAV.js";import"./chunk-M7AD2PUT.js";function L(c){let j=c.active;if(!j)return{title:n("adjustments"),html:`<p class="small-note">${n("noLayer")}</p>`,bind:()=>{}};let b=j.adjust||{},x=b.levels||{inBlack:0,inWhite:255,gamma:1,outBlack:0,outWhite:255},P=`
    <div class="group">
      <h3>${n("adjustments")}</h3>
      ${r({id:"adj-brightness",label:n("brightness"),value:b.brightness||0,min:-100,max:100})}
      ${r({id:"adj-contrast",label:n("contrast"),value:b.contrast||0,min:-100,max:100})}
      ${r({id:"adj-saturation",label:n("saturation"),value:b.saturation||0,min:-100,max:100})}
      ${r({id:"adj-hue",label:n("hue"),value:b.hue||0,min:-180,max:180})}
    </div>
    <div class="group">
      <h3>${n("levels")}</h3>
      ${r({id:"lv-inBlack",label:n("blackPoint"),value:x.inBlack,min:0,max:254})}
      ${r({id:"lv-inWhite",label:n("whitePoint"),value:x.inWhite,min:1,max:255})}
      ${r({id:"lv-gamma",label:n("gamma"),value:x.gamma,min:.1,max:4,step:.05})}
      ${r({id:"lv-outBlack",label:n("outputBlack"),value:x.outBlack,min:0,max:255})}
      ${r({id:"lv-outWhite",label:n("outputWhite"),value:x.outWhite,min:1,max:255})}
    </div>
    <div class="group">
      <h3>${n("curves")}</h3>
      <div class="curves-wrap"><canvas id="curves-canvas" width="512" height="320"></canvas></div>
      <p class="small-note">${n("curveHint")} \xB7 ${n("addPoint")} \xB7 ${n("removePoint")}</p>
    </div>
    <div class="row">
      <button class="btn block" id="adj-reset">${n("resetAdjust")}</button>
    </div>`;function T(s){g(s,"adj-brightness",t=>c.setAdjust({brightness:t})),g(s,"adj-contrast",t=>c.setAdjust({contrast:t})),g(s,"adj-saturation",t=>c.setAdjust({saturation:t})),g(s,"adj-hue",t=>c.setAdjust({hue:t}));let E=()=>({inBlack:Number(s.querySelector("#lv-inBlack").value),inWhite:Number(s.querySelector("#lv-inWhite").value),gamma:Number(s.querySelector("#lv-gamma").value),outBlack:Number(s.querySelector("#lv-outBlack").value),outWhite:Number(s.querySelector("#lv-outWhite").value)});for(let t of["lv-inBlack","lv-inWhite","lv-gamma","lv-outBlack","lv-outWhite"])g(s,t,()=>c.setAdjust({levels:E()}));s.querySelector("#adj-reset").addEventListener("click",()=>{c.resetAdjust(),s.dispatchEvent(new CustomEvent("sheet:refresh",{bubbles:!0}))});let a=s.querySelector("#curves-canvas"),i=a.getContext("2d"),u=c.active.adjust.curves&&c.active.adjust.curves.length>1?c.active.adjust.curves.map(t=>({...t})):[{x:0,y:0},{x:255,y:255}],o=-1,h=null,k=t=>({x:t.x/255*a.width,y:a.height-t.y/255*a.height}),$=(t,e)=>({x:Math.round(Math.max(0,Math.min(255,t/a.width*255))),y:Math.round(Math.max(0,Math.min(255,(1-e/a.height)*255)))});function p(){i.clearRect(0,0,a.width,a.height),i.fillStyle="#141110",i.fillRect(0,0,a.width,a.height),i.strokeStyle="#2c2622",i.lineWidth=1;for(let e=1;e<4;e+=1){let l=a.width/4*e,d=a.height/4*e;i.beginPath(),i.moveTo(l,0),i.lineTo(l,a.height),i.stroke(),i.beginPath(),i.moveTo(0,d),i.lineTo(a.width,d),i.stroke()}let t=S(u);i.strokeStyle="#e8b464",i.lineWidth=3,i.beginPath();for(let e=0;e<256;e+=1){let l=e/255*a.width,d=a.height-t[e]/255*a.height;e===0?i.moveTo(l,d):i.lineTo(l,d)}i.stroke(),i.fillStyle="#f4efe8";for(let e of u){let l=k(e);i.beginPath(),i.arc(l.x,l.y,9,0,Math.PI*2),i.fill(),i.strokeStyle="#231a10",i.lineWidth=2,i.stroke()}}function w(t){let e=a.getBoundingClientRect();return{x:(t.clientX-e.left)/e.width*a.width,y:(t.clientY-e.top)/e.height*a.height}}a.addEventListener("pointerdown",t=>{t.preventDefault();let e=w(t),l=-1,d=26;if(u.forEach((m,v)=>{let f=k(m),B=Math.hypot(f.x-e.x,f.y-e.y);B<d&&(d=B,l=v)}),l>=0)o=l,h=setTimeout(()=>{u.length>2&&(u.splice(o,1),o=-1,y(),p()),h=null},650);else{let m=$(e.x,e.y);u.push(m),u.sort((v,f)=>v.x-f.x),o=u.findIndex(v=>v.x===m.x&&v.y===m.y),y(),p()}a.setPointerCapture?.(t.pointerId)}),a.addEventListener("pointermove",t=>{if(o<0)return;h&&(clearTimeout(h),h=null);let e=w(t),l=$(e.x,e.y),d=o===0||o===u.length-1;u[o]=d?{x:o===0?0:255,y:l.y}:l,u.sort((m,v)=>m.x-v.x),y(),p()});let W=()=>{h&&(clearTimeout(h),h=null),o=-1};a.addEventListener("pointerup",W),a.addEventListener("pointercancel",W);function y(){c.setAdjust({curves:u.map(t=>({...t}))})}p()}return{title:n("adjustments"),html:P,bind:T}}export{L as adjustSheet};
