import{a as r}from"./chunk-MMQXM2HW.js";import{c as e}from"./chunk-J3TSBIVK.js";import"./chunk-M7AD2PUT.js";function m(l,a){let c=`
    <div class="row wrap">
      <button class="btn primary" id="proj-new">${e("newDoc")}</button>
      <button class="btn" id="proj-save">${e("save")}</button>
    </div>
    <div id="proj-list"><p class="small-note">\u2026</p></div>`;async function d(s){let n=s.querySelector("#proj-list"),o=async()=>{let i=[];try{i=await l.listProjects()}catch(t){console.error(t)}if(!i.length){n.innerHTML=`<p class="small-note">${e("emptyProjects")}</p>`;return}n.innerHTML=`<ul class="list-plain">${i.map(t=>`
        <li data-id="${t.id}">
          <span style="display:flex;gap:8px;align-items:center;min-width:0">
            ${t.thumb?`<img src="${t.thumb}" alt="" style="width:30px;height:30px;border-radius:6px;object-fit:contain;background:#151311">`:""}
            <span style="min-width:0">
              <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r(t.name)}</span>
              <span class="mono" style="color:var(--muted)">${t.width}\xD7${t.height} \xB7 ${new Date(t.updatedAt).toLocaleString()}</span>
            </span>
          </span>
          <span style="display:flex;gap:4px">
            <button class="chip" data-open="${t.id}">${e("open")}</button>
            <button class="chip" data-del="${t.id}">${e("delete")}</button>
          </span>
        </li>`).join("")}</ul>`,n.querySelectorAll("[data-open]").forEach(t=>t.addEventListener("click",()=>a.openProject(t.dataset.open))),n.querySelectorAll("[data-del]").forEach(t=>t.addEventListener("click",async()=>{confirm(e("confirmDeleteProject"))&&(await l.deleteProject(t.dataset.del),o())}))};s.querySelector("#proj-new").addEventListener("click",()=>a.newDocument()),s.querySelector("#proj-save").addEventListener("click",()=>a.saveNow()),await o()}return{title:e("projects"),html:c,bind:d}}export{m as projectsSheet};
