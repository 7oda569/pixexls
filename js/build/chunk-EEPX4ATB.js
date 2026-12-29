var y={"doc:write":{ar:"\u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u0633\u062A\u0646\u062F",en:"Change the document"},"doc:read":{ar:"\u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0645\u0633\u062A\u0646\u062F",en:"Read the document"}},m=["x","y","w","h","rotation","opacity","fill","color","text","name","visible"],g=`
self.fetch = undefined;
self.XMLHttpRequest = undefined;
self.WebSocket = undefined;
self.EventSource = undefined;
self.importScripts = undefined;
self.indexedDB = undefined;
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
  self.onmessage = function (e) {
    var data = e.data || {};
    if (data.__pixexls !== 'run') return;
    self.__doc = data.doc;
    var perms = data.permissions || [];
    if (perms.indexOf('doc:write') < 0) {
      api.setLayer = api.addLayer = api.deleteLayer = function () { throw new Error('permission denied: doc:write'); };
    }
    try {
      var fn = new Function('pixexls', data.code);
      fn(api);
      self.postMessage({ __pixexls: 'done', ops: ops, log: log });
    } catch (err) {
      self.postMessage({ __pixexls: 'error', message: String(err && err.message || err), ops: ops, log: log });
    }
  };
  self.postMessage({ __pixexls: 'ready' });
})();
`;function w(e){return JSON.parse(JSON.stringify({width:e.width,height:e.height,background:e.background,backgroundColor:e.backgroundColor,name:e.name,layers:e.layers.map(t=>({id:t.id,type:t.type,name:t.name,x:t.x,y:t.y,w:t.w,h:t.h,rotation:t.rotation||0,opacity:t.opacity??1,visible:t.visible!==!1,fill:t.fill||null,color:t.color||null,text:t.text||null}))}))}function b(e,t,{timeout:r=3e3}={}){return new Promise(o=>{if(!e||typeof e.code!="string"){o({ok:!1,reason:"noCode"});return}if(typeof Worker!="function"){o({ok:!1,reason:"noWorker"});return}let i=URL.createObjectURL(new Blob([g],{type:"text/javascript"})),s;try{s=new Worker(i)}catch{URL.revokeObjectURL(i),o({ok:!1,reason:"noWorker"});return}let n=!1,a=l=>{if(!n){n=!0,clearTimeout(c);try{s.terminate()}catch{}URL.revokeObjectURL(i),o(l)}},c=setTimeout(()=>a({ok:!1,reason:"timeout"}),Math.max(200,r));s.onerror=l=>a({ok:!1,reason:"threw",message:String(l.message||"worker error")}),s.onmessage=l=>{let p=l.data||{};p.__pixexls==="ready"?s.postMessage({__pixexls:"run",code:e.code,permissions:e.permissions||[],doc:w(t)}):p.__pixexls==="done"?a({ok:!0,ops:p.ops||[],log:p.log||[]}):p.__pixexls==="error"&&a({ok:!1,reason:"threw",message:p.message,ops:p.ops||[],log:p.log||[]})}})}function S(e,t,r="plugin"){let o={changed:0,notes:[],rejected:[]},i=new Set(e.doc.layers.map(s=>s.id));for(let s of t||[])if(!(!s||typeof s!="object")){if(s.type==="notify"){o.notes.push(String(s.text||""));continue}if(s.type==="setLayer"){if(!i.has(s.id)){o.rejected.push("setLayer: unknown layer");continue}let n={};for(let a of m)Object.prototype.hasOwnProperty.call(s.patch||{},a)&&(n[a]=s.patch[a]);if(!Object.keys(n).length){o.rejected.push("setLayer: no allowed fields");continue}e.updateLayer(s.id,n,{label:r,coalesce:!1,commit:!1}),o.changed+=1;continue}if(s.type==="addLayer"){let n=s.layer||{},a=["raster","shape","text","path"].includes(n.type)?n.type:"shape",c=e.addLayer(a,{name:String(n.name||"Plugin layer").slice(0,60),x:Number(n.x)||0,y:Number(n.y)||0,w:Math.max(1,Number(n.w)||100),h:Math.max(1,Number(n.h)||100),fill:typeof n.fill=="string"?n.fill:"#888888",text:typeof n.text=="string"?n.text.slice(0,500):""});c&&(i.add(c.id),o.changed+=1);continue}if(s.type==="deleteLayer"){if(!i.has(s.id)||e.doc.layers.length<=1){o.rejected.push("deleteLayer: refused");continue}e.deleteLayer(s.id),i.delete(s.id),o.changed+=1;continue}o.rejected.push(`unknown op: ${String(s.type).slice(0,20)}`)}return o.changed&&e.commit(r,{coalesce:!1}),o}var f="pixexls.plugins.v1";function u(){try{let e=localStorage.getItem(f),t=e?JSON.parse(e):[];return Array.isArray(t)?t.filter(r=>r&&typeof r.id=="string"):[]}catch{return[]}}function x(e){try{localStorage.setItem(f,JSON.stringify(e))}catch{}return e}async function L(e,t={}){let r=Number(t.timeoutMs)||8e3,o=Number(t.maxBytes)||65536,i;try{i=new URL(String(e||""),location.href)}catch{return{ok:!1,reason:"badUrl"}}if(!/^https?:$/.test(i.protocol))return{ok:!1,reason:"badUrl"};let s=new AbortController,n=setTimeout(()=>s.abort(),r);try{let a=await fetch(i.href,{signal:s.signal,credentials:"omit",mode:"cors"});if(!a.ok)return{ok:!1,reason:"http",status:a.status};let c=await a.text();if(c.length>o)return{ok:!1,reason:"tooBig",bytes:c.length};let l;try{l=JSON.parse(c)}catch{return{ok:!1,reason:"notJson",bytes:c.length}}return!l||typeof l!="object"||Array.isArray(l)?{ok:!1,reason:"notPlugin"}:!l.code&&!l.name?{ok:!1,reason:"notPlugin"}:{ok:!0,plugin:l,bytes:c.length,url:i.href}}catch(a){return{ok:!1,reason:String(a?.name||"")==="AbortError"?"timeout":"network"}}finally{clearTimeout(n)}}function k(e){let t=u(),r={id:String(e.id||`plugin-${Date.now()}`).slice(0,60),name:String(e.name||"\u0625\u0636\u0627\u0641\u0629").slice(0,60),version:String(e.version||"1.0").slice(0,20),description:String(e.description||"").slice(0,300),permissions:Array.isArray(e.permissions)?e.permissions.filter(i=>y[i]):[],code:String(e.code||"").slice(0,2e4)},o=t.findIndex(i=>i.id===r.id);return o>=0?t[o]=r:t.push(r),x(t),r}function v(e){return x(u().filter(t=>t.id!==e))}var d="pixexls.pluginGrants.v1";function h(e){try{let t=localStorage.getItem(d),r=t?JSON.parse(t):{};return Array.isArray(r[e])?r[e]:[]}catch{return[]}}function _(e,t){try{let r=localStorage.getItem(d),o=r?JSON.parse(r):{};o[e]=[...new Set([...o[e]||[],...t||[]])],localStorage.setItem(d,JSON.stringify(o))}catch{}return h(e)}function M(e){try{let t=localStorage.getItem(d),r=t?JSON.parse(t):{};delete r[e],localStorage.setItem(d,JSON.stringify(r))}catch{}return[]}function O(e){let t=h(e.id);return(e.permissions||[]).filter(r=>!t.includes(r))}function N(e,t="ar"){let r=y[e];return r?r[t]:e}var E=[{id:"grid-snap-20",name:"\u0645\u062D\u0627\u0630\u0627\u0629 \u0639\u0644\u0649 \u0634\u0628\u0643\u0629 \u0662\u0660",version:"1.0",description:"\u0628\u064A\u0642\u0631\u0651\u0628 \u0643\u0644 \u0637\u0628\u0642\u0629 \u0639\u0644\u0649 \u0623\u0642\u0631\u0628 \u0645\u0636\u0627\u0639\u0641 \u0644\u0640\u0662\u0660px \u2014 \u062A\u0646\u0636\u064A\u0641 \u0633\u0631\u064A\u0639 \u0642\u0628\u0644 \u0627\u0644\u062A\u0633\u0644\u064A\u0645.",permissions:["doc:read","doc:write"],code:`const step = 20;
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
pixexls.notify(Object.keys(by).map((k) => k + ': ' + by[k]).join(' \xB7 ') || '\u0645\u0641\u064A\u0634 \u0637\u0628\u0642\u0627\u062A');`}],P={id:"demo-scatter",name:"\u0628\u0639\u062A\u0631\u0629 \u0627\u0644\u0637\u0628\u0642\u0627\u062A",version:"1.0",description:"\u0628\u064A\u0628\u0639\u062A\u0631 \u0645\u0648\u0627\u0636\u0639 \u0643\u0644 \u0627\u0644\u0637\u0628\u0642\u0627\u062A \u0634\u0648\u064A\u0629 \u2014 \u0645\u062B\u0627\u0644 \u0635\u063A\u064A\u0631 \u064A\u0648\u0636\u062D \u0634\u0643\u0644 \u0627\u0644\u0625\u0636\u0627\u0641\u0629.",permissions:["doc:read","doc:write"],code:`const layers = pixexls.doc.layers;
layers.forEach((l, i) => {
  pixexls.setLayer(l.id, { x: Math.max(0, l.x + (i % 2 ? 20 : -20)) });
});
pixexls.notify('\u0627\u062A\u0628\u0639\u062A\u062A ' + layers.length + ' \u0637\u0628\u0642\u0629');`};export{b as a,S as b,u as c,L as d,k as e,v as f,h as g,_ as h,M as i,O as j,N as k,E as l,P as m};
