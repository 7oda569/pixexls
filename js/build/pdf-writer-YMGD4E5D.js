import{a as F,d as N}from"./chunk-C3UAIYNB.js";import"./chunk-JFG3EUYQ.js";import"./chunk-6B7ZXXQF.js";import"./chunk-4MQE2TXI.js";import"./chunk-ULXZGPLS.js";import"./chunk-TGTR45DB.js";import"./chunk-IE7F2M7M.js";import"./chunk-JTL2RAAV.js";import"./chunk-XAOPQCHJ.js";import"./chunk-7HXBU2TD.js";import"./chunk-SH45XGLA.js";import"./chunk-HNNUFDX7.js";import"./chunk-M7AD2PUT.js";function _(t){let r=new Uint8Array(t.length);for(let o=0;o<t.length;o+=1)r[o]=t.charCodeAt(o)&255;return r}function y(t){let r=atob(t),o=new Uint8Array(r.length);for(let e=0;e<r.length;e+=1)o[e]=r.charCodeAt(e);return o}var w=2,S=72/96,C=72/25.4,D=3*C,I=5*C,E=D+I+2;function U(t,r,o,e){let l=(p,i,u,g)=>`${p.toFixed(2)} ${i.toFixed(2)} m ${u.toFixed(2)} ${g.toFixed(2)} l `,s=D,a=I,c=`0 0 0 RG 0.25 w
`;return c+=l(t-s-a,e,t-s,e),c+=l(t,e+s,t,e+s+a),c+=l(o+s,e,o+s+a,e),c+=l(o,e+s,o,e+s+a),c+=l(t-s-a,r,t-s,r),c+=l(t,r-s-a,t,r-s),c+=l(o+s,r,o+s+a,r),c+=l(o,r-s-a,o,r-s),`${c}S
`}async function W(t,r,o,e=null,l=null){let s=t.bleed||{top:0,right:0,bottom:0,left:0},a=Math.max(0,Number(s.top)||0,Number(s.right)||0,Number(s.bottom)||0,Number(s.left)||0),c=a>0,p=c?N(t,{scale:w,opaque:!0}):F(t,{opaque:!0,scale:w});if(e&&e.dataUrl){let{stampSignature:$}=await import("./signature-engine-456VFFTQ.js");await $(p,e,{corner:e.corner,ratio:e.ratio,name:e.name,date:e.date,x:e.x,y:e.y})}if(l){let{drawWatermark:$}=await import("./watermark-engine-ZVPJXLS7.js");$(p,l)}let i=p.toDataURL("image/jpeg",r),u=y(i.split(",")[1]),g=Math.round((t.width+(c?2*a:0))*S*100)/100,x=Math.round((t.height+(c?2*a:0))*S*100)/100,M=Math.round(a*S*100)/100,m=o?Math.max(M,E):M,P=Math.round((g+2*m)*100)/100,R=Math.round((x+2*m)*100)/100,d=[m,m,m+g,m+x].map($=>Math.round($*100)/100),j=Math.round((t.width+(c?2*a:0))*w),f=Math.round((t.height+(c?2*a:0))*w),b=`q
${g} 0 0 ${x} ${m.toFixed(2)} ${m.toFixed(2)} cm
/Im0 Do
Q
${o?U(d[0],d[1],d[2],d[3]):""}`;return{jpeg:u,w:P,h:R,trim:d,pxW:j,pxH:f,content:b}}var G="\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";function H(t){return String(t??"").replace(/[٠-٩۰-۹]/g,r=>{let o=G.indexOf(r);return o>=0?String(o):String(Number(r)%10)})}function L(t,r){let o=H(t).trim();if(!o||!Number.isFinite(r)||r<1)return null;let e=new Set;for(let s of o.split(/[,،\s]+/).filter(Boolean)){let a=/^(\d+)?\s*(?:-|–|to|لـ|الى|إلى)\s*(\d+)?$/.exec(s);if(!a){let i=/^(\d+)$/.exec(s);if(!i)return null;let u=Number(i[1]);u>=1&&u<=r&&e.add(u-1);continue}let c=a[1]?Number(a[1]):1,p=a[2]?Number(a[2]):r;if(!(c>=1)||c>p)return null;for(let i=c;i<=Math.min(p,r);i+=1)e.add(i-1)}let l=[...e].sort((s,a)=>s-a);return l.length?l:null}function O(t,r){let o=Array.isArray(t.pages)&&t.pages.length?t.pages:null;return!r||!o||o.length<2?[t]:o.map((e,l)=>({...t,layers:l===(t.activePage||0)?t.layers:e.layers||[],groups:l===(t.activePage||0)?t.groups:e.groups||[],pageName:e.name||`\u0635\u0641\u062D\u0629 ${l+1}`}))}async function K(t,r=.92,{marks:o=!1,allPages:e=!1,signature:l=null,pageRange:s="",watermark:a=null}={}){let c=O(t,!0),p=L(s,c.length),i=p?p.map(n=>c[n]):O(t,e),u=[],g=n=>{if(!l)return null;let h=l.pages||"all";return h==="first"?n===0?l:null:h==="last"?n===i.length-1?l:null:l};for(let n=0;n<i.length;n+=1)u.push(await W(i[n],r,o,g(n),a));let x=n=>3+n*3,M=n=>4+n*3,m=n=>5+n*3,P=2+u.length*3,R=[],d=[],j=0,f=n=>{let h=typeof n=="string"?_(n):n;R.push(h),j+=h.length},b=n=>{d[n]=j,f(`${n} 0 obj
`)};f(`%PDF-1.4
%\xE2\xE3\xCF\xD3
`),b(1),f(`<< /Type /Catalog /Pages 2 0 R >>
endobj
`),b(2),f(`<< /Type /Pages /Kids [${u.map((n,h)=>`${x(h)} 0 R`).join(" ")}] /Count ${u.length} >>
endobj
`),u.forEach((n,h)=>{b(x(h)),f(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n.w} ${n.h}] /TrimBox [${n.trim.join(" ")}] /BleedBox [${n.trim.join(" ")}] /Resources << /XObject << /Im0 ${M(h)} 0 R >> >> /Contents ${m(h)} 0 R >>
endobj
`),b(M(h)),f(`<< /Type /XObject /Subtype /Image /Width ${n.pxW} /Height ${n.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${n.jpeg.length} >>
stream
`),f(n.jpeg),f(`
endstream
endobj
`),b(m(h)),f(`<< /Length ${n.content.length} >>
stream
${n.content}endstream
endobj
`)});let $=j,A=`xref
0 ${P+1}
0000000000 65535 f 
`;for(let n=1;n<=P;n+=1)A+=`${String(d[n]).padStart(10,"0")} 00000 n 
`;f(A),f(`trailer
<< /Size ${P+1} /Root 1 0 R >>
startxref
${$}
%%EOF
`);let T=new Uint8Array(j),B=0;for(let n of R)T.set(n,B),B+=n.length;return new Blob([T],{type:"application/pdf"})}export{K as buildPdf,O as docPages,H as normalDigits,L as parsePageRange,W as renderPage};
