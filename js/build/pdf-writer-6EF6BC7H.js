import{a as B,f as k}from"./chunk-KTR5P66L.js";import"./chunk-VVQV5V4Z.js";import"./chunk-FWWCU6TE.js";import"./chunk-AU56BXRI.js";import"./chunk-ULXZGPLS.js";import"./chunk-C5LWFGDA.js";import"./chunk-XAOPQCHJ.js";import"./chunk-PHHLN55K.js";import"./chunk-JTL2RAAV.js";import"./chunk-KIO2Y2BE.js";import"./chunk-SH45XGLA.js";import"./chunk-HNNUFDX7.js";import"./chunk-M7AD2PUT.js";function E(n){let r=new Uint8Array(n.length);for(let a=0;a<n.length;a+=1)r[a]=n.charCodeAt(a)&255;return r}function U(n){let r=atob(n),a=new Uint8Array(r.length);for(let e=0;e<r.length;e+=1)a[e]=r.charCodeAt(e);return a}var P=2,S=72/96,N=72/25.4,O=3*N,I=5*N,W=O+I+2;function H(n,r,a,e){let l=(f,i,m,u)=>`${f.toFixed(2)} ${i.toFixed(2)} m ${m.toFixed(2)} ${u.toFixed(2)} l `,o=O,c=I,s=`0 0 0 RG 0.25 w
`;return s+=l(n-o-c,e,n-o,e),s+=l(n,e+o,n,e+o+c),s+=l(a+o,e,a+o+c,e),s+=l(a,e+o,a,e+o+c),s+=l(n-o-c,r,n-o,r),s+=l(n,r-o-c,n,r-o),s+=l(a+o,r,a+o+c,r),s+=l(a,r-o-c,a,r-o),`${s}S
`}async function L(n,r,a,e=null,l=null,o=!1){let c=n.bleed||{top:0,right:0,bottom:0,left:0},s=Math.max(0,Number(c.top)||0,Number(c.right)||0,Number(c.bottom)||0,Number(c.left)||0),f=s>0,i=f?k(n,{scale:P,opaque:!0}):B(n,{opaque:!0,scale:P});if(e&&e.dataUrl){let{stampSignature:b}=await import("./signature-engine-456VFFTQ.js");await b(i,e,{corner:e.corner,ratio:e.ratio,name:e.name,date:e.date,x:e.x,y:e.y})}if(l){let{drawWatermark:b}=await import("./watermark-engine-ZVPJXLS7.js");b(i,l)}let m=null,u=null;if(o)u=await v(i);else{let b=i.toDataURL("image/jpeg",r);m=U(b.split(",")[1])}let g=Math.round((n.width+(f?2*s:0))*S*100)/100,w=Math.round((n.height+(f?2*s:0))*S*100)/100,M=Math.round(s*S*100)/100,d=a?Math.max(M,W):M,j=Math.round((g+2*d)*100)/100,C=Math.round((w+2*d)*100)/100,$=[d,d,d+g,d+w].map(b=>Math.round(b*100)/100),y=Math.round((n.width+(f?2*s:0))*P),h=Math.round((n.height+(f?2*s:0))*P),x=`q
${g} 0 0 ${w} ${d.toFixed(2)} ${d.toFixed(2)} cm
/Im0 Do
Q
${a?H($[0],$[1],$[2],$[3]):""}`;return{jpeg:m,cmykData:u,w:j,h:C,trim:$,pxW:y,pxH:h,content:x}}async function v(n){let r=n.getContext("2d"),{width:a,height:e}=n,l=r.getImageData(0,0,a,e).data,o=new Uint8Array(a*e*4);for(let c=0,s=0;c<l.length;c+=4,s+=4){let f=l[c]/255,i=l[c+1]/255,m=l[c+2]/255,u=1-Math.max(f,i,m);if(u>=.9999){o[s]=0,o[s+1]=0,o[s+2]=0,o[s+3]=255;continue}let g=1-u;o[s]=Math.round((1-f-u)/g*255),o[s+1]=Math.round((1-i-u)/g*255),o[s+2]=Math.round((1-m-u)/g*255),o[s+3]=Math.round(u*255)}return o}async function G(n){if(typeof CompressionStream!="function")return n;let r=new Blob([n]).stream().pipeThrough(new CompressionStream("deflate"));return new Uint8Array(await new Response(r).arrayBuffer())}var K="\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";function X(n){return String(n??"").replace(/[٠-٩۰-۹]/g,r=>{let a=K.indexOf(r);return a>=0?String(a):String(Number(r)%10)})}function q(n,r){let a=X(n).trim();if(!a||!Number.isFinite(r)||r<1)return null;let e=new Set;for(let o of a.split(/[,،\s]+/).filter(Boolean)){let c=/^(\d+)?\s*(?:-|–|to|لـ|الى|إلى)\s*(\d+)?$/.exec(o);if(!c){let i=/^(\d+)$/.exec(o);if(!i)return null;let m=Number(i[1]);m>=1&&m<=r&&e.add(m-1);continue}let s=c[1]?Number(c[1]):1,f=c[2]?Number(c[2]):r;if(!(s>=1)||s>f)return null;for(let i=s;i<=Math.min(f,r);i+=1)e.add(i-1)}let l=[...e].sort((o,c)=>o-c);return l.length?l:null}function F(n,r){let a=Array.isArray(n.pages)&&n.pages.length?n.pages:null;return!r||!a||a.length<2?[n]:a.map((e,l)=>({...n,layers:l===(n.activePage||0)?n.layers:e.layers||[],groups:l===(n.activePage||0)?n.groups:e.groups||[],pageName:e.name||`\u0635\u0641\u062D\u0629 ${l+1}`}))}async function Q(n,r=.92,{marks:a=!1,allPages:e=!1,signature:l=null,pageRange:o="",watermark:c=null,cmyk:s=!1}={}){let f=F(n,!0),i=q(o,f.length),m=i?i.map(t=>f[t]):F(n,e),u=[],g=t=>{if(!l)return null;let p=l.pages||"all";return p==="first"?t===0?l:null:p==="last"?t===m.length-1?l:null:l};for(let t=0;t<m.length;t+=1)u.push(await L(m[t],r,a,g(t),c,s));let w=t=>3+t*3,M=t=>4+t*3,d=t=>5+t*3;for(let t of u)t.cmykData&&(t.packedCmyk=await G(t.cmykData));let j=2+u.length*3,C=[],$=[],y=0,h=t=>{let p=typeof t=="string"?E(t):t;C.push(p),y+=p.length},x=t=>{$[t]=y,h(`${t} 0 obj
`)};h(`%PDF-1.4
%\xE2\xE3\xCF\xD3
`),x(1),h(`<< /Type /Catalog /Pages 2 0 R >>
endobj
`),x(2),h(`<< /Type /Pages /Kids [${u.map((t,p)=>`${w(p)} 0 R`).join(" ")}] /Count ${u.length} >>
endobj
`),u.forEach((t,p)=>{if(x(w(p)),h(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${t.w} ${t.h}] /TrimBox [${t.trim.join(" ")}] /BleedBox [${t.trim.join(" ")}] /Resources << /XObject << /Im0 ${M(p)} 0 R >> >> /Contents ${d(p)} 0 R >>
endobj
`),x(M(p)),t.cmykData){let R=t.packedCmyk||t.cmykData,_=R.length===t.cmykData.length?"":" /Filter /FlateDecode";h(`<< /Type /XObject /Subtype /Image /Width ${t.pxW} /Height ${t.pxH} /ColorSpace /DeviceCMYK /BitsPerComponent 8${_} /Length ${R.length} >>
stream
`),h(R),h(`
endstream
endobj
`)}else h(`<< /Type /XObject /Subtype /Image /Width ${t.pxW} /Height ${t.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${t.jpeg.length} >>
stream
`),h(t.jpeg),h(`
endstream
endobj
`);x(d(p)),h(`<< /Length ${t.content.length} >>
stream
${t.content}endstream
endobj
`)});let b=y,D=`xref
0 ${j+1}
0000000000 65535 f 
`;for(let t=1;t<=j;t+=1)D+=`${String($[t]).padStart(10,"0")} 00000 n 
`;h(D),h(`trailer
<< /Size ${j+1} /Root 1 0 R >>
startxref
${b}
%%EOF
`);let T=new Uint8Array(y),A=0;for(let t of C)T.set(t,A),A+=t.length;return new Blob([T],{type:"application/pdf"})}export{Q as buildPdf,F as docPages,X as normalDigits,q as parsePageRange,L as renderPage,v as rgbCanvasToCmyk};
