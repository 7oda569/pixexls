var u="pixexls.safeZone.v1",O=[{id:"none",name:"\u0628\u062F\u0648\u0646",width:0,height:0,top:0,bottom:0,side:0},{id:"story",name:"\u0633\u062A\u0648\u0631\u064A \u0669:\u0661\u0666 (\u062A\u0642\u062F\u064A\u0631\u064A)",width:1080,height:1920,top:250,bottom:340,side:0},{id:"reel",name:"\u0631\u064A\u0644\u0632/\u0634\u0648\u0631\u062A\u0633 \u0669:\u0661\u0666 (\u062A\u0642\u062F\u064A\u0631\u064A)",width:1080,height:1920,top:160,bottom:420,side:0},{id:"tiktok",name:"\u062A\u064A\u0643 \u062A\u0648\u0643 \u0669:\u0661\u0666 (\u062A\u0642\u062F\u064A\u0631\u064A)",width:1080,height:1920,top:120,bottom:480,side:60},{id:"post",name:"\u0628\u0648\u0633\u062A \u0645\u0631\u0628\u0639 (\u0628\u062F\u0648\u0646 \u0645\u0646\u0627\u0637\u0642)",width:1080,height:1080,top:0,bottom:0,side:0}],h=(e,t,r,n)=>{let o=Number(e);return Number.isFinite(o)?Math.max(t,Math.min(r,Math.round(o))):n};function f(e){if(!e||e.id==="none")return null;let t=O.find(r=>r.id===e.id);return{id:String(e.id||"custom").slice(0,20),name:String(e.name||(t?t.name:"\u0645\u0646\u0627\u0637\u0642 \u0623\u0645\u0627\u0646")).slice(0,40),top:h(e.top,0,2e3,0),bottom:h(e.bottom,0,2e3,0),side:h(e.side,0,1e3,0)}}function P(){try{let e=JSON.parse(localStorage.getItem(u)||"null");return f(e)}catch{return null}}function R(e){let t=f(e);try{t?localStorage.setItem(u,JSON.stringify(t)):localStorage.removeItem(u)}catch{}return t}function x(e,t){let r=f(e);if(!r||!t)return[];let n=[];if(r.top>0&&n.push({id:"top",y:0,h:Math.min(r.top,t.height),label:"\u0634\u0631\u064A\u0637 \u0627\u0644\u0645\u0646\u0635\u0629 \u0641\u0648\u0642"}),r.bottom>0){let o=Math.min(r.bottom,t.height);n.push({id:"bottom",y:Math.max(0,t.height-o),h:o,label:"\u0634\u0631\u064A\u0637 \u0627\u0644\u0645\u0646\u0635\u0629 \u062A\u062D\u062A"})}if(r.side>0){let o=Math.min(r.side,Math.floor(t.width/3));n.push({id:"left",x:0,w:o,h:t.height,label:"\u062D\u0627\u0641\u0629"}),n.push({id:"right",x:t.width-o,w:o,h:t.height,label:"\u062D\u0627\u0641\u0629"})}return n}function j(e,t){if(!t||!t.width||!t.height)return 0;let n=x(e,t).reduce((o,s)=>o+(s.w||t.width)*(s.h||t.height),0);return Math.max(0,Math.min(1,n/(t.width*t.height)))}function I(e,t){let r=x(t,e);if(!r.length||!e)return[];let n=[];for(let o of e.layers||[]){if(!o||o.visible===!1)continue;let s=Number(o.x)||0,i=Number(o.y)||0,a=Math.max(1,Number(o.w)||1),c=Math.max(1,Number(o.h)||1);if(!(a*c>=e.width*e.height*.9))for(let l of r){let d=l.x||0,y=l.y||0,L=l.w||e.width,v=l.h||e.height,M=Math.max(0,Math.min(s+a,d+L)-Math.max(s,d)),N=Math.max(0,Math.min(i+c,y+v)-Math.max(i,y)),m=M*N;if(!(m<=0)){n.push({layerId:o.id,name:o.name||"\u0637\u0628\u0642\u0629",band:l.id,share:Math.min(1,m/(a*c))});break}}}return n}var g={"doc:write":{ar:"\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u0633\u062A\u0646\u062F",en:"Change the document"},"doc:read":{ar:"\u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0645\u0633\u062A\u0646\u062F",en:"Read the document"}},_=["x","y","w","h","rotation","opacity","fill","color","text","name","visible"],E=`
// The sandbox has no network and no storage. Some of these are read-only getters in a module worker,
// so each one is removed on its own and a refusal is not fatal.
['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB'].forEach(function (k) {
  try { Object.defineProperty(self, k, { value: undefined, configurable: true, writable: true }); } catch (e) { /* read-only */ }
});
(function () {
  var ops = [];
  var log = [];
  var api = {
    get doc() { return self.__doc; },
    log: function () { log.push(Array.prototype.slice.call(arguments).join(' ')); },
    notify: function (text) { ops.push({ type: 'notify', text: String(text) }); },
    setLayer: function (id, patch) { ops.push({ type: 'setLayer', id: String(id), patch: patch || {} }); },
    addLayer: function (layer) { ops.push({ type: 'addLayer', layer: layer || {} }); },
    deleteLayer: function (id) { ops.push({ type: 'deleteLayer', id: String(id) }); }
  };
  // The plugin's code runs as a module loaded from a blob URL, not through new Function: that keeps
  // the page's Content Security Policy free of 'unsafe-eval'. The trade-off is written in the plugin
  // docs \u2014 plugin code is a module body, so a top-level return is a syntax error there.
  self.onmessage = async function (e) {
    var data = e.data || {};
    if (data.__pixexls !== 'run') return;
    self.__doc = data.doc;
    self.pixexls = api;
    var perms = data.permissions || [];
    if (perms.indexOf('doc:write') < 0) {
      api.setLayer = api.addLayer = api.deleteLayer = function () { throw new Error('permission denied: doc:write'); };
    }
    var codeUrl = null;
    try {
      // Wrapped in a function so plugin code written for the old new Function form still works:
      // a top-level return, local vars and the pixexls parameter all behave the same, with no eval.
      var body = 'export default async function (pixexls) {\\n' + data.code + '\\n}';
      codeUrl = URL.createObjectURL(new Blob([body], { type: 'text/javascript' }));
      var mod = await import(codeUrl);
      await mod.default(api);
      self.postMessage({ __pixexls: 'done', ops: ops, log: log });
    } catch (err) {
      self.postMessage({ __pixexls: 'error', message: String(err && err.message || err), ops: ops, log: log });
    } finally {
      if (codeUrl) URL.revokeObjectURL(codeUrl);
    }
  };
  self.postMessage({ __pixexls: 'ready' });
})();
`;function U(e){return JSON.parse(JSON.stringify({width:e.width,height:e.height,background:e.background,backgroundColor:e.backgroundColor,name:e.name,layers:e.layers.map(t=>({id:t.id,type:t.type,name:t.name,x:t.x,y:t.y,w:t.w,h:t.h,rotation:t.rotation||0,opacity:t.opacity??1,visible:t.visible!==!1,fill:t.fill||null,color:t.color||null,text:t.text||null}))}))}function J(e,t,{timeout:r=3e3}={}){return new Promise(n=>{if(!e||typeof e.code!="string"){n({ok:!1,reason:"noCode"});return}if(typeof Worker!="function"){n({ok:!1,reason:"noWorker"});return}let o=URL.createObjectURL(new Blob([E],{type:"text/javascript"})),s;try{s=new Worker(o,{type:"module"})}catch{URL.revokeObjectURL(o),n({ok:!1,reason:"noWorker"});return}let i=!1,a=l=>{if(!i){i=!0,clearTimeout(c);try{s.terminate()}catch{}URL.revokeObjectURL(o),n(l)}},c=setTimeout(()=>a({ok:!1,reason:"timeout"}),Math.max(200,r));s.onerror=l=>a({ok:!1,reason:"threw",message:String(l.message||"worker error")}),s.onmessage=l=>{let d=l.data||{};d.__pixexls==="ready"?s.postMessage({__pixexls:"run",code:e.code,permissions:e.permissions||[],doc:U(t)}):d.__pixexls==="done"?a({ok:!0,ops:d.ops||[],log:d.log||[]}):d.__pixexls==="error"&&a({ok:!1,reason:"threw",message:d.message,ops:d.ops||[],log:d.log||[]})}})}function T(e,t,r="plugin"){let n={changed:0,notes:[],rejected:[]},o=new Set(e.doc.layers.map(s=>s.id));for(let s of t||[])if(!(!s||typeof s!="object")){if(s.type==="notify"){n.notes.push(String(s.text||""));continue}if(s.type==="setLayer"){if(!o.has(s.id)){n.rejected.push("setLayer: unknown layer");continue}let i={};for(let a of _)Object.prototype.hasOwnProperty.call(s.patch||{},a)&&(i[a]=s.patch[a]);if(!Object.keys(i).length){n.rejected.push("setLayer: no allowed fields");continue}e.updateLayer(s.id,i,{label:r,coalesce:!1,commit:!1}),n.changed+=1;continue}if(s.type==="addLayer"){let i=s.layer||{},a=["raster","shape","text","path"].includes(i.type)?i.type:"shape",c=e.addLayer(a,{name:String(i.name||"Plugin layer").slice(0,60),x:Number(i.x)||0,y:Number(i.y)||0,w:Math.max(1,Number(i.w)||100),h:Math.max(1,Number(i.h)||100),fill:typeof i.fill=="string"?i.fill:"#888888",text:typeof i.text=="string"?i.text.slice(0,500):""});c&&(o.add(c.id),n.changed+=1);continue}if(s.type==="deleteLayer"){if(!o.has(s.id)||e.doc.layers.length<=1){n.rejected.push("deleteLayer: refused");continue}e.deleteLayer(s.id),o.delete(s.id),n.changed+=1;continue}n.rejected.push(`unknown op: ${String(s.type).slice(0,20)}`)}return n.changed&&e.commit(r,{coalesce:!1}),n}var b="pixexls.plugins.v1";function w(){try{let e=localStorage.getItem(b),t=e?JSON.parse(e):[];return Array.isArray(t)?t.filter(r=>r&&typeof r.id=="string"):[]}catch{return[]}}function S(e){try{localStorage.setItem(b,JSON.stringify(e))}catch{}return e}async function W(e,t={}){let r=Number(t.timeoutMs)||8e3,n=Number(t.maxBytes)||65536,o;try{o=new URL(String(e||""),location.href)}catch{return{ok:!1,reason:"badUrl"}}if(!/^https?:$/.test(o.protocol))return{ok:!1,reason:"badUrl"};let s=new AbortController,i=setTimeout(()=>s.abort(),r);try{let a=await fetch(o.href,{signal:s.signal,credentials:"omit",mode:"cors"});if(!a.ok)return{ok:!1,reason:"http",status:a.status};let c=await a.text();if(c.length>n)return{ok:!1,reason:"tooBig",bytes:c.length};let l;try{l=JSON.parse(c)}catch{return{ok:!1,reason:"notJson",bytes:c.length}}return!l||typeof l!="object"||Array.isArray(l)?{ok:!1,reason:"notPlugin"}:!l.code&&!l.name?{ok:!1,reason:"notPlugin"}:{ok:!0,plugin:l,bytes:c.length,url:o.href}}catch(a){return{ok:!1,reason:String(a?.name||"")==="AbortError"?"timeout":"network"}}finally{clearTimeout(i)}}function B(e){let t=w(),r={id:String(e.id||`plugin-${Date.now()}`).slice(0,60),name:String(e.name||"\u0625\u0636\u0627\u0641\u0629").slice(0,60),version:String(e.version||"1.0").slice(0,20),description:String(e.description||"").slice(0,300),permissions:Array.isArray(e.permissions)?e.permissions.filter(o=>g[o]):[],code:String(e.code||"").slice(0,2e4)},n=t.findIndex(o=>o.id===r.id);return n>=0?t[n]=r:t.push(r),S(t),r}function G(e){return S(w().filter(t=>t.id!==e))}var p="pixexls.pluginGrants.v1";function k(e){try{let t=localStorage.getItem(p),r=t?JSON.parse(t):{};return Array.isArray(r[e])?r[e]:[]}catch{return[]}}function C(e,t){try{let r=localStorage.getItem(p),n=r?JSON.parse(r):{};n[e]=[...new Set([...n[e]||[],...t||[]])],localStorage.setItem(p,JSON.stringify(n))}catch{}return k(e)}function D(e){try{let t=localStorage.getItem(p),r=t?JSON.parse(t):{};delete r[e],localStorage.setItem(p,JSON.stringify(r))}catch{}return[]}function F(e){let t=k(e.id);return(e.permissions||[]).filter(r=>!t.includes(r))}function Y(e,t="ar"){let r=g[e];return r?r[t]:e}var Z=[{id:"grid-snap-20",name:"\u0645\u062D\u0627\u0630\u0627\u0629 \u0639\u0644\u0649 \u0634\u0628\u0643\u0629 \u0662\u0660",version:"1.0",description:"\u0628\u064A\u0642\u0631\u0651\u0628 \u0643\u0644 \u0637\u0628\u0642\u0629 \u0639\u0644\u0649 \u0623\u0642\u0631\u0628 \u0645\u0636\u0627\u0639\u0641 \u0644\u0640\u0662\u0660px \u2014 \u062A\u0646\u0636\u064A\u0641 \u0633\u0631\u064A\u0639 \u0642\u0628\u0644 \u0627\u0644\u062A\u0633\u0644\u064A\u0645.",permissions:["doc:read","doc:write"],code:`const step = 20;
const snap = (v) => Math.round(v / step) * step;
pixexls.doc.layers.forEach((l) => {
  pixexls.setLayer(l.id, { x: snap(l.x), y: snap(l.y) });
});
pixexls.notify('\u0627\u062A\u062D\u0627\u0630\u062A ' + pixexls.doc.layers.length + ' \u0637\u0628\u0642\u0629 \u0639\u0644\u0649 \u0634\u0628\u0643\u0629 ' + step);`},{id:"even-spacing-v",name:"\u0645\u0633\u0627\u0641\u0627\u062A \u0645\u062A\u0633\u0627\u0648\u064A\u0629 (\u0631\u0623\u0633\u064A)",version:"1.0",description:"\u0628\u064A\u0648\u0632\u0651\u0639 \u0627\u0644\u0637\u0628\u0642\u0627\u062A \u0645\u0646 \u0641\u0648\u0642 \u0644\u062A\u062D\u062A \u0628\u0645\u0633\u0627\u0641\u0627\u062A \u0645\u062A\u0633\u0627\u0648\u064A\u0629 \u0628\u0646\u0641\u0633 \u0627\u0644\u062A\u0631\u062A\u064A\u0628.",permissions:["doc:read","doc:write"],code:`const layers = pixexls.doc.layers.slice().sort((a, b) => a.y - b.y);
if (layers.length < 3) { pixexls.notify('\u0645\u062D\u062A\u0627\u062C \u0663 \u0637\u0628\u0642\u0627\u062A \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644'); }
else {
  const top = layers[0].y;
  const bottom = layers[layers.length - 1].y + layers[layers.length - 1].h;
  const used = layers.reduce((sum, l) => sum + l.h, 0);
  const gap = Math.max(0, (bottom - top - used) / (layers.length - 1));
  let y = top;
  layers.forEach((l) => { pixexls.setLayer(l.id, { y: Math.round(y) }); y += l.h + gap; });
  pixexls.notify('\u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u0628\u064A\u0646 \u0627\u0644\u0637\u0628\u0642\u0627\u062A ' + Math.round(gap) + 'px');
}`},{id:"unify-fill",name:"\u0644\u0648\u0646 \u0648\u0627\u062D\u062F \u0644\u0643\u0644 \u0627\u0644\u0623\u0634\u0643\u0627\u0644",version:"1.0",description:"\u0628\u064A\u0648\u062D\u0651\u062F \u0644\u0648\u0646 \u0643\u0644 \u0627\u0644\u0623\u0634\u0643\u0627\u0644 \u0639\u0644\u0649 \u0644\u0648\u0646 \u0623\u0648\u0644 \u0634\u0643\u0644 \u2014 \u0645\u0641\u064A\u062F \u0644\u0644\u0640mockup \u0627\u0644\u0633\u0631\u064A\u0639.",permissions:["doc:read","doc:write"],code:`const shapes = pixexls.doc.layers.filter((l) => l.type === 'shape' && l.fill);
if (!shapes.length) pixexls.notify('\u0645\u0641\u064A\u0634 \u0623\u0634\u0643\u0627\u0644');
else {
  const color = shapes[0].fill;
  shapes.forEach((l) => pixexls.setLayer(l.id, { fill: color }));
  pixexls.notify('\u0627\u062A\u0648\u062D\u0651\u062F ' + shapes.length + ' \u0634\u0643\u0644 \u0639\u0644\u0649 ' + color);
}`},{id:"margins-40",name:"\u0647\u0648\u0627\u0645\u0634 \u0664\u0660 \u0645\u0646 \u0643\u0644 \u0646\u0627\u062D\u064A\u0629",version:"1.0",description:"\u0628\u064A\u0632\u0642\u0651 \u0623\u064A \u0637\u0628\u0642\u0629 \u062E\u0627\u0631\u062C\u0629 \u0639\u0646 \u062D\u062F\u0648\u062F \u0627\u0644\u0645\u0633\u062A\u0646\u062F \u0644\u062C\u0648\u0647 \u0628\u0647\u0627\u0645\u0634 \u0664\u0660px.",permissions:["doc:read","doc:write"],code:`const m = 40;
const W = pixexls.doc.width, H = pixexls.doc.height;
let fixed = 0;
pixexls.doc.layers.forEach((l) => {
  const x = Math.max(m, Math.min(W - l.w - m, l.x));
  const y = Math.max(m, Math.min(H - l.h - m, l.y));
  if (x !== l.x || y !== l.y) { pixexls.setLayer(l.id, { x, y }); fixed += 1; }
});
pixexls.notify('\u0627\u062A\u0638\u0628\u0637\u062A ' + fixed + ' \u0637\u0628\u0642\u0629')`},{id:"hide-empty-text",name:"\u0625\u062E\u0641\u0627\u0621 \u0627\u0644\u0646\u0635\u0648\u0635 \u0627\u0644\u0641\u0627\u0636\u064A\u0629",version:"1.0",description:"\u0628\u064A\u062E\u0641\u064A \u0623\u064A \u0637\u0628\u0642\u0629 \u0646\u0635 \u0645\u0627\u0641\u064A\u0647\u0627\u0634 \u062D\u0631\u0648\u0641 \u2014 \u062A\u0646\u0636\u064A\u0641 \u0642\u0628\u0644 \u0627\u0644\u062A\u0635\u062F\u064A\u0631.",permissions:["doc:read","doc:write"],code:`let hidden = 0;
pixexls.doc.layers.forEach((l) => {
  if (l.type === 'text' && !String(l.text || '').trim()) { pixexls.setLayer(l.id, { visible: false }); hidden += 1; }
});
pixexls.notify('\u0627\u062A\u062E\u0628\u0651\u0649 ' + hidden + ' \u0646\u0635 \u0641\u0627\u0636\u064A')`},{id:"report-count",name:"\u062A\u0642\u0631\u064A\u0631 \u0639\u062F\u062F \u0627\u0644\u0637\u0628\u0642\u0627\u062A",version:"1.0",description:"\u0628\u064A\u0642\u0631\u0627 \u0627\u0644\u0645\u0633\u062A\u0646\u062F \u0628\u0633 (\u0645\u0646 \u063A\u064A\u0631 \u0623\u064A \u062A\u0639\u062F\u064A\u0644) \u0648\u064A\u0642\u0648\u0644 \u0643\u0627\u0645 \u0637\u0628\u0642\u0629 \u0645\u0646 \u0643\u0644 \u0646\u0648\u0639.",permissions:["doc:read"],code:`const by = {};
pixexls.doc.layers.forEach((l) => { by[l.type] = (by[l.type] || 0) + 1; });
pixexls.notify(Object.keys(by).map((k) => k + ': ' + by[k]).join(' \xB7 ') || '\u0645\u0641\u064A\u0634 \u0637\u0628\u0642\u0627\u062A');`}],H={id:"demo-scatter",name:"\u0628\u0639\u062A\u0631\u0629 \u0627\u0644\u0637\u0628\u0642\u0627\u062A",version:"1.0",description:"\u0628\u064A\u0628\u0639\u062A\u0631 \u0645\u0648\u0627\u0636\u0639 \u0643\u0644 \u0627\u0644\u0637\u0628\u0642\u0627\u062A \u0634\u0648\u064A\u0629 \u2014 \u0645\u062B\u0627\u0644 \u0635\u063A\u064A\u0631 \u064A\u0648\u0636\u062D \u0634\u0643\u0644 \u0627\u0644\u0625\u0636\u0627\u0641\u0629.",permissions:["doc:read","doc:write"],code:`const layers = pixexls.doc.layers;
layers.forEach((l, i) => {
  pixexls.setLayer(l.id, { x: Math.max(0, l.x + (i % 2 ? 20 : -20)) });
});
pixexls.notify('\u0627\u062A\u0628\u0639\u062A\u062A ' + layers.length + ' \u0637\u0628\u0642\u0629');`};export{O as a,P as b,R as c,x as d,j as e,I as f,J as g,T as h,w as i,W as j,B as k,G as l,k as m,C as n,D as o,F as p,Y as q,Z as r,H as s};
