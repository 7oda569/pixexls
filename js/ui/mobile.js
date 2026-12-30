// Mobile shell — the phone screens from the mockup: Home, Editor chrome,
// AI Assistant, Projects, Discover and Profile, with the bottom nav.
// Every control calls a real action; anything not built is disabled and
// labelled «قريبًا». The AI panel never invents answers: it says plainly
// that no model is connected yet.
import { dims } from '../core/dims.js';
import { t, getLang, onLangChange } from '../core/i18n.js';
import { suggestionsFor } from './suggestions.js';
import { exportFramesVideo, videoSupported } from '../engines/video-engine.js';
import { downloadBlob } from '../engines/export-engine.js';
import { TEMPLATES, buildFromTemplate } from '../engines/templates.js';
import { renderDocument } from '../engines/render-engine.js';
import { GRADIENTS, gradientCss, gradientTarget, applyGradient, clearGradient } from './gradient-presets.js';
import { esc } from './ui-kit.js';
import { FILTER_KEYS } from '../engines/filter-engine.js';

const QT_ICONS = {
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M4 17l4-4 3 3 3-3 5 5"/>',
  vector: '<path d="M12 3l7 4v10l-7 4-7-4V7z"/><path d="M12 12l7-4M12 12v9M12 12L5 8"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  video: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="M15 10l6-3v10l-6-3z"/>',
  ai: '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18 16l.9 2.2L21 19l-2.1.8L18 22l-.9-2.2L15 19l2.1-.8z"/>',
  filters: '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
  text: '<path d="M5 6h14M12 6v13M9 19h6"/>',
  more: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>'
};

export class MobileShell {
  constructor({ store, bus, ui, view, shell, getShell }) {
    this.store = store;
    this.bus = bus;
    this.ui = ui;
    this.view = view;
    // Shell loads after the core now; it is resolved on demand, never assumed present.
    this.shell = shell || null;
    this.getShell = getShell || (() => this.shell);
    this.screen = 'editor';
    this.templateThumbs = new Map();
    this.mount();
    // Keep the phone chips in step with the document and the selection.
    const refresh = () => this.renderSuggestions();
    this.bus.on('selection:changed', refresh);
    this.bus.on('doc:changed', refresh);
    this.bus.on('tool:changed', refresh);
    this.bus.on('layer:selected', refresh);
  }

  isMobile() {
    return window.matchMedia('(max-width: 760px)').matches;
  }

  mount() {
    this.buildHome();
    this.buildAI();
    this.buildNav();
    this.buildEditorBar();
    this.buildEditorTabs();
    this.go('editor');
    onLangChange(() => { this.buildHome(); this.buildAI(); this.buildEditorTabs(); });
    this.bus.on('doc:changed', () => this.syncEditorTabs());
    this.bus.on('layer:selected', () => this.syncEditorTabs());
  }

  // ---------- screens ----------
  go(screen) {
    this.screen = screen;
    const app = document.getElementById('app');
    if (!app) return;
    app.dataset.screen = screen;
    document.querySelectorAll('[data-screen-panel]').forEach((el) => {
      el.hidden = el.dataset.screenPanel !== screen;
    });
    document.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('active', b.dataset.nav === screen));
    if (screen === 'projects') this.renderProjects();
    if (screen === 'editor') requestAnimationFrame(() => { this.view.fit(); this.view.requestRender(); });
    if (screen === 'home') this.refreshTemplates();
  }

  // ---------- home ----------
  buildHome() {
    const host = document.getElementById('home-body');
    if (!host) return;
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    host.innerHTML = `
      <div class="mhome-head">
        <span class="brand-mark">P</span>
        <span class="mhome-title">Pixexls</span>
        <span class="grow"></span>
        <button class="m-icon" id="m-settings" title="${L('إعدادات', 'Settings')}">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.3 1a7 7 0 0 0-1.7-1L14.5 3h-4l-.4 2.1a7 7 0 0 0-1.7 1l-2.3-1-2 3.4L6 11a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 1.7 1l.4 2.1h4l.4-2.1a7 7 0 0 0 1.7-1l2.3 1 2-3.4-2-1.5c.1-.3.1-.7.1-1z"/></svg>
        </button>
      </div>

      <div class="mhero">
        <div class="mhero-text">
          <h2>${L('اعمل أي حاجة…', 'Create Anything…')}<br>${L('مع بيكسلز', 'With Pixexls')}</h2>
          <button class="mhero-btn" id="m-start">${L('ابدأ التصميم', 'Start Designing')}
            <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
        <div class="mhero-art" aria-hidden="true"></div>
      </div>

      <div class="msection-head"><h3>${L('أدوات سريعة', 'Quick Tools')}</h3><span class="small-note">${L('كلها شغالة', 'All working')}</span></div>
      <div class="mqt-grid" id="m-quick"></div>

      <div class="msection-head"><h3>${L('قوالب', 'Templates')}</h3><button class="mlink" id="m-see-all">${L('الكل', 'See All')} ›</button></div>
      <div class="mtpl-row" id="m-templates"></div>`;
    this.buildQuickTools();
    this.refreshTemplates();
    host.querySelector('#m-start').addEventListener('click', () => { this.go('editor'); this.ui.openNewDocModal(); });
    host.querySelector('#m-see-all').addEventListener('click', () => this.ui.openSheet('templates'));
    host.querySelector('#m-settings').addEventListener('click', () => this.ui.openSheet('about'));
  }

  // Open the editor panel on a given tab (used by the quick tools).
  mtab(tab) {
    this.activeTab = tab;
    const host = document.getElementById('mobile-editor-panel');
    if (host) host.querySelectorAll('[data-mtab]').forEach((b) => b.classList.toggle('active', b.dataset.mtab === tab));
    this.renderEditorTab();
  }

  buildQuickTools() {
    const host = document.getElementById('m-quick');
    if (!host) return;
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    const items = [
      { icon: 'photo', label: L('محرر صور', 'Photo Editor'), run: () => { this.go('editor'); this.ui.fileInput.click(); } },
      { icon: 'vector', label: L('تصميم متجه', 'Design Vector'), run: () => { this.go('editor'); this.store.setTool('pen'); this.store.addLayer('path'); } },
      // Both of these work now: a 3D scene is a real layer type and the video editor is the timeline.
      { icon: 'cube', label: L('تصميم 3D', '3D Design'), run: () => { this.go('editor'); this.ui.openSheet('scene3d'); } },
      { icon: 'video', label: L('محرر فيديو', 'Video Editor'), run: () => { this.go('editor'); this.mtab('timeline'); } },
      { icon: 'ai', label: L('أدوات AI', 'AI Tools'), run: () => this.go('ai') },
      { icon: 'filters', label: L('فلاتر', 'Filters'), run: () => { this.go('editor'); this.ui.openSheet('filters'); } },
      { icon: 'text', label: L('نص', 'Text'), run: () => { this.go('editor'); this.store.setTool('text'); this.store.addLayer('text'); } },
      { icon: 'more', label: L('المزيد', 'More'), run: () => this.ui.openSheet('menu') }
    ];
    host.innerHTML = items.map((it, i) => `
      <button class="mqt" data-mqt="${i}" ${it.soon ? 'disabled' : ''}>
        <span class="mqt-ico"><svg viewBox="0 0 24 24">${QT_ICONS[it.icon]}</svg></span>
        <span class="mqt-lbl">${esc(it.label)}</span>
        ${it.soon ? '<span class="mqt-soon">قريبًا</span>' : ''}
      </button>`).join('');
    host.querySelectorAll('[data-mqt]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = items[Number(b.dataset.mqt)];
        if (it && it.run) it.run();
      });
    });
  }

  // real template previews rendered from the actual template documents
  refreshTemplates() {
    const host = document.getElementById('m-templates');
    if (!host) return;
    const ar = getLang() === 'ar';
    host.innerHTML = TEMPLATES.map((tpl) => `
      <button class="mtpl" data-mtpl="${tpl.id}">
        <img class="mtpl-img" data-thumb="${tpl.id}" alt="${esc(ar ? tpl.ar : tpl.en)}">
        <span class="mtpl-name">${esc(ar ? tpl.ar : tpl.en)}</span>
      </button>`).join('');
    host.querySelectorAll('[data-mtpl]').forEach((b) => {
      b.addEventListener('click', () => this.loadTemplate(b.dataset.mtpl));
    });
    // draw the previews once the fonts are ready so Arabic shapes correctly
    const paint = () => {
      for (const tpl of TEMPLATES) {
        const img = host.querySelector(`[data-thumb="${tpl.id}"]`);
        if (!img) continue;
        img.src = this.templateThumb(tpl);
      }
    };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint).catch(paint);
    else paint();
  }

  templateThumb(tpl) {
    if (this.templateThumbs.has(tpl.id)) return this.templateThumbs.get(tpl.id);
    const doc = buildFromTemplate(tpl);
    const w = 220;
    const h = Math.round((doc.height / doc.width) * w);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const s = Math.min(w / doc.width, h / doc.height);
    renderDocument(doc, ctx, { scale: s });
    const url = c.toDataURL('image/png');
    this.templateThumbs.set(tpl.id, url);
    return url;
  }

  loadTemplate(id) {
    const tpl = TEMPLATES.find((x) => x.id === id);
    if (!tpl) return;
    const doc = buildFromTemplate(tpl);
    this.store.setDocument(doc);
    this.store.autosave.schedule(this.store.doc);
    this.ui.els.docName.value = doc.name;
    this.view.setDocument(doc);
    this.go('editor');
    this.ui.toast('templatesLoaded');
  }

  // ---------- AI screen ----------
  buildAI() {
    const host = document.getElementById('ai-screen-body');
    if (!host) return;
    const ar = getLang() === 'ar';
    host.innerHTML = `
      <div class="mai-head">
        <span class="ai-badge">AI</span>
        <span class="mai-title">${ar ? 'مساعد الذكاء الاصطناعي' : 'AI Assistant'}</span>
        <span class="soon-pill">${ar ? 'قريبًا' : 'soon'}</span>
      </div>
      <div class="mai-chat">
        <div class="mai-row user">
          <div class="mai-bubble">${ar ? 'مثال: خلي الصورة سينمائية بإضاءة أهدى' : 'Example: make this photo cinematic with softer light'}</div>
        </div>
        <div class="mai-row bot">
          <div class="mai-avatar">P</div>
          <div class="mai-bubble muted">
            ${ar
              ? 'المساعد لسه مش متوصّل بموديل، فمش هيرد ولا هيعدّل حاجة. لما يتوصّل، هنا هيظهر ملخص التعديلات مع أزرار Apply وRegenerate.'
              : 'No model is connected yet, so the assistant will not reply or change anything. Once it is, edits will show here with Apply and Regenerate.'}
          </div>
        </div>
      </div>
      <div class="mai-actions">
        <button class="mai-btn primary" id="mai-apply" disabled>${ar ? 'تطبيق' : 'Apply'}</button>
        <button class="mai-btn" id="mai-regen" disabled>${ar ? 'توليد تاني' : 'Regenerate'}</button>
      </div>
      <div class="mai-input">
        <input id="mai-field" type="text" placeholder="${ar ? 'اسأل عن أي حاجة…' : 'Ask anything…'}" disabled>
        <button class="mai-send" id="mai-send" disabled>➤</button>
      </div>`;
  }

  // ---------- projects ----------
  async renderProjects() {
    const host = document.getElementById('projects-body');
    if (!host) return;
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    host.innerHTML = `<div class="msection-head"><h3>${t('projects')}</h3><button class="mlink" id="mproj-all-head">${L('إدارة', 'Manage')} ›</button></div><div id="mproj-list"><p class="small-note">…</p></div>`;
    let items = [];
    try { items = await this.store.listProjects(); } catch { items = []; }
    const list = host.querySelector('#mproj-list');
    if (!items.length) {
      // An empty list with no action is a dead end: offer the two things a person can do here.
      list.innerHTML = `<p class="small-note">${t('noProjects')}</p>
        <div class="row wrap" style="gap:6px;margin-top:8px">
          <button class="btn primary" id="mproj-new">${L('تصميم جديد', 'New design')}</button>
          <button class="btn" id="mproj-all">${L('إدارة المشاريع', 'Manage projects')}</button>
        </div>`;
      list.querySelector('#mproj-new')?.addEventListener('click', () => { this.go('editor'); this.ui.openNewDocModal(); });
      list.querySelector('#mproj-all')?.addEventListener('click', () => this.ui.openSheet('projects'));
      return;
    }
    host.querySelector('#mproj-all-head')?.addEventListener('click', () => this.ui.openSheet('projects'));
    list.innerHTML = items.slice(0, 12).map((p) => `
      <button class="mproj" data-open="${p.id}">
        <span class="mproj-name">${esc(p.name || 'Untitled')}</span>
        <span class="mproj-meta">${dims(p.width, p.height)}</span>
      </button>`).join('');
    list.querySelectorAll('[data-open]').forEach((b) => {
      b.addEventListener('click', async () => {
        const ok = await this.ui.openProject(b.dataset.open);
        if (ok !== false) this.go('editor');
      });
    });
  }

  // ---------- bottom nav ----------
  buildNav() {
    const nav = document.getElementById('mobile-nav');
    if (!nav) return;
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    nav.innerHTML = `
      <button class="mnav" data-nav="home"><svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg><span>${L('الرئيسية', 'Home')}</span></button>
      <button class="mnav" data-nav="projects"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span>${L('مشاريعي', 'Projects')}</span></button>
      <button class="mnav-fab" id="mnav-new" title="${L('تصميم جديد', 'New design')}">+</button>
      <button class="mnav" data-nav="discover"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15 9l-2 5-4 2 2-5z"/></svg><span>${L('استكشاف', 'Discover')}</span></button>
      <button class="mnav" data-nav="profile"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg><span>${L('حسابي', 'Profile')}</span></button>`;
    nav.querySelectorAll('[data-nav]').forEach((b) => {
      b.addEventListener('click', () => {
        const target = b.dataset.nav;
        if (target === 'discover') { this.ui.openSheet('templates'); return; }
        if (target === 'profile') { this.ui.openSheet('about'); return; }
        this.go(target);
      });
    });
    nav.querySelector('#mnav-new').addEventListener('click', () => { this.go('editor'); this.ui.openNewDocModal(); });
  }

  // ---------- editor chrome ----------
  buildEditorBar() {
    const bar = document.getElementById('mobile-editor-bar');
    if (!bar) return;
    // Undo/redo go straight to the store: the editor bar must work the moment it is on screen, without
    // waiting for Shell (which now loads after the core).
    const wire = (id, fn) => { const el = bar.querySelector(id); if (el) el.addEventListener('click', fn); };
    wire('#me-close', () => this.go('home'));
    wire('#me-undo', () => { if (!this.store.undo()) this.ui.toast('nothingToUndo'); });
    wire('#me-redo', () => { if (!this.store.redo()) this.ui.toast('nothingToRedo'); });
    wire('#me-layers', () => this.ui.openSheet('layers'));
    wire('#me-export', () => this.ui.openSheet('export'));
    wire('#me-ai', () => this.go('ai'));
  }

  // Contextual chips on the phone too — same rules as the desktop strip.
  renderSuggestions() {
    const host = document.getElementById('m-suggest');
    if (!host || !this.store.doc) return;
    const items = suggestionsFor(this.store).slice(0, 3);
    if (!items.length) { host.innerHTML = ''; host.hidden = true; return; }
    host.hidden = false;
    host.innerHTML = items.map((it, i) => `<button class="m-sg" data-msg="${i}">${esc(it.label)}</button>`).join('');
    host.querySelectorAll('[data-msg]').forEach((b) => b.addEventListener('click', () => {
      const it = items[Number(b.dataset.msg)];
      if (!it) return;
      it.run();
      this.renderSuggestions();
      this.renderEditorTab();
    }));
  }

  buildEditorTabs() {
    const host = document.getElementById('mobile-editor-panel');
    if (!host) return;
    // the tool options bar lives in this panel; keep it across re-renders
    const optionsBar = document.getElementById('options-bar');
    if (optionsBar && optionsBar.parentElement === host) optionsBar.remove();
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    host.innerHTML = `
      <div class="m-suggest" id="m-suggest"></div>
      <div class="mep-tabs">
        <button class="mep-tab active" data-mtab="adjust">${L('تعديل', 'Adjust')}</button>
        <button class="mep-tab" data-mtab="filters">${L('فلاتر', 'Filters')}</button>
        <button class="mep-tab" data-mtab="effects">${L('تأثيرات', 'Effects')}</button>
        <button class="mep-tab" data-mtab="gradients">${L('تدرجات', 'Gradients')}</button>
        <button class="mep-tab" data-mtab="timeline">${L('خط زمني', 'Timeline')}</button>
        <button class="mep-tab" data-mtab="layers">${L('طبقات', 'Layers')}</button>
      </div>
      <div class="mep-body" id="mep-body"></div>
      <div class="mep-actions">
        <button class="mep-act" id="mea-crop"><svg viewBox="0 0 24 24"><path d="M6 2v16h16"/><path d="M2 6h16v16"/></svg><span>${L('قص', 'Crop')}</span></button>
        <button class="mep-act" id="mea-rotate"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/></svg><span>${L('تدوير', 'Rotate')}</span></button>
        <button class="mep-act" id="mea-flip"><svg viewBox="0 0 24 24"><path d="M12 3v18"/><path d="M8 7L4 12l4 5z"/><path d="M16 7l4 5-4 5z"/></svg><span>${L('قلب', 'Flip')}</span></button>
        <button class="mep-act" id="mea-more"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg><span>${L('المزيد', 'More')}</span></button>
      </div>`;
    // Only on a phone does the options bar belong inside this panel. On desktop the panel is
    // display:none, so moving the bar into it made every brush setting unreachable (found while
    // adding the brush-head picker, req. 101) — the bar goes back to the centre column instead.
    const mobileNow = window.matchMedia('(max-width: 760px)').matches;
    if (optionsBar && mobileNow) host.insertBefore(optionsBar, host.firstChild);
    else if (optionsBar && optionsBar.parentElement === host) {
      const center = document.querySelector('.center');
      if (center) center.insertBefore(optionsBar, host);
    }
    this.renderSuggestions();
    host.querySelectorAll('[data-mtab]').forEach((b) => {
      b.addEventListener('click', () => {
        host.querySelectorAll('.mep-tab').forEach((x) => x.classList.toggle('active', x === b));
        this.activeTab = b.dataset.mtab;
        this.renderEditorTab();
      });
    });
    host.querySelector('#mea-crop').addEventListener('click', () => {
      const r = this.store.cropToSelection();
      this.ui.toast(r.ok ? 'cropped' : (r.reason || 'noSelectionCrop'));
      if (r.ok) this.view.setDocument(this.store.doc);
    });
    host.querySelector('#mea-rotate').addEventListener('click', () => {
      const r = this.store.rotateCanvas('cw');
      if (r.ok) this.view.setDocument(this.store.doc);
      this.ui.toast(r.ok ? 'canvasRotated' : (r.reason || 'noDoc'));
    });
    host.querySelector('#mea-flip').addEventListener('click', () => {
      this.store.flipCanvas('h');
      this.view.setDocument(this.store.doc);
    });
    host.querySelector('#mea-more').addEventListener('click', () => this.ui.openSheet('menu'));
    this.activeTab = this.activeTab || 'adjust';
    this.renderEditorTab();
  }

  renderEditorTab() {
    const body = document.getElementById('mep-body');
    if (!body) return;
    // The timeline needs more room than a slider row: give the panel extra height only for that tab,
    // so its buttons are on screen without the user discovering that the body scrolls.
    const panel = document.getElementById('mobile-editor-panel');
    if (panel) {
      panel.classList.toggle('mep-tall', this.activeTab === 'timeline');
      // The filters tab holds eleven chips: the panel grows to fit two rows of them instead of making
      // the user scroll a short body to find the newest effects. Capped so the canvas keeps room.
      panel.classList.toggle('mep-filters', this.activeTab === 'filters');
    }
    if (!this.store.doc) { body.innerHTML = ''; return; }
    const layer = this.store.active;
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    // The timeline is about the document, not the selected layer: it must open even with nothing selected.
    if (!layer && this.activeTab !== 'timeline') { body.innerHTML = `<p class="small-note">${t('noLayer')}</p>`; return; }
    if (this.activeTab === 'adjust') {
      const a = layer.adjust || {};
      const rows = [
        ['brightness', L('السطوع', 'Brightness'), Math.round(a.brightness || 0), -100, 100],
        ['contrast', L('التباين', 'Contrast'), Math.round(a.contrast || 0), -100, 100],
        ['saturation', L('التشبع', 'Saturation'), Math.round(a.saturation || 0), -100, 100],
        ['hue', L('درجة اللون', 'Hue'), Math.round(a.hue || 0), -180, 180]
      ];
      body.innerHTML = rows.map(([key, label, val, min, max]) => `
        <div class="madjust">
          <span class="madjust-lbl">${label}</span>
          <input type="range" class="madjust-range" data-adj="${key}" min="${min}" max="${max}" value="${val}" aria-label="${label}">
          <input type="number" class="madjust-num" data-adjnum="${key}" value="${val}" aria-label="${label}">
        </div>`).join('');
      body.querySelectorAll('[data-adj]').forEach((sl) => {
        sl.addEventListener('input', () => {
          const key = sl.dataset.adj;
          this.store.setAdjust({ [key]: Number(sl.value) });
          const num = body.querySelector(`[data-adjnum="${key}"]`);
          if (num) num.value = sl.value;
        });
      });
      body.querySelectorAll('[data-adjnum]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const key = inp.dataset.adjnum;
          this.store.setAdjust({ [key]: Number(inp.value) });
          const sl = body.querySelector(`[data-adj="${key}"]`);
          if (sl) sl.value = inp.value;
        });
      });
      // Position and size as numbers: resizing a shape by dragging handles on a 30% zoom canvas is
      // not something a phone can do. These write the layer, and the panel re-renders after every
      // document change, so a drag shows up here too.
      const box = [
        ['x', L('س', 'X')], ['y', L('ص', 'Y')], ['w', L('عرض', 'W')], ['h', L('ارتفاع', 'H')]
      ];
      const boxHtml = `<div class="mrow-box">${box.map(([k, label]) => `
        <label class="mnum"><span>${label}</span>
          <input type="number" inputmode="numeric" data-box="${k}" value="${Math.round(Number(layer[k]) || 0)}" aria-label="${label}">
        </label>`).join('')}<span class="mnum-unit">px</span></div>`;
      body.insertAdjacentHTML('afterbegin', boxHtml);
      body.querySelectorAll('[data-box]').forEach((inp) => {
        inp.addEventListener('change', () => {
          const key = inp.dataset.box;
          const v = Math.max(key === 'w' || key === 'h' ? 1 : -99999, Number(inp.value) || 0);
          this.store.updateLayer(layer.id, { [key]: Math.round(v) }, { label: 'layer-box', coalesce: false });
        });
      });
      return;
    }
    if (this.activeTab === 'filters') {
      // The row is built from the engine's own key list, so a filter added to the panel can never be
      // missing from the phone: the two used to drift, and the newest effects were reachable only
      // from «كل الفلاتر».
      const FLT_LABEL = {
        blur: t('blur'), sharpen: t('sharpen'), glow: t('glow'), noise: t('noise'), vignette: t('vignette'),
        motion: t('motionBlur'), gradMap: t('gradMap'), denoise: t('denoise'), clarity: t('clarity'),
        chroma: L('انحراف لوني', 'Chromatic'), disp: L('تشويه موجي', 'Displacement')
      };
      body.innerHTML = `<div class="row wrap">${FILTER_KEYS
        .map((k) => `<button class="chip" data-flt="${k}">${esc(FLT_LABEL[k] || k)}</button>`).join('')}</div>
        <div class="row"><button class="chip" id="mep-open-filters">${L('كل الفلاتر', 'All filters')}</button></div>`;
      body.querySelectorAll('[data-flt]').forEach((b) => b.addEventListener('click', () => {
        const key = b.dataset.flt;
        const cur = layer.filters?.[key] || 0;
        this.store.setFilters({ [key]: cur > 0 ? 0 : 40 });
        b.classList.toggle('on', !(cur > 0));
      }));
      body.querySelector('#mep-open-filters').addEventListener('click', () => this.ui.openSheet('filters'));
      return;
    }
    if (this.activeTab === 'effects') {
      const fx = layer.effects || {};
      body.innerHTML = `<div class="row wrap">
        <button class="chip ${fx.shadow?.on ? 'on' : ''}" data-fx="shadow">${t('dropShadow')}</button>
        <button class="chip ${fx.stroke?.on ? 'on' : ''}" data-fx="stroke">${t('outline')}</button>
        <button class="chip ${fx.glow?.on ? 'on' : ''}" data-fx="glow">${t('outerGlow')}</button>
        <button class="chip" id="mep-effects-more">${L('كل التأثيرات', 'All effects')}</button>
      </div>`;
      body.querySelectorAll('[data-fx]').forEach((b) => b.addEventListener('click', () => {
        const kind = b.dataset.fx;
        const on = layer.effects?.[kind]?.on === true;
        this.store.setLayerEffect(layer.id, kind, { on: !on });
        b.classList.toggle('on', !on);
      }));
      body.querySelector('#mep-effects-more').addEventListener('click', () => this.ui.openSheet('layers'));
      return;
    }
    if (this.activeTab === 'timeline') {
      const frames = this.store.frames();
      if (!frames.length) this.store.addFrame();
      const active = this.store.activeFrame ?? 0;
      const videoOk = videoSupported();
      body.innerHTML = `
        <div class="mtl-row">
          <button class="chip" id="mtl-video" ${frames.length >= 2 && videoOk ? '' : 'disabled'} title="${L('الفيديو بيتبني من حالات الإطارات المحفوظة — اضغط «حفظ الحالة» الأول لو التصميم اتغير', 'The video is built from the saved frame states — press "Save state" first if the design changed')}">${L('تصدير فيديو', 'Export video')}</button>
          <button class="chip" id="mtl-gif" ${frames.length >= 1 ? '' : 'disabled'}>${L('تصدير GIF', 'Export GIF')}</button>
          <button class="chip" id="mtl-mp4" ${frames.length >= 1 ? '' : 'disabled'}>${L('تصدير MP4', 'Export MP4')}</button>
          <select class="mtl-sel" id="mtl-vres" title="${L('دقة الفيديو — الافتراضي بمقاس المستند', 'Video resolution — defaults to the document size')}">
            <option value="0.5">${L('نص المقاس', 'Half size')}</option>
            <option value="0.75">75%</option>
            <option value="1" selected>${L('بمقاس المستند', 'Document size')}</option>
          </select>
          <label class="mtl-dur">${L('مدة', 'Duration')}
            <input type="number" id="mtl-dur" min="50" max="5000" step="50" value="${frames[active]?.duration || 200}" /> ms
          </label>
          <select class="mtl-sel" id="mtl-trans">
            <option value="none">${L('قطع', 'Cut')}</option>
            <option value="fade">${L('تلاشي', 'Fade')}</option>
            <option value="slide">${L('سحب', 'Slide')}</option>
            <option value="wipe">${L('مسح', 'Wipe')}</option>
          </select>
          <label class="mtl-loop"><input type="checkbox" id="mtl-loop" ${this.loopPlayback ? 'checked' : ''} /> ${L('تكرار', 'Loop')}</label>
        </div>
        <div class="mtl-row">
          <button class="chip" id="mtl-save">${L('حفظ الحالة', 'Save state')}</button>
          <button class="chip" id="mtl-key">${L('مفتاح للطبقة', 'Key layer')}</button>
          <select class="mtl-sel" id="mtl-ease" title="${L('منحنى المفتاح', 'Key easing')}">
            ${['linear', 'ease-in', 'ease-out', 'ease-in-out'].map((v) => `<option value="${v}" ${((this.store.active && (this.store.active.keys || []).find((k) => Math.abs((k.t ?? k.time ?? 0) - (this.store.keyTimeMs ?? 0)) < 2)) || {}).ease === v ? 'selected' : ''}>${v === 'linear' ? L('خطي', 'Linear') : v === 'ease-in' ? L('دخول ناعم', 'Ease in') : v === 'ease-out' ? L('خروج ناعم', 'Ease out') : L('ناعم للاتنين', 'Ease both')}</option>`).join('')}
          </select>
          <button class="chip" id="mtl-key-del">${L('امسح المفتاح', 'Delete key')}</button>
          <button class="chip" id="mtl-key-clear">${L('امسح مفاتيحها', 'Clear keys')}</button>
          <button class="chip" id="mtl-audio">${this.store.audioTracks().length ? L('أضف صوت', 'Add audio') : L('صوت', 'Audio')}</button>
          <input type="file" id="mtl-audio-file" accept="audio/*" hidden>
        </div>
        ${this.store.audioTracks().length ? `<div class="mtl-row" id="mtl-audio-list">${this.store.audioTracks().map((tr) => `<span class="chip mtl-track" data-atrack="${tr.id}"><canvas class="mtl-wave" data-mwave="${tr.id}" width="240" height="26" aria-label="${L('موجّة الصوت', 'Audio waveform')}"></canvas><span class="mtl-tname">${tr.name || L('صوت', 'Audio')}</span> <b data-adel="${tr.id}" role="button" aria-label="${L('احذف المسار', 'Remove track')}">×</b></span>`).join('')}</div>` : ''}
        <div class="mtl-row">
          ${this.store.frames().map((f, i) => `<button class="chip ${i === active ? 'on' : ''}" data-mframe="${i}">${i + 1}</button>`).join('')}
          <button class="chip" id="mtl-add">${L('إطار جديد', 'New frame')}</button>
          <button class="chip" id="mtl-dup">${L('تكرار', 'Dup')}</button>
          <button class="chip" id="mtl-del">${L('حذف', 'Delete')}</button>
          <button class="chip" id="mtl-tween">${L('انتقال', 'Tween')}</button>
          <button class="chip" id="mtl-play">${L('تشغيل', 'Play')}</button>
          <button class="chip" id="mtl-preview">${L('معاينة كبيرة', 'Preview')}</button>
        </div>
        <p class="small-note" id="mtl-video-note">${L('الفيديو بيتبني من حالات الإطارات المحفوظة — «حفظ الحالة» بيخزّن اللي قدامك.', 'The video is built from the saved frame states — "Save state" stores what is on screen now.')}</p>
`;
      body.querySelectorAll('[data-mframe]').forEach((b) => b.addEventListener('click', () => {
        this.store.applyFrame(Number(b.dataset.mframe));
        this.renderEditorTab();
      }));
      body.querySelector('#mtl-add').addEventListener('click', () => {
        this.store.saveCurrentFrame();
        this.store.addFrame();
        this.renderEditorTab();
      });
      body.querySelector('#mtl-dup').addEventListener('click', () => {
        const r = this.store.duplicateFrame(this.store.activeFrame ?? 0);
        this.ui.toast(r.ok ? 'frameDuplicated' : (r.reason || 'noFrame'));
        this.renderEditorTab();
      });
      body.querySelector('#mtl-del').addEventListener('click', () => {
        const r = this.store.deleteFrame(this.store.activeFrame ?? 0);
        this.ui.toast(r.ok ? 'frameDeleted' : (r.reason || 'noFrame'));
        this.renderEditorTab();
      });
      body.querySelector('#mtl-tween').addEventListener('click', () => {
        const total = this.store.frames().length;
        if (total < 2) { this.ui.toast('needTwoFrames'); return; }
        const r = this.store.tweenFrames(0, total - 1, 3, 'linear');
        this.ui.toast(r.ok ? 'framesTweened' : (r.reason || 'noFrame'));
        this.renderEditorTab();
      });
      const durInput = body.querySelector('#mtl-dur');
      if (durInput) durInput.addEventListener('change', () => {
        const r = this.store.setFrameDuration(this.store.activeFrame ?? 0, durInput.value);
        if (r.ok) durInput.value = r.duration;
      });
      // Keyframes are the point of motion graphics, and they were desktop-only.
      const saveBtn = body.querySelector('#mtl-save');
      if (saveBtn) saveBtn.addEventListener('click', () => {
        const r = this.store.saveCurrentFrame();
        this.ui.toast(r.ok ? 'frameSaved' : (r.reason || 'noFrame'));
      });
      const easeSel = body.querySelector('#mtl-ease');
      if (easeSel) {
        // The value comes from the key at the playhead; when there is no key there yet, keep showing
        // what the person last picked instead of jumping back to "linear".
        const keyHere = (this.store.active && (this.store.active.keys || []).find((k) => Math.abs((k.t ?? k.time ?? 0) - (this.store.keyTimeMs ?? 0)) < 2));
        easeSel.value = (keyHere && keyHere.ease) || this.lastEase || 'linear';
        easeSel.addEventListener('change', () => { this.lastEase = easeSel.value; });
      }
      const keyBtn = body.querySelector('#mtl-key');
      if (keyBtn) keyBtn.addEventListener('click', () => {
        const ease = (easeSel && easeSel.value) || 'linear';
        const r = this.store.addLayerKey(null, null, ease, null);
        if (!r.ok) {
          this.ui.toast(r.reason === 'locked' ? L('الطبقة مقفولة', 'That layer is locked') : L('اختار طبقة الأول', 'Select a layer first'));
          return;
        }
        this.ui.toast(`${L('مفتاح عند', 'Key at')} ${(r.time / 1000).toFixed(2)}s`, true);
      });
      // Changing the curve must reach the document, not just the select: the video is exported from
      // the keys in the document, so a curve that lives only in the panel changes nothing.
      if (easeSel) easeSel.addEventListener('change', () => {
        const r = this.store.addLayerKey(null, null, easeSel.value, null);
        if (!r.ok) { this.ui.toast(r.reason === 'locked' ? L('الطبقة مقفولة', 'That layer is locked') : L('اعمل مفتاح الأول', 'Add a key first')); return; }
        this.ui.toast(L(`المنحنى اتسجل على المفتاح: ${easeSel.options[easeSel.selectedIndex].text}`, `Curve saved on the key: ${easeSel.options[easeSel.selectedIndex].text}`), true);
      });
      const keyDel = body.querySelector('#mtl-key-del');
      if (keyDel) keyDel.addEventListener('click', () => {
        const r = this.store.removeLayerKey();
        this.ui.toast(r.ok ? L('المفتاح اتمسح', 'Key deleted') : L('مفيش مفتاح في اللحظة دي', 'No key at this moment'));
      });
      const keyClear = body.querySelector('#mtl-key-clear');
      if (keyClear) keyClear.addEventListener('click', () => {
        const r = this.store.clearLayerKeys();
        const n = r && r.removed != null ? r.removed : null;
        this.ui.toast(n ? L(`اتمسح ${n} مفتاح`, `${n} keys cleared`) : L('مفيش مفاتيح على الطبقة دي', 'This layer has no keys'), true);
      });
      const audioBtn = body.querySelector('#mtl-audio');
      const audioFile = body.querySelector('#mtl-audio-file');
      if (audioBtn && audioFile) {
        audioBtn.addEventListener('click', () => audioFile.click());
        audioFile.addEventListener('change', () => {
          const file = audioFile.files && audioFile.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = async () => {
            const src = String(reader.result || '');
            let duration = 0;
            try {
              const AC = window.AudioContext || window.webkitAudioContext;
              const ctx = new AC();
              const buf = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
              duration = Math.round(buf.duration * 1000);
              ctx.close();
            } catch { duration = 0; }
            const r = this.store.audioTracks().length
              ? this.store.addAudioTrack({ src, name: file.name, type: file.type, duration })
              : this.store.setAudio({ src, name: file.name, type: file.type, duration });
            if (!r || r.ok === false) { this.ui.toast(r && r.reason ? r.reason : L('الملف مش صوت', 'That file is not audio')); return; }
            this.ui.toast('audioSet');
            this.renderEditorTab();
          };
          reader.readAsDataURL(file);
        });
      }
      body.querySelectorAll('[data-mwave]').forEach((cv) => {
        const track = this.store.audioTracks().find((t) => t.id === cv.getAttribute('data-mwave'));
        if (track) drawPhoneWave(cv, track);
      });
      body.querySelectorAll('[data-adel]').forEach((b) => b.addEventListener('click', () => {
        this.store.removeAudioTrack(b.dataset.adel);
        this.renderEditorTab();
      }));
      const mp4Btn = body.querySelector('#mtl-mp4');
      if (mp4Btn && !mp4Btn.disabled) mp4Btn.addEventListener('click', async () => {
        const label = mp4Btn.textContent;
        mp4Btn.disabled = true;
        mp4Btn.textContent = L('بيتصدّر…', 'Exporting…');
        const note = body.querySelector('#mtl-note') || (() => {
          const el = document.createElement('p');
          el.className = 'small-note';
          el.id = 'mtl-note';
          body.appendChild(el);
          return el;
        })();
        note.textContent = L('أول مرة هينزّل محرك الفيديو (~٣٥ ميجا) مرة واحدة بس…', 'The first run downloads the video engine (~35 MB), once only…');
        try {
          const { runQueued } = await import('../engines/task-queue.js');
          const { exportFramesMp4 } = await import('../engines/mp4-engine.js');
          const r = await runQueued({ kind: 'export', label: L('تصدير MP4', 'MP4 export'), run: () => exportFramesMp4(this.store, {
            scale: Number(body.querySelector('#mtl-vres')?.value) || 1,
            onStatus: (state, info) => {
              if (state === 'downloading' && info && info.pct != null) {
                note.textContent = L(`بينزّل محرك الفيديو — ${Math.round(info.pct * 100)}% · مرة واحدة بس`, `Downloading the video engine — ${Math.round(info.pct * 100)}% · once only`);
              } else if (state === 'cached') { note.textContent = L('محرك الفيديو محفوظ من المرة اللي فاتت — بيترمّز على طول…', 'Video engine cached from last time — encoding straight away…'); }
              else if (state === 'starting') { note.textContent = L('بيجهّز محرك الفيديو…', 'Starting the video engine…'); }
              else if (state === 'encoding') { note.textContent = L('بيترمّز MP4…', 'Encoding MP4…'); }
            },
            onProgress: (done, total) => { if (total) note.textContent = `${Math.min(100, Math.round((done / total) * 100))}% · ${done}/${total}`; }
          }) });
          if (r.ok) {
            downloadBlob(r.blob, `${(this.store.doc.name || 'pixexls').replace(/[^\w\u0600-\u06FF-]+/g, '-')}.mp4`);
            note.textContent = `${(r.bytes / 1024).toFixed(0)} KB · ${dims(r.width, r.height)} · MP4`;
            this.ui.toast('mp4Exported');
          } else {
            note.textContent = r.reason === 'emptyRender'
              ? L('التصدير طلع فاضي — الإطارات مرسومتش', 'The export came out empty — the frames were not drawn')
              : L(`التصدير فشل${r.message ? ': ' + r.message : (r.reason ? ': ' + r.reason : '')}`,
                  `Export failed${r.message ? ': ' + r.message : (r.reason ? ': ' + r.reason : '')}`);
          }
        } catch (err) {
          note.textContent = String((err && err.message) || err);
        } finally {
          mp4Btn.textContent = label;
          mp4Btn.disabled = false;
        }
      });
      const gifBtn = body.querySelector('#mtl-gif');
      if (gifBtn && !gifBtn.disabled) gifBtn.addEventListener('click', async () => {
        gifBtn.disabled = true;
        const label = gifBtn.textContent;
        gifBtn.textContent = L('بيكتب GIF…', 'Writing GIF…');
        try {
          const { exportFramesGif } = await import('../engines/gif-engine.js');
          const r = await exportFramesGif(this.store, { scale: Number(body.querySelector('#mtl-vres')?.value) || 1 });
          if (r.ok) {
            downloadBlob(r.blob, `${(this.store.doc.name || 'pixexls').replace(/[^\w\u0600-\u06FF-]+/g, '-')}.gif`);
            this.ui.toast('gifExported');
          } else {
            this.ui.toast(r.reason || 'needTwoFrames');
          }
        } catch (err) {
          this.ui.toast(String((err && err.message) || err));
        } finally {
          gifBtn.textContent = label;
          gifBtn.disabled = false;
        }
      });
      const videoBtn = body.querySelector('#mtl-video');
      if (videoBtn && !videoBtn.disabled) videoBtn.addEventListener('click', async () => {
        videoBtn.disabled = true;
        const label = videoBtn.textContent;
        videoBtn.textContent = L('بيسجّل…', 'Recording…');
        const r = await exportFramesVideo(this.store, {
          scale: Number(body.querySelector('#mtl-vres')?.value) || 1,
          transition: body.querySelector('#mtl-trans')?.value || 'none',
          steps: 3,
          perFrame: true
        });
        if (r.ok) {
          downloadBlob(r.blob, `${(this.store.doc.name || 'pixexls').replace(/[^\w\u0600-\u06FF-]+/g, '-')}.webm`);
          this.ui.toast('videoExported');
        } else {
          this.ui.toast(r.reason || 'needTwoFrames');
        }
        videoBtn.textContent = label;
        videoBtn.disabled = false;
      });
      const prevBtn = body.querySelector('#mtl-preview');
      if (prevBtn) prevBtn.addEventListener('click', async () => {
        const { openPreview } = await import('./preview.js');
        openPreview(this.store);
      });
      const loopBox = body.querySelector('#mtl-loop');
      if (loopBox) loopBox.addEventListener('change', () => { this.loopPlayback = loopBox.checked; });
      const playBtn = body.querySelector('#mtl-play');
      playBtn.addEventListener('click', () => {
        if (this.mobileTimer) {
          clearInterval(this.mobileTimer);
          this.mobileTimer = null;
          playBtn.textContent = L('تشغيل', 'Play');
          return;
        }
        const total = this.store.frames().length;
        if (total < 2) { this.ui.toast('needTwoFrames'); return; }
        let i = 0;
        playBtn.textContent = L('إيقاف', 'Stop');
        this.mobileTimer = setInterval(() => {
          this.store.applyFrame(i % total);
          i += 1;
          if (!this.loopPlayback && i >= total * 2) {
            clearInterval(this.mobileTimer);
            this.mobileTimer = null;
            playBtn.textContent = L('تشغيل', 'Play');
          }
        }, 450);
      });
      return;
    }
    if (this.activeTab === 'gradients') {
      const target = gradientTarget(this.store);
      const name = target.kind === 'background' ? L('خلفية المستند', 'Document background') : (target.name || L('العنصر', 'Layer'));
      body.innerHTML = `
        <div class="mgrad-grid">
          ${GRADIENTS.map((g) => `<button class="mgrad-sw" data-mgrad="${g.id}" style="background:${gradientCss(g)}"></button>`).join('')}
        </div>
        <div class="mgrad-foot">
          <span class="mgrad-target">${L('هيتطبّق على:', 'Applies to:')} <b>${esc(name)}</b></span>
          <button class="chip" id="mgrad-clear" ${target.has ? '' : 'disabled'}>${L('بدون تدرج', 'No gradient')}</button>
        </div>`;
      body.querySelectorAll('[data-mgrad]').forEach((b) => {
        b.addEventListener('click', () => {
          const g = GRADIENTS.find((x) => x.id === b.dataset.mgrad);
          if (!g) return;
          applyGradient(this.store, g);
          this.ui.toast('lookApplied');
          this.renderEditorTab();
        });
      });
      const clear = body.querySelector('#mgrad-clear');
      if (clear) clear.addEventListener('click', () => {
        clearGradient(this.store);
        this.renderEditorTab();
      });
      return;
    }
    body.innerHTML = `<div class="row wrap">
      <button class="chip" id="mep-open-layers">${L('لوحة الطبقات الكاملة', 'Full layers panel')}</button>
      <button class="chip" id="mep-add-layer">${L('طبقة جديدة', 'New layer')}</button>
      <button class="chip" id="mep-add-text">${L('نص', 'Text')}</button>
    </div>`;
    body.querySelector('#mep-open-layers').addEventListener('click', () => this.ui.openSheet('layers'));
    body.querySelector('#mep-add-layer').addEventListener('click', () => this.store.addLayer('raster'));
    body.querySelector('#mep-add-text').addEventListener('click', () => this.store.addLayer('text'));
  }

  syncEditorTabs() {
    if (!this.store.doc) return;
    if (this.screen === 'editor' && this.activeTab) this.renderEditorTab();
  }
}

// A compact waveform for the phone: same idea as the desktop one, sized for a chip row.
const phoneWaveCache = new Map();
async function drawPhoneWave(canvas, audio) {
  if (!canvas || !audio || !audio.src) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  let peaks = phoneWaveCache.get(audio.src);
  if (!peaks) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ac = new AC();
      const buf = await ac.decodeAudioData(await (await fetch(audio.src)).arrayBuffer());
      const data = buf.getChannelData(0);
      const bars = 120;
      const step = Math.max(1, Math.floor(data.length / bars));
      peaks = new Float32Array(bars);
      for (let i = 0; i < bars; i++) {
        let max = 0;
        for (let j = 0; j < step; j++) {
          const v = Math.abs(data[i * step + j] || 0);
          if (v > max) max = v;
        }
        peaks[i] = max;
      }
      ac.close();
      phoneWaveCache.set(audio.src, peaks);
    } catch { return; }
  }
  for (let i = 0; i < peaks.length; i++) {
    const x = (i / peaks.length) * w;
    const amp = Math.max(1, peaks[i] * (h / 2) * 0.95);
    ctx.fillStyle = 'rgba(150,120,255,.9)';
    ctx.fillRect(x, h / 2 - amp, Math.max(1, w / peaks.length - 0.6), amp * 2);
  }
}
