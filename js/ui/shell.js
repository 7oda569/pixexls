// Shell — the desktop workspace chrome from the mockup: menu bar, tool strip,
// docked panels (layers / properties / colour), quick tools, status bar.
// Everything here calls real actions; anything not built yet is disabled and
// labelled «قريبًا» so no button ever looks alive while doing nothing.
import { dims } from '../core/dims.js';
import { t, getLang, onLangChange } from '../core/i18n.js';
import { layersSheet } from './sheets/layers-sheet.js';
import { esc } from './ui-kit.js';
import { noteKey } from '../core/key-log.js';
import { renderDocument } from '../engines/render-engine.js';
import { LOOKS } from '../engines/looks.js';
import { GRADIENTS, gradientCss, gradientTarget, applyGradient, clearGradient } from './gradient-presets.js';
import { flatten, canvasToBlob, downloadBlob } from '../engines/export-engine.js';
import { recordCommand, recentLabels } from '../engines/command-log.js';
import { notify } from '../engines/notify-engine.js';
import { validateDocument } from '../engines/document-engine.js';
import { exportFramesGif } from '../engines/gif-engine.js';
import { openPreview, mountPreviewButton } from './preview.js';
import { mountTaskPill, runQueued } from '../engines/task-queue.js';
import { startNetWatch, mountNetPill, isOnline, retryOnReconnect } from '../engines/net-state.js';
import { mountDocTabs } from './doc-tabs.js';
import { loadLayout, saveLayout, resetLayout } from './layout-state.js';

// Panels that live in the desktop dock (req. 146). Order is the tab order in index.html.
const DOCK_SIDES = ['layers', 'adjust', 'text', 'channels', 'paths'];
import { installErrorBoundary, installUpdateWatcher, showUpdate, applyUpdate } from '../engines/app-health.js';
import { exportFramesVideo, videoSupported } from '../engines/video-engine.js';
import { matchAction } from '../core/shortcuts.js';

// Decoded audio is expensive, so the peaks are computed once per file and cached.
const waveCache = new Map();

async function drawWaveform(canvas, audio) {
  if (!canvas || !audio || !audio.src) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  let peaks = waveCache.get(audio.src);
  if (!peaks) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ac = new AC();
      const buf = await ac.decodeAudioData(await (await fetch(audio.src)).arrayBuffer());
      const data = buf.getChannelData(0);
      const bars = 320;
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
      waveCache.set(audio.src, peaks);
    } catch { return; }
  }
  const total = audio.duration || 1;
  const t0 = (audio.trimStart || 0) / total;
  const t1 = audio.trimEnd == null ? 1 : Math.min(1, audio.trimEnd / total);
  const fadeIn = (audio.fadeIn || 0) / total;
  const fadeOut = (audio.fadeOut || 0) / total;
  for (let i = 0; i < peaks.length; i++) {
    const x = (i / peaks.length) * w;
    const inside = i / peaks.length >= t0 && i / peaks.length <= t1;
    const amp = peaks[i] * (h / 2) * 0.95;
    ctx.fillStyle = inside ? 'rgba(150,120,255,.95)' : 'rgba(150,120,255,.25)';
    ctx.fillRect(x, h / 2 - amp, Math.max(1, w / peaks.length - 0.5), amp * 2 || 1);
  }
  // the trimmed-out head and tail
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, t0 * w, h);
  ctx.fillRect(t1 * w, 0, w - t1 * w, h);
  // fade ramps
  ctx.strokeStyle = 'rgba(255,255,255,.55)';
  ctx.lineWidth = 1.5;
  if (fadeIn > 0) {
    ctx.beginPath();
    ctx.moveTo(t0 * w, h);
    ctx.lineTo((t0 + fadeIn) * w, 2);
    ctx.stroke();
  }
  if (fadeOut > 0) {
    ctx.beginPath();
    ctx.moveTo((t1 - fadeOut) * w, 2);
    ctx.lineTo(t1 * w, h);
    ctx.stroke();
  }
}

import { readPalette, addSwatch, removeSwatch, clearPalette, designColors, readRecent, pushRecent } from '../engines/palette.js';
import { matchesQuery, normaliseArabic } from '../engines/user-guide.js';
import { isBeginner, showsSheet, showsTool } from '../engines/usage-mode.js';
import { SHEET_COMMANDS, TOOL_COMMANDS, MENU_SYNONYMS, sheetIsAdvanced } from '../engines/command-index.js';
import { readStyles, stylePatch } from '../engines/text-styles.js';
import { allPresets, presetPatch } from '../engines/effect-presets.js';

// French for the menu surface (req. 144). Keys are the English labels, so the two stay in step.
const MENU_FR = {
  File: 'Fichier', Edit: 'Édition', Image: 'Image', Layer: 'Calque', Select: 'Sélection',
  Filter: 'Filtre', View: 'Affichage', Plugins: 'Extensions', AI: 'IA', Help: 'Aide',
  'New document': 'Nouveau document', 'Open image': 'Ouvrir une image', 'Open project file': 'Ouvrir un fichier de projet',
  Save: 'Enregistrer', 'Save project file': 'Enregistrer le projet',
  'Export PNG': 'Exporter en PNG', 'Export JPG': 'Exporter en JPG', 'Export PSD': 'Exporter en PSD',
  'Export SVG': 'Exporter en SVG', 'Export PDF': 'Exporter en PDF',
  Undo: 'Annuler', Redo: 'Rétablir', 'Duplicate layer': 'Dupliquer le calque', 'Delete layer': 'Supprimer le calque',
  'Canvas size & transforms': 'Taille et transformations', Adjustments: 'Réglages', 'Filters & looks': 'Filtres et rendus',
  Perspective: 'Perspective', 'Face swap': 'Échange de visage', 'Cut a video clip': 'Découper un clip',
  'Video clip in the design': 'Clip vidéo dans le design', 'Remove background': 'Supprimer le fond',
  'Paint layer': 'Calque de peinture', 'Text layer': 'Calque de texte', 'Shape layer': 'Calque de forme',
  'Pen path': 'Tracé plume', 'New group': 'Nouveau groupe', 'Merge down': 'Fusionner vers le bas',
  Flatten: 'Aplatir', Masks: 'Masques', 'Layers panel': 'Panneau des calques',
  'Select all': 'Tout sélectionner', Deselect: 'Désélectionner', 'Crop to selection': 'Recadrer sur la sélection',
  'Fill selection': 'Remplir la sélection', 'Selection to new layer': 'Sélection vers un nouveau calque',
  'Invert selection': 'Inverser la sélection', 'Expand selection (+8)': 'Étendre la sélection (+8)',
  'Contract selection (−8)': 'Réduire la sélection (−8)',
  'All filters': 'Tous les filtres', 'Enhance image': 'Améliorer l’image', Looks: 'Rendus',
  Grid: 'Grille', 'Snap to grid': 'Aligner sur la grille', 'Fit to screen': 'Ajuster à l’écran',
  'Zoom in': 'Zoom avant', 'Zoom out': 'Zoom arrière', Pages: 'Pages', 'Version history': 'Historique des versions',
  'Plugins panel': 'Panneau des extensions', 'Move settings': 'Transférer les réglages',
  'About Pixexls': 'À propos de Pixexls', 'All commands': 'Toutes les commandes', 'Keyboard shortcuts': 'Raccourcis clavier',
  'Report an issue': 'Signaler un problème', 'Editor themes': 'Thèmes de l’interface'
};

const SWATCHES = ['#000000', '#ffffff', '#8b5cf6', '#a78bfa', '#22d3ee', '#0ea5e9', '#22c55e', '#84cc16',
  '#eab308', '#f59e0b', '#e8b464', '#ef4444', '#e11d48', '#ec4899', '#d946ef', '#6b7280',
  '#1f2937', '#111827', '#78350f', '#f5f5f4'];

const ICONS = {
  removeBg: '<path d="M4 20h16"/><path d="M12 4v10"/><path d="M8 10l4 4 4-4"/>',
  enhance: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  generate: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15l4-4 4 4 3-3 4 4"/>',
  vector: '<path d="M5 19L17 7"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="3" y="16" width="6" height="6" rx="1"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  video: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="M15 10l6-3v10l-6-3z"/>',
  text: '<path d="M5 6h14M12 6v13M9 19h6"/>',
  shapes: '<rect x="3" y="3" width="9" height="9" rx="2"/><circle cx="16.5" cy="16.5" r="5"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
};

export class Shell {
  constructor({ store, bus, ui, view, els }) {
    this.store = store;
    // Which property groups the frame tween interpolates (all of them by default).
    this.tweenProps = ['position', 'size', 'opacity', 'rotation', 'scale', 'color'];
    this.paletteEl = null;
    // Ctrl/Cmd + K opens the command palette from anywhere in the app.
    window.addEventListener('keydown', (e) => {
      if (matchAction(e) === 'palette') { e.preventDefault(); this.openPalette(); }
      if (matchAction(e) === 'renameLayer') { e.preventDefault(); noteKey('renameLayer'); this.startLayerRename(); }
    });
    this.bus = bus;
    this.ui = ui;
    this.view = view;
    this.els = els;
    this.openMenu = null;
    // The panels the user left open come back on the next visit (req. 146).
    this.docked = loadLayout();
    this.mount();
  }

  // On phones the tool options float under the top bar so they are always tappable.
  fixMobileOptionsBar() {
    const bar = this.els.optionsBar;
    if (!bar) return;
    const apply = () => {
      if (window.matchMedia('(max-width: 760px)').matches) {
        bar.style.position = 'fixed';
        bar.style.top = '80px';
        bar.style.left = '0';
        bar.style.right = '0';
        bar.style.bottom = 'auto';
        bar.style.zIndex = '90';
        bar.style.background = '#171128';
        bar.style.boxShadow = '0 8px 24px rgba(0,0,0,.45)';
      } else {
        bar.removeAttribute('style');
      }
    };
    apply();
    window.addEventListener('resize', apply);
  }

  // Phones: the tool options live inside the editor panel so nothing overlaps them.
  placeOptionsBar() {
    const bar = this.els.optionsBar;
    const panel = document.getElementById('mobile-editor-panel');
    const center = document.querySelector('.center');
    if (!bar || !panel || !center) return;
    const mobile = window.matchMedia('(max-width: 760px)').matches;
    if (mobile && bar.parentElement !== panel) panel.insertBefore(bar, panel.firstChild);
    if (!mobile && bar.parentElement !== center) center.insertBefore(bar, panel);
    bar.style.position = 'static';
    bar.style.top = '';
    bar.style.left = '';
    bar.style.right = '';
    bar.style.bottom = '';
    bar.style.zIndex = '';
  }

  isDesktop() {
    return window.matchMedia('(min-width: 981px)').matches;
  }

  mount() {
    this.desktop = this.isDesktop();
    this.placeOptionsBar();
    window.addEventListener('resize', () => {
      this.placeOptionsBar();
      // The panel is bottom-anchored and capped in vh, so its height changes with the window: the
      // toast dock and the panel's reserved space have to follow it.
      this.ui?.reserveFloaters?.();
      const now = this.isDesktop();
      if (now !== this.desktop) { this.desktop = now; this.renderSide(); this.renderBottom(); }
    });
    this.buildMenus();
    this.bindStrip();
    this.buildQuickTools();
    this.bindBottomTabs();
    this.bindSideTabs();
    this.bindStatus();
    this.bindSearch();
    this.renderSide();
    this.renderBottom();
    this.bus.on('doc:changed', () => { this.renderSide(); this.renderBottom(); this.updateStatus(); });
    this.bus.on('layer:selected', () => { this.renderSide(); this.renderBottom(); });
    this.bus.on('layers:filter', () => this.renderSide());
    this.bus.on('doc:loaded', () => { this.renderSide(); this.renderBottom(); this.updateStatus(); });
    // A reload in the middle of an export must not look like the export vanished: open the
    // timeline, where the "resume" chip lives, when an unfinished job matches this timeline.
    try { mountPreviewButton(this.store); } catch { /* no preview button, the menu still opens it */ }
    try { mountTaskPill(); } catch { /* no queue pill */ }
    try { startNetWatch(); mountNetPill(); } catch { /* no network pill */ }
    try { this.docTabs = mountDocTabs(this.store, { openProjects: () => this.ui.openSheet?.('projects') }); } catch { /* no tabs */ }
    // A crash gets one clear bar instead of a silent freeze, and a new version announces itself.
    try {
      installErrorBoundary({ saveFirst: () => this.store.saveProject?.() });
      installUpdateWatcher({ onUpdate: (reg) => showUpdate({ onApply: () => applyUpdate(reg) }) });
    } catch { /* the app still runs without these */ }
    import('../engines/export-job.js').then(async ({ jobLatest }) => {
      const ms = Math.round(this.store.frames().reduce((sum, f) => sum + Math.max(20, Number(f.duration) || 200), 0));
      const job = await jobLatest({ timelineMs: ms });
      if (job) this.setBottomTab('timeline');
    }).catch(() => { /* no IndexedDB */ });
    this.bus.on('view:changed', () => this.syncZoom());
    this.bus.on('grid:changed', () => this.renderBottom());
    onLangChange(() => { this.buildMenus(); this.renderSide(); this.renderBottom(); });
    this.updateStatus();
    this.syncZoom();
  }

  // ---------- menu bar ----------
  actions() {
    // L() lives in menuDefs(); these four commands are built here and used to throw after the edit
    // had already happened, so the toast never appeared and the command looked dead.
    const L = (a, e) => (getLang() === 'ar' ? a : e);
    const store = this.store;
    const ui = this.ui;
    return {
      newDoc: () => ui.openNewDocModal(),
      importImage: () => ui.fileInput.click(),
      openProjectFile: () => { ui.projectMode = true; ui.fileInput.accept = '.json,application/json'; ui.fileInput.click(); },
      save: () => ui.saveNow(),
      saveProjectFile: () => { const r = store.saveProjectFile(); ui.toast(r.ok ? 'projectFileSaved' : (r.reason || 'noDoc')); },
      exportPng: () => ui.exportAs('png'),
      exportJpg: () => ui.exportAs('jpg', 0.92),
      exportPsd: () => ui.exportAs('psd'),
      exportSvg: () => ui.exportAs('svg'),
      exportPdf: () => ui.exportAs('pdf'),
      undo: () => { if (!store.undo()) ui.toast('nothingToUndo'); },
      redo: () => { if (!store.redo()) ui.toast('nothingToRedo'); },
      autoLayout: async () => {
        const r = await store.autoLayoutLayers();
        ui.toast(r.ok ? L(`اترتّبت ${r.count} طبقة على شبكة`, `Arranged ${r.count} layers on a grid`) : L('محتاج طبقتين على الأقل', 'Needs at least two layers'), !!r.ok);
        if (typeof this?.refreshAll === 'function') this.refreshAll();
      },
      duplicateLayer: () => { if (store.doc.activeLayerId) store.duplicateLayerById(store.doc.activeLayerId); },
      deleteLayer: () => { if (store.doc.activeLayerId) store.deleteLayer(store.doc.activeLayerId); },
      selectAll: () => store.selectAll(),
      deselect: () => store.deselect(),
      expandSelection: (d) => () => { const r = store.expandSelection(d); ui.toast(r.ok ? `${L('التحديد', 'Selection')} ${d > 0 ? '+' : ''}${d}px` : (r.reason || 'noSelection'), r.ok); },
      invertSelection: () => { const r = store.invertSelection(); ui.toast(r.ok ? (r.inverted ? 'selectionInverted' : 'selectionRestored') : (r.reason || 'noSelection')); },
      fillSelection: () => { const r = store.fillSelection({ feather: store.fillFeather || 0 }); ui.toast(r.ok ? 'filledSelection' : (r.reason || 'noSelection')); },
      selectionToLayer: () => { const r = store.selectionToLayer(); ui.toast(r.ok ? 'selectionToLayerDone' : (r.reason || 'noSelection')); },
      featherMore: () => { store.fillFeather = Math.min(60, (store.fillFeather || 0) + 4); ui.toast(`${L('نعومة الحواف', 'Feather')}: ${store.fillFeather}px`, true); },
      featherLess: () => { store.fillFeather = Math.max(0, (store.fillFeather || 0) - 4); ui.toast(`${L('نعومة الحواف', 'Feather')}: ${store.fillFeather}px`, true); },
      cropToSelection: () => { const r = store.cropToSelection(); ui.toast(r.ok ? 'cropped' : (r.reason || 'noSelectionCrop')); if (r.ok) this.view.setDocument(store.doc); },
      addRaster: () => store.addLayer('raster'),
      addText: () => store.addLayer('text'),
      addShape: () => store.addLayer('shape'),
      addPath: () => { store.addLayer('path'); store.setTool('pen'); },
      mergeDown: () => { const r = store.mergeDown(); ui.toast(r.ok ? 'merged' : (r.reason || 'noLayerBelow')); },
      flatten: () => { const r = store.flattenLayers(); ui.toast(r.ok ? 'flattened' : (r.reason || 'nothingToFlatten')); },
      newGroup: () => { const g = store.addGroup(); ui.toast(g ? 'groupCreated' : 'noLayer'); },
      openLayers: () => ui.openSheet('layers'),
      openAdjust: () => ui.openSheet('adjust'),
      openFilters: () => ui.openSheet('filters'),
      openMasks: () => ui.openSheet('mask'),
      openDoc: () => ui.openSheet('doc'),
      openTransform: () => ui.openSheet('transform'),
      openVersions: () => ui.openSheet('versions'),
      openTemplates: () => ui.openSheet('templates'),
      openShapes: () => ui.openSheet('shapes'),
      openPerspective: () => ui.openSheet('perspective'),
      openFaceSwap: () => ui.openSheet('faceSwap'),
      openVideoTrim: () => ui.openSheet('videoTrim'),
      openVideoLayer: () => ui.openSheet('videoLayer'),
      openAbout: () => ui.openSheet('about'),
      openMenuSheet: () => ui.openSheet('menu'),
      openShortcuts: () => ui.openSheet('shortcuts'),
      removeBg: async () => {
        const r = await store.removeBackground({ mode: 'edges' });
        ui.toast(r.ok ? 'bgDone' : (r.reason || 'bgNothing'));
        this.view.requestRender();
      },
      enhance: () => {
        const layer = store.active;
        if (!layer) { ui.toast('noLayer'); return; }
        store.setFilters({ clarity: Math.min(100, (layer.filters?.clarity || 0) + 30) });
        ui.toast('lookApplied');
      },
      toggleGrid: () => store.setGrid({ on: !store.grid.on }),
      toggleSnap: () => store.setGrid({ snap: !store.grid.snap, on: true }),
      zoomFit: () => this.view.fit(),
      zoomIn: () => this.view.zoomAt(1.25),
      zoomOut: () => this.view.zoomAt(0.8),
      setTool: (id) => store.setTool(id)
    };
  }

  menuDefs() {
    const ar = getLang() === 'ar';
    const fr = getLang() === 'fr';
    // French lives next to the English text it replaces: a row that has no French yet keeps its
    // English words (never a key), and the language panel shows exactly how much is still English.
    const L = (arText, enText) => (ar ? arText : fr ? (MENU_FR[enText] || enText) : enText);
    const A = this.actions();
    const defs = this.menuDefsRaw(L, A);
    // Beginner mode is a real difference, not a saved preference: the rows marked `adv` are gone from
    // the menu bar and from the palette, and the count of what is left is shown in the mode panel.
    const beginner = isBeginner();
    return defs
      .map((m) => ({ ...m, items: m.items.filter((i) => i.sep || !i.adv || !beginner) }))
      .filter((m) => m.items.some((i) => !i.sep));
  }

  menuDefsRaw(L, A) {
    return [
      { id: 'file', label: L('ملف', 'File'), items: [
        { label: L('مستند جديد', 'New document'), run: A.newDoc },
        { label: L('فتح صورة', 'Open image'), run: A.importImage },
        { label: L('فتح ملف مشروع', 'Open project file'), run: A.openProjectFile },
        { sep: true },
        { label: L('حفظ', 'Save'), run: A.save, key: 'Ctrl S' },
        { label: L('حفظ ملف المشروع', 'Save project file'), run: A.saveProjectFile },
        { sep: true },
        { label: L('تصدير PNG', 'Export PNG'), run: A.exportPng },
        { label: L('تصدير JPG', 'Export JPG'), run: A.exportJpg },
        { label: L('تصدير PSD', 'Export PSD'), run: A.exportPsd },
        { label: L('تصدير SVG', 'Export SVG'), run: A.exportSvg },
        { label: L('تصدير PDF', 'Export PDF'), run: A.exportPdf }
      ] },
      { id: 'edit', label: L('تحرير', 'Edit'), items: [
        { label: L('تراجع', 'Undo'), run: A.undo, key: 'Ctrl Z' },
        { label: L('إعادة', 'Redo'), run: A.redo, key: 'Ctrl Y' },
        { sep: true },
        { label: L('تكرار الطبقة', 'Duplicate layer'), run: A.duplicateLayer },
        { label: L('حذف الطبقة', 'Delete layer'), run: A.deleteLayer }
      ] },
      { id: 'image', label: L('صورة', 'Image'), items: [
        { label: L('مقاس اللوحة والتحويلات', 'Canvas size & transforms'), run: A.openDoc },
        { label: L('تعديلات الألوان', 'Adjustments'), run: A.openAdjust },
        { label: L('تعديل جزء من الصورة', 'Edit a part of the picture'), run: () => this.ui.openSheet('localEdit') },
        { label: L('إدارة الألوان (ICC)', 'Colour management (ICC)'), run: () => this.ui.openSheet('colorManage') },
        { label: L('تحليل الألوان والإضاءة', 'Colour and lighting'), run: () => this.ui.openSheet('colourAnalysis') },
        { label: L('اقتراحات ومراجعة النتيجة', 'Suggestions and review'), run: () => this.ui.openSheet('improvements') },
        { label: L('الاستوديو السينمائي', 'Cinematic studio'), run: () => this.ui.openSheet('cinematic') },
        { label: L('معرفة التصميم', 'Design knowledge'), run: () => this.ui.openSheet('designKnowledge') },
        { label: L('تحليل المرجع', 'Reference analysis'), run: () => this.ui.openSheet('reference') },
        { label: L('توكنز التصميم', 'Design tokens'), run: () => this.ui.openSheet('tokens') },
        { label: L('التصميم المتجاوب', 'Responsive design'), run: () => this.ui.openSheet('responsive') },
        { label: L('محركات التصميم', 'Design engines'), run: () => this.ui.openSheet('engines') },
        { label: L('صحة الأصول', 'Asset health'), run: () => this.ui.openSheet('assetHealth') },
        { label: L('سلامة المشروع', 'Project safety'), run: () => this.ui.openSheet('projectSafety') },
        { label: L('بحث الأصول والتشابه', 'Asset search and similarity'), run: () => this.ui.openSheet('assetSearch') },
        { label: L('مكتبة الأنماط', 'Pattern library'), run: () => this.ui.openSheet('patterns') },
        { label: L('سجل القرارات', 'Decision history'), run: () => this.ui.openSheet('decisions') },
        { label: L('نسخ المعرفة', 'Knowledge versions'), run: () => this.ui.openSheet('knowledge') },
        { label: L('الأمان في المتصفح', 'Browser security'), run: () => this.ui.openSheet('security') },
        { label: L('سجل القرارات الهندسية', 'Architecture decisions'), run: () => this.ui.openSheet('adr') },
        { label: L('ميزانيات الأداء', 'Performance budgets'), run: () => this.ui.openSheet('perf') },
        { label: L('عقود الواجهات البرمجية', 'API contracts'), run: () => this.ui.openSheet('apiContract') },
        { label: L('مركز المساعدة والتوثيق', 'Help center and docs'), run: () => this.ui.openSheet('docsHub') },
        { label: L('سجل الأصول', 'Resource registry'), run: () => this.ui.openSheet('resources') },
        { label: L('خريطة الاعتماد', 'Dependency map'), run: () => this.ui.openSheet('dependencies') },
        { label: L('مساحات العمل', 'Workspace profiles'), run: () => this.ui.openSheet('workspaces') },
        { label: L('مجموعات المراجع', 'Reference collections'), run: () => this.ui.openSheet('referenceSets') },
        { label: L('فهرس معرفة المشروع', 'Project knowledge index'), run: () => this.ui.openSheet('knowledgeIndex') },
        { label: L('تحديثات قاعدة المعرفة', 'Knowledge base updates'), run: () => this.ui.openSheet('knowledgeUpdates') },
        { label: L('التزام المصادر المفتوحة', 'Open-source compliance'), run: () => this.ui.openSheet('ossCompliance') },
        { label: L('موجّه الذكاء الاصطناعي', 'AI router'), run: () => this.ui.openSheet('aiRouter') },
        { label: L('وكيل التحليل', 'Analysis agent'), run: () => this.ui.openSheet('analysisAgent') },
        { label: L('الفلاتر واللوكات', 'Filters & looks'), run: A.openFilters },
        { label: L('تصحيح المنظور', 'Perspective'), run: A.openPerspective, adv: true },
        { label: L('تبديل وش', 'Face swap'), run: A.openFaceSwap, adv: true },
        { label: L('قص كليب فيديو', 'Cut a video clip'), run: A.openVideoTrim, adv: true },
        { label: L('كليب فيديو في التصميم', 'Video clip in the design'), run: A.openVideoLayer, adv: true },
        { label: L('إزالة الخلفية', 'Remove background'), run: A.removeBg }
      ] },
      { id: 'layer', label: L('طبقة', 'Layer'), items: [
        { label: L('طبقة رسم', 'Paint layer'), run: A.addRaster },
        { label: L('طبقة نص', 'Text layer'), run: A.addText },
        { label: L('طبقة شكل', 'Shape layer'), run: A.addShape },
        { label: L('مسار بالقلم', 'Pen path'), run: A.addPath },
        { sep: true },
        { label: L('مجموعة جديدة', 'New group'), run: A.newGroup },
        { label: L('دمج لأسفل', 'Merge down'), run: A.mergeDown },
        { label: L('تسطيح الكل', 'Flatten'), run: A.flatten },
        { sep: true },
        { label: L('تخطيط تلقائي للطبقات', 'Auto-arrange the layers'), run: A.autoLayout },
        { label: L('الأقنعة', 'Masks'), run: A.openMasks, adv: true },
        { label: L('لوحة الطبقات', 'Layers panel'), run: A.openLayers }
      ] },
      { id: 'select', label: L('تحديد', 'Select'), items: [
        { label: L('تحديد الكل', 'Select all'), run: A.selectAll },
        { label: L('إلغاء التحديد', 'Deselect'), run: A.deselect },
        { label: L('قص على التحديد', 'Crop to selection'), run: A.cropToSelection },
        { sep: true },
        { label: L('تعبئة التحديد باللون', 'Fill selection'), run: A.fillSelection, key: 'Shift F' },
        { label: L('تحديد ← طبقة جديدة', 'Selection to new layer'), run: A.selectionToLayer, key: 'Ctrl J' },
        { label: L('حواف أنعم (+4)', 'Soften edges (+4)'), run: A.featherMore },
        { label: L('حواف أحد (+4)', 'Sharpen edges (−4)'), run: A.featherLess },
        { sep: true },
        { label: L('عكس التحديد', 'Invert selection'), run: A.invertSelection, key: 'Ctrl Shift I' },
        { label: L('توسيع التحديد (+8)', 'Expand selection (+8)'), run: A.expandSelection(8) },
        { label: L('تضييق التحديد (−8)', 'Contract selection (−8)'), run: A.expandSelection(-8) }
      ] },
      { id: 'filter', label: L('فلتر', 'Filter'), items: [
        { label: L('كل الفلاتر', 'All filters'), run: A.openFilters },
        { label: L('تحسين الصورة', 'Enhance image'), run: A.enhance },
        { label: L('لوكات جاهزة', 'Looks'), run: A.openFilters }
      ] },
      { id: 'view', label: L('عرض', 'View'), items: [
        { label: L('الشبكة', 'Grid'), run: A.toggleGrid },
        { label: L('محاذاة للشبكة', 'Snap to grid'), run: A.toggleSnap },
        { sep: true },
        { label: L('ملاءمة الشاشة', 'Fit to screen'), run: A.zoomFit },
        { label: L('تكبير', 'Zoom in'), run: A.zoomIn },
        { label: L('تصغير', 'Zoom out'), run: A.zoomOut },
        { sep: true },
        { label: L('الصفحات', 'Pages'), run: () => this.ui.openSheet('pages') },
        { label: L('لغة الواجهة', 'Interface language'), run: () => this.ui.openSheet('language') },
        { sep: true },
        { label: L('سجل الإصدارات', 'Version history'), run: A.openVersions }
      ] },
      { id: 'plugins', label: L('إضافات', 'Plugins'), items: [
        { label: L('لوحة الإضافات', 'Plugins panel'), run: () => this.ui.openSheet('plugins') },
        { label: L('استخرج النص من صورة (OCR)', 'Extract text from an image (OCR)'), run: () => this.ui.openSheet('ocr') },
        { label: L('قِس التصميم (٨ مقاييس بأرقام)', 'Measure the design (8 numbered metrics)'), run: () => this.ui.openSheet('metrics') },
        { label: L('عناصر التصميم (مناطق مقاسة)', 'Design elements (measured regions)'), run: () => this.ui.openSheet('elements') },
        { label: L('تصحيح الألوان (نقطة سوداء/بيضاء + صبغة)', 'Colour correction (black/white point + cast)'), run: () => this.ui.openSheet('colourCorrect') },
        { label: L('شيل الخلفية بموديل (على الجهاز)', 'Remove background with a model (on device)'), run: async () => {
          const btnLabel = 'bg-model';
          const r = await this.store.removeBackgroundWithModel({ onProgress: () => {} });
          if (!r.ok) this.ui.toast(r.reason || 'bgNothing');
          else this.ui.toast(`${L('الخلفية اتشالت', 'Background removed')}: ${r.ms}ms`, true);
          void btnLabel;
        } },
        { label: L('نقل الإعدادات', 'Move settings'), run: () => this.ui.openSheet('settingsIO'), adv: true }
      ] },
      { id: 'ai', label: L('AI', 'AI'), items: [
        { label: L('مسار التحليل (١٤ خطوة)', 'Analysis path (14 steps)'), run: () => this.ui.openSheet('workflow'), adv: true },
        { label: L('تحليل التصميم', 'Design analysis'), run: () => this.ui.openSheet('analysis'), adv: true },
        { label: L('الطبقات الذكية', 'Smart layers'), run: () => this.ui.openSheet('extract'), adv: true },
        { label: L('المساعد (أوامر)', 'Assistant (commands)'), run: () => this.ui.openSheet('assistant'), adv: true },
        { label: L('مفاتيح الـAPI', 'API keys'), run: () => this.ui.openSheet('apiKeys'), adv: true },
        { label: L('مساعد AI', 'AI assistant'), run: () => this.ui.openSheet('ai') },
        { label: L('المساعد (محادثة)', 'Assistant chat'), run: () => this.ui.openSheet('chat') },
        { label: L('باني البرومبت', 'Prompt builder'), run: () => this.ui.openSheet('prompt') },
        { label: L('المخرج الفني — برومبت من الألف للياء', 'Art director — the whole brief'), run: () => this.ui.openSheet('artDirector') }
      ] },
      { id: 'help', label: L('مساعدة', 'Help'), items: [
        { label: L('عن البرنامج', 'About Pixexls'), run: A.openAbout },
        // Inside the menu this used to re-open the menu — a button that did nothing. It opens the
        // command palette, which is what the label promises.
        { label: L('كل الأوامر', 'All commands'), run: () => { this.ui.closeSheet?.(); setTimeout(() => this.openPalette(), 120); } },
        { label: L('الاختصارات', 'Keyboard shortcuts'), run: A.openShortcuts },
        { label: L('الأمان في المتصفح', 'Browser security'), run: () => this.ui.openSheet('security') },
        { label: L('سجل القرارات الهندسية', 'Architecture decisions'), run: () => this.ui.openSheet('adr') },
        { label: L('ميزانيات الأداء', 'Performance budgets'), run: () => this.ui.openSheet('perf') },
        { label: L('عقود الواجهات البرمجية', 'API contracts'), run: () => this.ui.openSheet('apiContract') },
        { label: L('مركز المساعدة والتوثيق', 'Help center and docs'), run: () => this.ui.openSheet('docsHub') },
        { label: L('سجل الأصول', 'Resource registry'), run: () => this.ui.openSheet('resources') },
        { label: L('خريطة الاعتماد', 'Dependency map'), run: () => this.ui.openSheet('dependencies') },
        { label: L('مساحات العمل', 'Workspace profiles'), run: () => this.ui.openSheet('workspaces') },
        { label: L('مجموعات المراجع', 'Reference collections'), run: () => this.ui.openSheet('referenceSets') },
        { label: L('فهرس معرفة المشروع', 'Project knowledge index'), run: () => this.ui.openSheet('knowledgeIndex') },
        { label: L('تحديثات قاعدة المعرفة', 'Knowledge base updates'), run: () => this.ui.openSheet('knowledgeUpdates') },
        { label: L('التزام المصادر المفتوحة', 'Open-source compliance'), run: () => this.ui.openSheet('ossCompliance') },
        { label: L('موجّه الذكاء الاصطناعي', 'AI router'), run: () => this.ui.openSheet('aiRouter') },
        { label: L('وكيل التحليل', 'Analysis agent'), run: () => this.ui.openSheet('analysisAgent') },
        { label: L('الإبلاغ عن مشكلة', 'Report an issue'), run: () => this.ui.openSheet('issue') }
      ] }
    ];
  }

  buildMenus() {
    const nav = this.els.menus;
    if (!nav) return;
    const defs = this.menuDefs();
    nav.innerHTML = defs.map((m) => `<button class="menu-btn" data-menu="${m.id}" ${m.soon ? `disabled title="${L('قريبًا', 'Soon')}"` : ''}>${esc(m.label)}${m.soon ? `<span class="soon-pill">${L('قريبًا', 'Soon')}</span>` : ''}</button>`).join('');
    nav.querySelectorAll('[data-menu]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const def = defs.find((m) => m.id === btn.dataset.menu);
        if (!def || def.soon) return;
        this.showMenu(btn, def);
      });
    });
    document.addEventListener('click', () => this.closeMenu(), { once: false });
  }

  showMenu(anchor, def) {
    this.closeMenu();
    const pop = document.createElement('div');
    pop.className = 'menu-pop';
    pop.innerHTML = def.items.map((it, i) => {
      if (it.sep) return '<div class="menu-sep"></div>';
      const soon = it.soon ? '<span class="mi-soon">قريبًا</span>' : (it.key ? `<span class="mi-key">${it.key}</span>` : '');
      return `<button class="mi" data-i="${i}" ${it.soon ? 'disabled' : ''}>${esc(it.label)}${soon}</button>`;
    }).join('');
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = `${r.bottom + 6}px`;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - 240, r.left))}px`;
    pop.querySelectorAll('[data-i]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = def.items[Number(b.dataset.i)];
        this.closeMenu();
        if (it && it.run) it.run();
      });
    });
    this.openMenu = pop;
  }

  closeMenu() {
    if (this.openMenu) { this.openMenu.remove(); this.openMenu = null; }
  }

  // ---------- tool strip ----------
  bindStrip() {
    const A = this.actions();
    const wire = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    wire('strip-open', A.importImage);
    wire('strip-save', A.save);
    wire('strip-transform', A.openTransform);
    wire('strip-crop', A.cropToSelection);
    wire('strip-versions', A.openVersions);
    wire('strip-zoom-in', A.zoomIn);
    wire('strip-zoom-out', A.zoomOut);
    wire('btn-zoom-fit-2', A.zoomFit);
    wire('btn-export', () => this.ui.openSheet('export'));
    wire('btn-share', () => this.ui.openSheet('share'));
    this.ui.sharePng = () => this.shareDesign();
    wire('doc-tab-add', A.newDoc);
  }

  // ---------- docked side panel ----------
  // The highlight has to follow the stored panel, not only the last click: after a reload the content
  // came back as «القنوات» while the lit tab still said «الطبقات» (found in review, 29 Dec).
  syncSideTabs() {
    const tabs = document.getElementById('side-tabs');
    if (!tabs) return;
    tabs.querySelectorAll('[data-stab]').forEach((b) => b.classList.toggle('active', b.dataset.stab === this.docked.side));
  }

  bindSideTabs() {
    const tabs = document.getElementById('side-tabs');
    if (!tabs) return;
    this.syncSideTabs();
    tabs.querySelectorAll('[data-stab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.soon) { this.ui.toast('comingSoon'); return; }
        tabs.querySelectorAll('.ptab').forEach((b) => b.classList.toggle('active', b === btn));
        this.docked.side = btn.dataset.stab;
        // The chosen panel survives a reload, and the highlight is restored with it.
        saveLayout({ side: this.docked.side, bottom: this.docked.bottom });
        this.renderSide();
        this.syncSideTabs();
      });
    });
  }

  // Switch the docked panel from code (a menu item or the options bar asking for a panel). On a wide
  // screen the panel is already on screen, so the same request must dock it instead of opening the
  // phone sheet on top of the canvas.
  // A workspace profile is a named arrangement of the editor's own panels. Applying one goes through
  // the same two places a press goes through — the docked side panel and the docked bottom panel — so a
  // profile can never put the interface in a state the tabs cannot show.
  applyWorkspace(layout) {
    const side = layout && layout.side;
    const bottom = layout && layout.bottom;
    let changed = 0;
    if (side && DOCK_SIDES.includes(side) && side !== this.docked.side) {
      this.docked.side = side;
      this.renderSide();
      this.syncSideTabs();
      changed += 1;
    }
    if (bottom && bottom !== this.docked.bottom) {
      const has = document.querySelector(`[data-btab="${bottom}"]`);
      if (has) {
        this.docked.bottom = bottom;
        this.renderBottom();
        this.syncBottomTabs?.();
        changed += 1;
      }
    }
    saveLayout({ side: this.docked.side, bottom: this.docked.bottom });
    return { changed, layout: { side: this.docked.side, bottom: this.docked.bottom } };
  }

  setSide(kind) {
    if (!DOCK_SIDES.includes(kind)) return false;
    if (!this.isDesktop()) return false;
    this.docked.side = kind;
    saveLayout({ side: this.docked.side, bottom: this.docked.bottom });
    this.renderSide();
    this.syncSideTabs();
    return true;
  }

  renderSide() {
    const host = this.els.sideBody;
    if (!host) return;
    this.syncSideTabs();
    // on phones the layers live in a sheet, so the dock stays empty (no duplicate ids)
    if (!this.isDesktop() || !this.store.doc) { host.innerHTML = ''; return; }
    if (this.docked.side === 'channels') { this.renderChannels(host); return; }
    if (this.docked.side === 'paths') { this.renderPaths(host); return; }
    if (this.docked.side === 'adjust' || this.docked.side === 'text') {
      // These two panels are drawn by the sheet modules; the dock renders the same markup so a
      // desktop user edits in place instead of losing the canvas under a takeover.
      const want = this.docked.side;
      host.innerHTML = '<div class="dock-block dock-loading"></div>';
      Promise.resolve(this.ui?.sheetFor?.(want, {}))
        .then((sheet) => {
          if (this.docked.side !== want || !sheet) return;
          host.innerHTML = `<div class="dock-block">${sheet.html}</div>`;
          try { sheet.bind(host, () => this.renderSide()); } catch (err) { console.warn('[dock] bind', want, err); }
        })
        .catch((err) => { console.warn('[dock] panel', want, err); host.innerHTML = ''; });
      return;
    }
    const sheet = layersSheet(this.store, { compact: true });
    host.innerHTML = `<div class="dock-block">${sheet.html}</div>`;
    try { sheet.bind(host, () => this.renderSide()); } catch (err) { console.warn('[dock] layers bind', err); }
  }


  // ---------- channels (real RGB isolation) ----------
  channelFilterSvg() {
    let svg = document.getElementById('px-chan-filter');
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = 'px-chan-filter';
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      svg.innerHTML = '<filter id="pxchan" color-interpolation-filters="sRGB">'
        + '<feColorMatrix type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter>';
      document.body.appendChild(svg);
    }
    return svg;
  }

  // hidden channels = a Set of 'r' | 'g' | 'b'
  applyChannelFilter() {
    const view = document.getElementById('view');
    if (!view) return;
    const hidden = this.hiddenChannels || new Set();
    if (!hidden.size) { view.style.filter = ''; return; }
    this.channelFilterSvg();
    const m = (c) => (hidden.has(c) ? 0 : 1);
    const values = `${m('r')} 0 0 0 0  0 ${m('g')} 0 0 0  0 0 ${m('b')} 0 0  0 0 0 1 0`;
    const node = document.querySelector('#pxchan feColorMatrix');
    if (node) node.setAttribute('values', values);
    view.style.filter = 'url(#pxchan)';
  }

  toggleChannel(ch) {
    if (!this.hiddenChannels) this.hiddenChannels = new Set();
    if (this.hiddenChannels.has(ch)) this.hiddenChannels.delete(ch); else this.hiddenChannels.add(ch);
    this.applyChannelFilter();
    this.renderSide();
  }

  renderChannels(host) {
    const doc = this.store.doc;
    if (!this.hiddenChannels) this.hiddenChannels = new Set();
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    const rows = [
      ['rgb', L('مركّب', 'RGB'), '#c4b5fd'],
      ['r', L('أحمر', 'Red'), '#ef4444'],
      ['g', L('أخضر', 'Green'), '#22c55e'],
      ['b', L('أزرق', 'Blue'), '#3b82f6']
    ];
    host.innerHTML = `<div class="dock-block ch-block">
      <div class="ch-list">${rows.map(([id, label, col]) => `
        <div class="ch-row${this.hiddenChannels.has(id) ? ' off' : ''}" data-chrow="${id}">
          <button class="ch-eye" data-cheye="${id}" title="${L('إظهار/إخفاء القناة', 'Show/hide channel')}">
            ${this.hiddenChannels.has(id)
              ? '<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3.2 3.6"/><path d="M6.3 8.1A17.6 17.6 0 0 0 3 12s4 6 9 6a9.6 9.6 0 0 0 3.4-.6"/></svg>'
              : '<svg viewBox="0 0 24 24"><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/></svg>'}
          </button>
          <canvas class="ch-thumb" data-chthumb="${id}" width="34" height="34"></canvas>
          <span class="ch-name" style="color:${col}">${label}</span>
          <span class="ch-val">${id === 'rgb' ? '3/3' : (this.hiddenChannels.has(id) ? L('مخفي', 'off') : L('ظاهر', 'on'))}</span>
        </div>`).join('')}</div>
      <p class="small-note">${L('قنوات الصورة الحقيقية للكانفس — إخفاء قناة بيغيّر اللي بتشوفه فعلًا.', 'Real canvas channels — hiding one changes what you actually see.')}</p>
    </div>`;
    this.drawChannelThumbs(host, doc);
    host.querySelectorAll('[data-cheye]').forEach((b) => {
      b.addEventListener('click', () => this.toggleChannel(b.dataset.cheye));
    });
    this.applyChannelFilter();
  }

  drawChannelThumbs(host, doc) {
    if (!doc) return;
    const src = document.createElement('canvas');
    const w = 68, h = Math.max(1, Math.round((doc.height / doc.width) * w));
    src.width = w; src.height = h;
    const sctx = src.getContext('2d');
    renderDocument(doc, sctx, { scale: Math.min(w / doc.width, h / doc.height) });
    let data = null;
    try { data = sctx.getImageData(0, 0, src.width, src.height); } catch (err) { data = null; }
    host.querySelectorAll('[data-chthumb]').forEach((cv) => {
      const ch = cv.dataset.chthumb;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(src, 0, 0, cv.width, cv.height);
      if (!data || ch === 'rgb') return;
      const img = ctx.getImageData(0, 0, cv.width, cv.height);
      const d = img.data;
      const keep = ch === 'r' ? 0 : ch === 'g' ? 1 : 2;
      for (let i = 0; i < d.length; i += 4) {
        if (keep !== 0) d[i] = 0;
        if (keep !== 1) d[i + 1] = 0;
        if (keep !== 2) d[i + 2] = 0;
      }
      ctx.putImageData(img, 0, 0);
    });
  }


  // ---------- paths (real vector path layers) ----------
  renderPaths(host) {
    const doc = this.store.doc;
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    const paths = doc.layers.filter((l) => l.type === 'path');
    const activeId = doc.activeLayerId;
    host.innerHTML = `<div class="dock-block ch-block">
      <div class="ch-list">${paths.length ? paths.slice().reverse().map((l) => `
        <div class="ch-row path-row${l.id === activeId ? ' active' : ''}" data-pathrow="${esc(l.id)}">
          <button class="ch-eye" data-patheye="${esc(l.id)}" title="${L('إظهار/إخفاء', 'Show/hide')}">
            ${l.visible
              ? '<svg viewBox="0 0 24 24"><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/></svg>'
              : '<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3.2 3.6"/><path d="M6.3 8.1A17.6 17.6 0 0 0 3 12s4 6 9 6a9.6 9.6 0 0 0 3.4-.6"/></svg>'}
          </button>
          <span class="ch-name">${esc(l.name)}</span>
          <span class="ch-val">${(l.nodes || []).length} ${L('عُقدة', 'nodes')}</span>
          <button class="ch-eye" data-pathdel="${esc(l.id)}" title="${L('حذف المسار', 'Delete path')}">
            <svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>
          </button>
        </div>`).join('') : `<p class="small-note">${L('مفيش مسارات في المستند. ارسم مسار بأداة القلم أو حوّل شكل لمسار.', 'No paths in this document yet. Draw one with the pen tool.')}</p>`}</div>
      <button class="dock-btn" id="path-new">${L('مسار جديد (قلم)', 'New path (pen)')}</button>
      <div class="grad-actions">
        <button class="dock-btn" id="path-add-node" ${activeId && paths.some((p) => p.id === activeId) ? '' : 'disabled'}>${L('عُقدة +', 'Add node')}</button>
        <button class="dock-btn" id="path-del-node" ${activeId && paths.some((p) => p.id === activeId) ? '' : 'disabled'}>${L('عُقدة −', 'Remove node')}</button>
        <button class="dock-btn" id="path-close" ${activeId && paths.some((p) => p.id === activeId && !p.closed && (p.nodes || []).length >= 3) ? '' : 'disabled'}>${L('إغلاق المسار', 'Close path')}</button>
      </div>
      <div class="grad-actions">
        <button class="dock-btn" id="path-from-selection">${L('تحديد ← مسار', 'Selection → path')}</button>
        <button class="dock-btn" id="path-to-selection" ${activeId && paths.some((p) => p.id === activeId) ? '' : 'disabled'}>${L('مسار ← تحديد', 'Path → selection')}</button>
      </div>
      <p class="small-note">${L('المسارات دي عناصر متجه حقيقية في المستند — بتتحدّد وتتخفي وتتحذف من هنا.', 'These are real vector layers in the document — select, hide and delete them here.')}</p>
    </div>`;
    host.querySelectorAll('[data-pathrow]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-patheye]') || e.target.closest('[data-pathdel]')) return;
        this.store.setActiveLayer(row.dataset.pathrow);
        this.renderSide();
      });
    });
    host.querySelectorAll('[data-patheye]').forEach((b) => {
      b.addEventListener('click', () => {
        const l = doc.layers.find((x) => x.id === b.dataset.patheye);
        if (!l) return;
        this.store.updateLayer(l.id, { visible: !l.visible }, { label: 'layer-visible', coalesce: false });
        this.renderSide();
      });
    });
    host.querySelectorAll('[data-pathdel]').forEach((b) => {
      b.addEventListener('click', () => {
        this.store.deleteLayer(b.dataset.pathdel);
        this.renderSide();
      });
    });
    const nb = host.querySelector('#path-new');
    if (nb) nb.addEventListener('click', () => { this.store.setTool('pen'); });
    const fromSel = host.querySelector('#path-from-selection');
    if (fromSel) fromSel.addEventListener('click', () => {
      const r = this.store.selectionToPath();
      this.ui.toast(r.ok ? 'pathFromSelection' : (r.reason || 'noSelection'));
      this.renderSide();
    });
    const addNode = host.querySelector('#path-add-node');
    if (addNode && !addNode.disabled) addNode.addEventListener('click', () => {
      const layer = this.store.activePath();
      if (!layer) return;
      const nodes = layer.nodes || [];
      const last = nodes[nodes.length - 1];
      const prev = nodes[nodes.length - 2] || { x: last.x - 60, y: last.y };
      this.store.addPathNode({ x: Math.min(layer.w - 8, last.x + (last.x - prev.x || 40)), y: Math.min(layer.h - 8, last.y + (last.y - prev.y || 40)) });
      this.ui.toast('pathNodeAdded');
      this.renderSide();
    });
    const delNode = host.querySelector('#path-del-node');
    if (delNode && !delNode.disabled) delNode.addEventListener('click', () => {
      const ok = this.store.deleteLastNode();
      this.ui.toast(ok ? 'pathNodeRemoved' : 'pathTooFewNodes');
      this.renderSide();
    });
    const closePath = host.querySelector('#path-close');
    if (closePath && !closePath.disabled) closePath.addEventListener('click', () => {
      const ok = this.store.closePath();
      this.ui.toast(ok ? 'pathClosed' : 'pathTooFewNodes');
      this.renderSide();
    });
    const toSel = host.querySelector('#path-to-selection');
    if (toSel && !toSel.disabled) toSel.addEventListener('click', () => {
      const r = this.store.pathToSelection();
      this.ui.toast(r.ok ? 'selectionFromPath' : (r.reason || 'noPath'));
      this.renderSide();
    });
  }

  // The video editor is the timeline itself, so the quick tool jumps straight to
  // it instead of sitting there disabled with «قريبًا».
  openTimeline() {
    const tabs = document.getElementById('bottom-tabs');
    const btn = tabs && tabs.querySelector('[data-btab="timeline"]');
    if (!btn || btn.dataset.soon) return false;
    tabs.querySelectorAll('.ptab').forEach((b) => b.classList.toggle('active', b === btn));
    this.docked.bottom = 'timeline';
    this.renderBottom();
    return true;
  }

  // ---------- bottom panel ----------
  // The restored panel has to look selected too — the same rule as the side tabs.
  syncBottomTabs() {
    const tabs = document.getElementById('bottom-tabs');
    if (!tabs) return;
    tabs.querySelectorAll('[data-btab]').forEach((b) => b.classList.toggle('active', b.dataset.btab === this.docked.bottom));
  }

  bindBottomTabs() {
    const tabs = document.getElementById('bottom-tabs');
    if (!tabs) return;
    // The restored panel has to look selected too, not just be the one rendered.
    this.syncBottomTabs();
    tabs.querySelectorAll('[data-btab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.soon) { this.ui.toast('comingSoon'); return; }
        tabs.querySelectorAll('.ptab').forEach((b) => b.classList.toggle('active', b === btn));
        this.docked.bottom = btn.dataset.btab;
        saveLayout({ side: this.docked.side, bottom: this.docked.bottom });
        this.renderBottom();
      });
    });
  }

  renderBottom() {
    const host = this.els.bottomBody;
    if (!host) return;
    if (!this.isDesktop() || !this.store.doc) { host.innerHTML = ''; return; }
    const layer = this.store.active;
    if (this.docked.bottom === 'properties') {
      if (!layer) { host.innerHTML = `<p class="small-note">${t('noLayer')}</p>`; return; }
      host.innerHTML = `
        <div class="prop-grid">
          <label class="prop-cell"><span class="lbl">W</span><input type="number" id="pp-w" value="${Math.round(layer.w)}" aria-label="${t('propWidth')}"></label>
          <label class="prop-cell"><span class="lbl">H</span><input type="number" id="pp-h" value="${Math.round(layer.h)}" aria-label="${t('propHeight')}"></label>
          <label class="prop-cell"><span class="lbl">X</span><input type="number" id="pp-x" value="${Math.round(layer.x)}" aria-label="${t('propX')}"></label>
          <label class="prop-cell"><span class="lbl">Y</span><input type="number" id="pp-y" value="${Math.round(layer.y)}" aria-label="${t('propY')}"></label>
          <label class="prop-cell"><span class="lbl">↻</span><input type="number" id="pp-rot" value="${Math.round(layer.rotation || 0)}" aria-label="${t('propRotation')}"></label>
          <label class="prop-cell"><span class="lbl">${t('opacity')}</span><input type="number" id="pp-op" min="0" max="100" value="${Math.round((layer.opacity ?? 1) * 100)}"></label>
        </div>`;
      const bindNum = (id, apply) => {
        const el = host.querySelector(id);
        if (!el) return;
        el.addEventListener('change', () => { apply(Number(el.value)); });
      };
      bindNum('#pp-w', (v) => this.store.updateLayer(layer.id, { w: Math.max(4, v) }, { label: 'prop-w', coalesce: false }));
      bindNum('#pp-h', (v) => this.store.updateLayer(layer.id, { h: Math.max(4, v) }, { label: 'prop-h', coalesce: false }));
      bindNum('#pp-x', (v) => this.store.updateLayer(layer.id, { x: v }, { label: 'prop-x', coalesce: false }));
      bindNum('#pp-y', (v) => this.store.updateLayer(layer.id, { y: v }, { label: 'prop-y', coalesce: false }));
      bindNum('#pp-rot', (v) => this.store.updateLayer(layer.id, { rotation: v }, { label: 'prop-rot', coalesce: false }));
      bindNum('#pp-op', (v) => this.store.updateLayer(layer.id, { opacity: Math.max(0, Math.min(1, v / 100)) }, { label: 'prop-op', coalesce: false }));
      return;
    }
    if (this.docked.bottom === 'color') {
      const current = this.store.toolSettings.brush.color;
      host.innerHTML = `
        <div class="color-big">
          <div>
            <div class="color-preview" id="cp-preview" style="background:${esc(current)}"></div>
            <div class="row" style="margin-top:6px">
              <input type="color" id="cp-input" value="${esc(current)}">
              <span class="mono small-note">${esc(current)}</span>
            </div>
          </div>
          <div class="small-note">${t('color')}: اللون بيتغيّر للفرشاة والأشكال والنص الجديد.</div>
        </div>`;
      const input = host.querySelector('#cp-input');
      input.addEventListener('input', () => {
        this.store.toolSettings.brush.color = input.value;
        this.store.toolSettings.shape.fill = input.value;
        this.store.toolSettings.text.color = input.value;
        host.querySelector('#cp-preview').style.background = input.value;
        host.querySelector('.mono').textContent = input.value;
        const l = this.store.active;
        if (l && l.type === 'text') this.store.updateLayer(l.id, { color: input.value }, { label: 'text-color' });
        if (l && l.type === 'shape') this.store.updateLayer(l.id, { fill: input.value }, { label: 'shape-fill' });
      });
      return;
    }
    if (this.docked.bottom === 'gradients') { this.renderGradients(host); return; }
    if (this.docked.bottom === 'swatches') {
      const ar = getLang() === 'ar';
      const L = (a, e) => (ar ? a : e);
      const mine = readPalette();
      const recent = readRecent();
      host.innerHTML = `
        <div class="row wrap" style="gap:6px;margin-bottom:6px">
          <button class="btn" id="sw-add" title="${L('احفظ اللون الحالي في عيناتك', 'Save the current colour')}">+ ${L('عينتي', 'My swatch')}</button>
          <button class="btn" id="sw-design" title="${L('ألوان التصميم الحالي', 'Colours used in this design')}">${L('ألوان التصميم', 'Design colours')}</button>
          ${mine.length ? `<button class="btn" id="sw-clear">${L('امسح عيناتي', 'Clear mine')}</button>` : ''}
        </div>
        ${recent.length ? `<div class="small-note">${L('آخر الألوان', 'Recent')}</div>
        <div class="swatch-grid" id="sw-recent">${recent.map((c) => `<button class="swatch" data-c="${c}" data-recent="1" style="background:${c}" title="${c}"></button>`).join('')}</div>` : ''}
        ${mine.length ? `<div class="swatch-grid" id="sw-mine">${mine.map((c) => `<button class="swatch" data-c="${c}" data-mine="1" style="background:${c}" title="${c} — ${L('كليك يمين للحذف', 'right-click to remove')}"></button>`).join('')}</div>` : ''}
        <div class="swatch-grid">${SWATCHES.map((c) => `<button class="swatch" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>
        <p class="small-note" id="sw-note">${L(`عيناتك: ${mine.length} / ٢٤`, `Your swatches: ${mine.length} / 24`)}</p>`;
      const pick = (hex) => {
        this.store.toolSettings.brush.color = hex;
        this.store.toolSettings.shape.fill = hex;
        pushRecent(hex);
        this.ui.toast('lookApplied');
      };
      host.querySelectorAll('[data-c]').forEach((b) => {
        b.addEventListener('click', () => pick(b.dataset.c));
        if (b.dataset.mine) {
          b.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            removeSwatch(b.dataset.c);
            this.renderBottom();
          });
        }
      });
      host.querySelector('#sw-add')?.addEventListener('click', () => {
        // Read the colour at click time: the panel can outlive the colour it was rendered with.
        const res = addSwatch(this.store.toolSettings.brush.color);
        const note = host.querySelector('#sw-note');
        if (note) {
          note.textContent = res.ok ? L(`اتحفظ ${res.color} — عندك ${res.count}`, `Saved ${res.color} — ${res.count} kept`)
            : res.reason === 'alreadyThere' ? L('اللون ده محفوظ عندك أصلًا', 'That colour is already saved')
              : res.reason === 'full' ? L(`عيناتك وصلت الحد (${res.max}) — امسح واحدة الأول`, `Your palette is full (${res.max}) — remove one first`)
                : L('اللون مش صالح', 'That is not a colour');
        }
        this.renderBottom();
      });
      host.querySelector('#sw-design')?.addEventListener('click', () => {
        const colors = designColors(this.store.doc, 12);
        if (!colors.length) {
          host.querySelector('#sw-note').textContent = L('التصميم مفيهوش ألوان محفوظة في الطبقات', 'No colours are set on the layers');
          return;
        }
        let added = 0;
        for (const c of colors) if (addSwatch(c.hex).ok) added += 1;
        this.renderBottom();
        const note = host.querySelector('#sw-note');
        if (note) note.textContent = L(`اتضاف ${added} لون من التصميم (${colors.length} لون مستخدم)`, `Added ${added} design colours (${colors.length} found)`);
      });
      host.querySelector('#sw-clear')?.addEventListener('click', () => {
        clearPalette();
        this.renderBottom();
      });
      return;
    }
    if (this.docked.bottom === 'timeline') { this.renderTimeline(host); return; }
    host.innerHTML = '';
  }

  // ---------- timeline (real frames; video export is out of scope) ----------
  renderTimeline(host) {
    const store = this.store;
    const audioTracks = store.audioTracks();
    // The big waveform shows one track: whichever one was last picked in the track list.
    // Every track has its own mini wave, and clicking a mini wave promotes it here.
    const waveTrack = audioTracks.find((t) => t.id === this.waveTrackId) || audioTracks[0] || null;
    if (waveTrack) this.waveTrackId = waveTrack.id;
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    const frames = store.frames();
    if (!frames.length) store.addFrame();
    const active = store.activeFrame ?? 0;
    const strip = store.frames().map((f, i) => `
      <button class="tl-frame ${i === active ? 'active' : ''}" data-frame="${i}" title="${esc(f.name)}">
        <canvas class="tl-thumb" width="72" height="54" data-thumb="${i}"></canvas>
        <span class="tl-frame-no">${i + 1}</span>
        <span class="tl-frame-name">${esc(f.name)}</span>
      </button>`).join('');
    host.innerHTML = `
      <div class="tl-wrap">
        <div class="tl-keytrack" id="tl-keytrack">${(() => {
          const info = store.layerKeyInfo();
          const total = Math.max(1, store.timelineMs());
          if (!info.ok || !info.count) return `<span class="small-note">${L('مفاتيح الطبقة المختارة هتظهر هنا على التراك', 'The selected layer\'s keys show up here')}</span>`;
          const shapes = { linear: 'dot-round', 'ease-in': 'dot-square', 'ease-out': 'dot-diamond', 'ease-in-out': 'dot-round-square', bezier: 'dot-tri' };
          return info.keys.map((t, i) => {
            const pct = Math.min(100, (t / total) * 100);
            const ease = info.eases[i] || 'linear';
            return `<button class="tl-keydot ${shapes[ease] || 'dot-round'}" data-keyt="${t}" style="inset-inline-start:${pct}%" title="${(t / 1000).toFixed(2)}s · ${ease}"></button>`;
          }).join('') + `<span class="small-note" id="tl-keytime">${L('الزمن', 'Time')}: ${(((store.keyTimeMs ?? 0) / 1000)).toFixed(2)}s</span>`;
        })()}</div>
        <div class="tl-bar">
          <div class="tl-group">
            <span class="tl-glabel">${L('الإطارات', 'Frames')}</span>
            <button class="chip" id="tl-add">${L('إطار جديد', 'New frame')}</button>
            <button class="chip" id="tl-dup">${L('تكرار', 'Duplicate')}</button>
            <button class="chip" id="tl-del">${L('حذف', 'Delete')}</button>
            <button class="chip" id="tl-move-l" title="${L('قدّم الإطار', 'Move frame earlier')}" ${active > 0 ? '' : 'disabled'}>◀</button>
            <button class="chip" id="tl-move-r" title="${L('أخّر الإطار', 'Move frame later')}" ${active < store.frames().length - 1 ? '' : 'disabled'}>▶</button>
            <button class="chip" id="tl-save">${L('حفظ الحالة', 'Save state')}</button>
            <button class="chip" id="tl-key" title="${L('يحفظ مكان ومقاس ودوران وشفافية وفلتر الطبقة المحددة في اللحظة دي', 'Key this layer\'s position, size, rotation, opacity and filter at this moment')}">${L('مفتاح للطبقة', 'Key layer')}</button>
            <button class="chip" id="tl-key-del">${L('امسح المفتاح ده', 'Delete this key')}</button>
            <button class="chip" id="tl-key-clear">${L('امسح مفاتيحها', 'Clear keys')}</button>
            <select class="tl-ease" id="tl-key-ease" title="${L('منحنى المفتاح', 'Key easing')}">
              <option value="linear">${L('خطي', 'Linear')}</option>
              <option value="ease-in">${L('دخول ناعم', 'Ease in')}</option>
              <option value="ease-out">${L('خروج ناعم', 'Ease out')}</option>
              <option value="ease-in-out">${L('دخول وخروج', 'Ease in-out')}</option>
              <option value="bezier">${L('مخصّص', 'Custom')}</option>
            </select>
            <span class="small-note" id="tl-key-note">${(() => {
              const info = store.layerKeyInfo();
              if (!info.ok) return L('اختار طبقة الأول', 'Select a layer first');
              return info.count
                ? `${esc(info.name)}: ${info.count} ${L('مفتاح', 'keys')} — ${info.keys.map((t) => `${(t / 1000).toFixed(2)}s`).join(' · ')}`
                : L('الطبقة دي مالهاش مفاتيح', 'This layer has no keys');
            })()}</span>
            <label class="tl-field" title="${L('اسم الإطار', 'Frame name')}">
              <span>${L('اسم', 'Name')}</span>
              <input type="text" id="tl-name" maxlength="40" value="${esc(store.frames()[active]?.name || '')}" />
            </label>
            <label class="tl-field" title="${L('مدة الإطار في الفيديو', 'Frame duration in the video')}">
              <span>${L('مدة', 'Duration')}</span>
              <input type="number" id="tl-dur" min="50" max="5000" step="50" value="${store.frames()[active]?.duration || 200}" />
              <span>ms</span>
            </label>
          </div>
          <div class="tl-group">
            <span class="tl-glabel">${L('الحركة', 'Motion')}</span>
            <select class="tl-ease" id="tl-transition" title="${L('انتقال بين الإطارات في الفيديو', 'Transition between frames in the video')}">
              <option value="none">${L('قطع', 'Cut')}</option>
              <option value="fade">${L('تلاشي', 'Fade')}</option>
              <option value="slide">${L('سحب', 'Slide')}</option>
              <option value="wipe">${L('مسح', 'Wipe')}</option>
            </select>
            <select class="tl-ease" id="tl-ease" title="${L('منحنى التوقيت', 'Easing')}">
              <option value="linear">${L('خطي', 'Linear')}</option>
              <option value="ease-in">${L('تسارع', 'Ease in')}</option>
              <option value="ease-out">${L('تباطؤ', 'Ease out')}</option>
              <option value="ease-in-out">${L('تسارع ثم تباطؤ', 'Ease in-out')}</option>
            </select>
            <span class="tl-props" id="tl-props" title="${L('الخصائص اللي بتتحرك بين الإطارين', 'Which properties animate between the frames')}">
              <span class="tl-props-label">${L('بيتحرك:', 'Animates:')}</span>
              ${[['position', L('موضع', 'Position')], ['size', L('مقاس', 'Size')], ['opacity', L('شفافية', 'Opacity')], ['rotation', L('دوران', 'Rotation')], ['scale', L('تحجيم', 'Scale')], ['color', L('لون', 'Color')]]
    .map(([g, label]) => `<button class="tl-prop ${this.tweenProps.includes(g) ? 'on' : ''}" data-prop="${g}" aria-pressed="${this.tweenProps.includes(g)}">${label}</button>`).join('')}
            </span>
            <button class="chip" id="tl-tween" ${store.frames().length >= 2 ? '' : 'disabled'}>${L('انتقال', 'Tween')}</button>
          </div>
          <div class="tl-group">
            <span class="tl-glabel">${L('تشغيل', 'Play')}</span>
            <button class="chip primary" id="tl-play">${this.playing ? L('إيقاف', 'Stop') : L('تشغيل', 'Play')}</button>
            <button class="chip" id="tl-preview" title="${L('معاينة كبيرة بملء الشاشة — الأنيميشن من غير واجهة', 'Big full-screen preview — the animation without the editor')}">${L('معاينة كبيرة', 'Big preview')}</button>
            <label class="tl-loop" title="${L('تشغيل متكرر', 'Loop playback')}">
              <input type="checkbox" id="tl-loop" ${this.loopPlayback ? 'checked' : ''} /> ${L('تكرار', 'Loop')}
            </label>
            <label class="tl-grain" title="${L('حبيبات متحركة على كل إطار — بتتحرك مع الأنيميشن، مش فلتر ثابت', 'Animated grain on every frame — it moves with the animation, unlike a static filter')}">
              ${L('حبيبات متحركة', 'Animated grain')}
              <input type="range" id="tl-grain" min="0" max="100" value="${Math.round(Number(store.doc.fxGrain) || 0)}" />
              <span id="tl-grain-val">${Math.round(Number(store.doc.fxGrain) || 0)}</span>
            </label>
            <select class="tl-ease" id="tl-vres" title="${L('دقة الفيديو', 'Video resolution')}">
              <option value="0.5">${L('نص', 'Half')}</option>
              <option value="0.75">75%</option>
              <option value="1" selected>${L('كامل', 'Full')}</option>
            </select>
            <button class="chip" id="tl-video" ${store.frames().length >= 2 && videoSupported() ? '' : 'disabled'}
              title="${videoSupported() ? L('بيسجّل الإطارات كفيديو WebM من غير صوت', 'Records the frames as a WebM video, no audio') : L('المتصفح ده مش بيدعم تسجيل الفيديو', 'This browser cannot record video')}">${L('فيديو WebM', 'WebM video')}</button>
            <select class="tl-ease" id="tl-mp4-q" title="${L('جودة الـMP4 (رقم أعلى = ملف أصغر)', 'MP4 quality (higher number = smaller file)')}">
              <option value="20">${L('عالي', 'High')}</option>
              <option value="26" selected>${L('متوسط', 'Balanced')}</option>
              <option value="32">${L('صغير', 'Small')}</option>
            </select>
            <button class="chip" id="tl-mp4" ${store.frames().length >= 1 ? '' : 'disabled'}
              title="${L('MP4 حقيقي (H.264) — أول مرة بينزّل محرّك ٣٣MB', 'Real MP4 (H.264) — the first run downloads a 33 MB engine')}">MP4</button>
            <button class="chip" id="tl-mp4-resume" hidden
              title="${L('فيه تصدير MP4 وقف — يكمّل من آخر إطار اتعمل', 'An MP4 export stopped — continue from the last finished frame')}">${L('كمّل التصدير', 'Resume export')}</button>
            <button class="chip" id="tl-gif" ${store.frames().length >= 1 ? '' : 'disabled'}
              title="${L('GIF متحرك بكل الإطارات — ٢٥٦ لون', 'Animated GIF of every frame — 256 colours')}">${L('GIF متحرك', 'Animated GIF')}</button>
            <span class="small-note" id="tl-video-note">${(() => {
              const n = store.frames().length;
              if (n < 2) return L('الفيديو محتاج إطارين على الأقل — زوّد إطار من الخط الزمني', 'Video needs at least two frames — add one on the timeline');
              if (!videoSupported()) return L('المتصفح ده مش بيدعم تسجيل الفيديو — MP4 وGIF لسه شغالين', 'This browser cannot record video — MP4 and GIF still work');
              return '';
            })()}</span>
          </div>
          <div class="tl-group">
            <span class="tl-glabel">${L('تأثير على كل الإطارات', 'Effect on every frame')}</span>
            <label class="small-note">${L('سطوع', 'Bright')} <input type="number" id="tl-fx-b" style="width:62px" min="-100" max="100" value="0"></label>
            <label class="small-note">${L('تباين', 'Contrast')} <input type="number" id="tl-fx-c" style="width:62px" min="-100" max="100" value="0"></label>
            <label class="small-note">${L('تشبع', 'Saturation')} <input type="number" id="tl-fx-s" style="width:62px" min="-100" max="100" value="0"></label>
            <button class="chip" id="tl-fx-apply" ${store.frames().length >= 1 ? '' : 'disabled'}>${L('طبّق', 'Apply')}</button>
            <button class="chip" id="tl-fx-reset">${L('رجّع', 'Reset')}</button>
            <select id="tl-look" class="tl-track-num" title="${L('لوك لون جاهز على كل الإطارات', 'A ready colour look on every frame')}">
              ${LOOKS.map((l) => `<option value="${l.id}" ${l.id === (this.timelineLookId || LOOKS[0].id) ? 'selected' : ''}>${ar ? l.ar : l.en}</option>`).join('')}
            </select>
            <button class="chip" id="tl-look-apply" ${store.frames().length >= 1 ? '' : 'disabled'}>${L('لوك على الكل', 'Look on all')}</button>
          </div>
          ${waveTrack ? `<canvas id="tl-wave" data-wave-track="${esc(waveTrack.id)}" width="900" height="44" style="width:100%;height:44px;display:block;border-radius:8px;background:rgba(0,0,0,.25);margin:4px 0"></canvas>` : ''}
          <div class="tl-group">
            <span class="tl-glabel">${L('الصوت', 'Audio')}</span>
            ${audioTracks.length ? audioTracks.map((t, i) => `
              <span class="tl-track" data-track="${t.id}">
                <span class="small-note">${esc(t.name)}</span>
                <canvas class="tl-track-wave" data-track-wave="${t.id}" width="180" height="20" style="width:180px;height:20px;border-radius:5px;background:rgba(0,0,0,.25)"></canvas>
                <input type="range" class="tl-track-vol" data-track-vol="${t.id}" min="0" max="100" value="${Math.round((t.volume ?? 1) * 100)}" title="${L('مستوى المسار', 'Track volume')}">
                <label class="small-note">${L('من', 'from')}
                  <input type="number" class="tl-track-num" data-track-t0="${t.id}" style="width:64px" min="0" step="0.1" value="${((t.trimStart || 0) / 1000).toFixed(1)}">s
                </label>
                <label class="small-note">${L('لـ', 'to')}
                  <input type="number" class="tl-track-num" data-track-t1="${t.id}" style="width:64px" min="0" step="0.1" value="${t.trimEnd == null ? ((t.duration || 0) / 1000).toFixed(1) : (t.trimEnd / 1000).toFixed(1)}">s
                </label>
                <label class="small-note">${L('يبدأ', 'starts')}
                  <input type="number" class="tl-track-num" data-track-off="${t.id}" style="width:52px" min="0" step="0.1" value="${((t.offsetMs || 0) / 1000).toFixed(1)}">s
                </label>
                <label class="small-note">${L('تلاشي', 'fade')}
                  <input type="number" class="tl-track-num" data-track-fi="${t.id}" style="width:52px" min="0" step="0.1" value="${((t.fadeIn || 0) / 1000).toFixed(1)}">s
                </label>
                <label class="small-note">${L('خروج', 'out')}
                  <input type="number" class="tl-track-num" data-track-fo="${t.id}" style="width:52px" min="0" step="0.1" value="${((t.fadeOut || 0) / 1000).toFixed(1)}">s
                </label>
                <button class="chip" data-track-del="${t.id}">${L('شيل', 'Remove')}</button>
              </span>`).join('') : `<span class="small-note" id="tl-audio-name">${L('مفيش صوت', 'No audio')}</span>`}
            <button class="chip" id="tl-audio-pick" ${audioTracks.length >= 4 ? 'disabled' : ''}>${audioTracks.length ? L('أضف مسار', 'Add a track') : L('اختار ملف صوت', 'Pick an audio file')}</button>
            <input type="file" id="tl-audio-file" accept="audio/*" hidden>
          </div>
        </div>
        <div class="tl-strip">${strip}</div>
      </div>`;
    this.drawFrameThumbs(host);
    host.querySelectorAll('[data-frame]').forEach((b) => b.addEventListener('click', () => {
      const r = store.applyFrame(Number(b.dataset.frame));
      if (r.ok) { this.ui.toast('frameApplied'); this.renderBottom(); }
    }));
    host.querySelector('#tl-add').addEventListener('click', () => {
      store.saveCurrentFrame();
      store.addFrame();
      this.renderBottom();
    });
    host.querySelector('#tl-dup').addEventListener('click', () => {
      const r = store.duplicateFrame(active);
      this.ui.toast(r.ok ? 'frameDuplicated' : (r.reason || 'noFrame'));
      this.renderBottom();
    });
    const moveL = host.querySelector('#tl-move-l');
    const moveR = host.querySelector('#tl-move-r');
    if (moveL) moveL.addEventListener('click', () => {
      const r = store.moveFrame(store.activeFrame ?? 0, -1);
      this.ui.toast(r.ok ? 'frameMoved' : (r.reason || 'noFrame'));
      this.renderBottom();
    });
    if (moveR) moveR.addEventListener('click', () => {
      const r = store.moveFrame(store.activeFrame ?? 0, 1);
      this.ui.toast(r.ok ? 'frameMoved' : (r.reason || 'noFrame'));
      this.renderBottom();
    });
    host.querySelector('#tl-del').addEventListener('click', () => {
      const r = store.deleteFrame(active);
      this.ui.toast(r.ok ? 'frameDeleted' : (r.reason || 'noFrame'));
      this.renderBottom();
    });
    host.querySelector('#tl-save').addEventListener('click', () => {
      const r = store.saveCurrentFrame();
      this.ui.toast(r.ok ? 'frameSaved' : (r.reason || 'noFrame'));
    });
    host.querySelectorAll('.tl-prop').forEach((b) => b.addEventListener('click', () => {
      const g = b.dataset.prop;
      const i = this.tweenProps.indexOf(g);
      if (i >= 0) {
        if (this.tweenProps.length === 1) { this.ui.toast('needOneProp'); return; }
        this.tweenProps.splice(i, 1);
      } else this.tweenProps.push(g);
      b.classList.toggle('on', i < 0);
      b.setAttribute('aria-pressed', String(i < 0));
    }));
    const tweenBtn = host.querySelector('#tl-tween');
    if (tweenBtn && !tweenBtn.disabled) tweenBtn.addEventListener('click', () => {
      const total = store.frames().length;
      const from = Math.max(0, Math.min(active, total - 2));
      const easing = host.querySelector('#tl-ease')?.value || 'linear';
      const r = store.tweenFrames(from, from + 1, 4, easing, this.tweenProps);
      this.ui.toast(r.ok ? 'framesTweened' : (r.reason || 'noFrame'));
      this.renderBottom();
    });
    const nameInput = host.querySelector('#tl-name');
    if (nameInput) nameInput.addEventListener('change', () => {
      const r = store.renameFrame(store.activeFrame ?? 0, nameInput.value);
      if (r.ok) { this.ui.toast('frameRenamed'); this.renderBottom(); }
      else this.ui.toast(r.reason || 'emptyName');
    });
    const durInput = host.querySelector('#tl-dur');
    if (durInput) durInput.addEventListener('change', () => {
      const r = store.setFrameDuration(store.activeFrame ?? 0, durInput.value);
      if (r.ok) durInput.value = r.duration;
      this.drawFrameThumbs(host);
    });
    const grainInput = host.querySelector('#tl-grain');
    if (grainInput) {
      const out = host.querySelector('#tl-grain-val');
      grainInput.addEventListener('input', () => {
        const v = Math.max(0, Math.min(100, Math.round(Number(grainInput.value) || 0)));
        store.doc.fxGrain = v;
        if (out) out.textContent = String(v);
      });
      // Committed on release, like every other slider: one undo step per gesture, not per pixel.
      grainInput.addEventListener('change', () => {
        store.commit('fxGrain');
      });
    }
    const videoBtn = host.querySelector('#tl-video');
    if (videoBtn && !videoBtn.disabled) videoBtn.addEventListener('click', async () => {
      const note = host.querySelector('#tl-video-note');
      videoBtn.disabled = true;
      if (note) note.textContent = (getLang() === 'ar') ? 'بيسجّل…' : 'Recording…';
      const r = await exportFramesVideo(store, {
        fps: 6,
        scale: Number(host.querySelector('#tl-vres')?.value) || 1,
        transition: host.querySelector('#tl-transition')?.value || 'none',
        steps: 3,
        perFrame: true,
        onProgress: (i, total) => { if (note) note.textContent = `${(getLang() === 'ar') ? 'بيسجّل' : 'Recording'} ${i}/${total}`; }
      });
      if (r.ok) {
        downloadBlob(r.blob, `${(store.doc.name || 'pixexls').replace(/[^\w؀-ۿ-]+/g, '-')}.webm`);
        this.ui.toast('videoExported');
        notify(getLang() === 'ar' ? 'الفيديو جاهز' : 'Your video is ready', `${(r.bytes / 1024).toFixed(0)} KB · ${dims(r.width, r.height)} · WebM`, { tag: 'export-webm' });
        if (note) note.textContent = `${(r.bytes / 1024).toFixed(0)} KB · ${dims(r.width, r.height)} · WebM`;
      } else {
        this.ui.toast(r.reason === 'noVideoSupport' ? 'noVideoSupport' : (r.reason || 'needTwoFrames'));
        if (note) note.textContent = (getLang() === 'ar') ? 'التصدير فشل' : 'Export failed';
      }
      videoBtn.disabled = false;
    });
    const gifBtn = host.querySelector('#tl-gif');
    if (gifBtn && !gifBtn.disabled) gifBtn.addEventListener('click', async () => {
      const note = host.querySelector('#tl-video-note');
      gifBtn.disabled = true;
      if (note) note.textContent = (getLang() === 'ar') ? 'بيكتب GIF…' : 'Writing GIF…';
      const r = await exportFramesGif(store, { scale: Number(host.querySelector('#tl-vres')?.value) || 1 });
      if (r.ok) {
        downloadBlob(r.blob, `${(store.doc.name || 'pixexls').replace(/[^\w؀-ۿ-]+/g, '-')}.gif`);
        this.ui.toast('gifExported');
        notify(getLang() === 'ar' ? 'الـGIF جاهز' : 'Your GIF is ready', `${(r.bytes / 1024).toFixed(0)} KB · ${r.frames} إطار`, { tag: 'export-gif' });
        if (note) note.textContent = `${(r.bytes / 1024).toFixed(0)} KB · ${dims(r.width, r.height)} · ${r.frames} إطار · GIF`;
      } else {
        this.ui.toast(r.reason || 'noFrames');
        if (note) note.textContent = (getLang() === 'ar') ? 'التصدير فشل' : 'Export failed';
      }
      gifBtn.disabled = false;
    });
    const fxApply = host.querySelector('#tl-fx-apply');
    if (fxApply) fxApply.addEventListener('click', () => {
      const patch = {
        brightness: Number(host.querySelector('#tl-fx-b')?.value) || 0,
        contrast: Number(host.querySelector('#tl-fx-c')?.value) || 0,
        saturation: Number(host.querySelector('#tl-fx-s')?.value) || 0
      };
      const r = store.applyAdjustToAllFrames(patch);
      this.ui.toast(r.ok ? 'fxAllFrames' : (r.reason || 'noAdjust'));
      this.renderBottom();
    });
    host.querySelector('#tl-fx-reset')?.addEventListener('click', () => {
      store.applyAdjustToAllFrames({ brightness: 0, contrast: 0, saturation: 0 });
      this.ui.toast('fxAllFrames');
      this.renderBottom();
    });
    host.querySelector('#tl-look-apply')?.addEventListener('click', () => {
      const id = host.querySelector('#tl-look')?.value;
      const r = store.applyLookToAllFrames(id);
      if (!r.ok) { this.ui.toast(r.reason || 'noAdjust'); return; }
      this.timelineLookId = id;
      this.ui.toast('fxAllFrames');
      this.renderBottom();
    });
    const wave = host.querySelector('#tl-wave');
    if (wave && waveTrack) {
      const cv = wave;
      const fit = () => { cv.width = Math.max(320, Math.round(cv.clientWidth || 900)); };
      fit();
      const liveWaveTrack = () => store.audioTracks().find((t) => t.id === this.waveTrackId) || null;
      // Name the track on the canvas itself: a second row would shift the whole panel.
      const drawBig = (audio) => {
        drawWaveform(cv, audio).then(() => {
          const c = cv.getContext('2d');
          c.save();
          c.fillStyle = 'rgba(255,255,255,.55)';
          c.font = '11px sans-serif';
          c.textAlign = 'left';
          c.textBaseline = 'top';
          c.fillText(String(audio.name || ''), 6, 4);
          c.restore();
        });
      };
      drawBig(waveTrack);
      // Drag the trim handles on the waveform. The store is only touched on pointerup:
      // committing on every move would re-render the dock and replace this canvas
      // mid-drag, which is exactly how a drag loses its element.
      let drag = null;
      const fractionAt = (e) => {
        const r = cv.getBoundingClientRect();
        if (!r.width) return 0;
        return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      };
      const preview = () => {
        const a = liveWaveTrack();
        if (!a || !drag) return;
        const total = Number(a.duration) || 0;
        if (!total) return;
        const ms = Math.round(fractionAt(drag.last) * total);
        if (drag.handle === 'start') drag.trimStart = Math.max(0, Math.min(ms, (drag.trimEnd ?? total) - 100));
        else drag.trimEnd = Math.max(Math.min(ms, total), (drag.trimStart || 0) + 100);
        const inputs = host.querySelectorAll(`[data-track-t0="${a.id}"], [data-track-t1="${a.id}"]`);
        if (inputs[0]) inputs[0].value = (drag.trimStart / 1000).toFixed(1);
        if (inputs[1]) inputs[1].value = (drag.trimEnd / 1000).toFixed(1);
        drawBig({ ...a, trimStart: drag.trimStart, trimEnd: drag.trimEnd });
      };
      cv.style.cursor = 'ew-resize';
      cv.style.touchAction = 'none';
      cv.addEventListener('pointerdown', (e) => {
        const a = liveWaveTrack();
        if (!a) return;
        const total = Number(a.duration) || 1;
        const f = fractionAt(e);
        const startF = (a.trimStart || 0) / total;
        const endF = a.trimEnd == null ? 1 : a.trimEnd / total;
        drag = {
          handle: Math.abs(f - startF) <= Math.abs(f - endF) ? 'start' : 'end',
          trimStart: a.trimStart || 0,
          trimEnd: a.trimEnd == null ? (a.duration || 0) : a.trimEnd,
          last: e
        };
        try { cv.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
        preview();
      });
      cv.addEventListener('pointermove', (e) => { if (drag) { drag.last = e; preview(); } });
      const commit = () => {
        if (!drag) return;
        const pending = { trimStart: drag.trimStart, trimEnd: drag.trimEnd };
        const id = this.waveTrackId;
        drag = null;
        const r = store.setAudioEdits(pending, id);
        if (!r.ok) this.ui.toast(r.reason || 'noAudio');
        this.renderBottom();
      };
      cv.addEventListener('pointerup', commit);
      cv.addEventListener('pointercancel', commit);
    }
    const audioPick = host.querySelector('#tl-audio-pick');
    const audioFile = host.querySelector('#tl-audio-file');
    audioPick?.addEventListener('click', () => audioFile?.click());
    audioFile?.addEventListener('change', () => {
      const file = audioFile.files && audioFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const src = String(reader.result || '');
        // The duration is needed for trimming, so decode it once on attach.
        let duration = 0;
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          const ctx = new AC();
          const buf = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
          duration = Math.round(buf.duration * 1000);
          ctx.close();
        } catch { duration = 0; }
        const existing = store.audioTracks().length;
        const r = existing
          ? store.addAudioTrack({ src, name: file.name, type: file.type, duration })
          : store.setAudio({ src, name: file.name, type: file.type, duration });
        if (!r.ok) { this.ui.toast(r.reason || 'notAudio'); return; }
        this.ui.toast('audioSet');
        this.renderBottom();
      };
      reader.readAsDataURL(file);
    });

    host.querySelectorAll('[data-track-wave]').forEach((cv) => {
      const track = store.audioTracks().find((t) => t.id === cv.getAttribute('data-track-wave'));
      if (!track) return;
      drawWaveform(cv, track);
      // Every track's mini waveform drags its own trim handles, same rule as the big one:
      // preview on move, write to the store once on pointerup so the dock is not
      // re-rendered out from under the pointer mid-drag.
      const trackId = track.id;
      let drag = null;
      const fractionAt = (e) => {
        const r = cv.getBoundingClientRect();
        if (!r.width) return 0;
        return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      };
      const preview = () => {
        const live = store.audioTracks().find((t) => t.id === trackId);
        if (!live || !drag) return;
        const total = Number(live.duration) || 0;
        if (!total) return;
        const ms = Math.round(fractionAt(drag.last) * total);
        if (drag.handle === 'start') drag.trimStart = Math.max(0, Math.min(ms, (drag.trimEnd ?? total) - 100));
        else drag.trimEnd = Math.max(Math.min(ms, total), (drag.trimStart || 0) + 100);
        const t0 = host.querySelector(`[data-track-t0="${trackId}"]`);
        const t1 = host.querySelector(`[data-track-t1="${trackId}"]`);
        if (t0) t0.value = (drag.trimStart / 1000).toFixed(1);
        if (t1) t1.value = (drag.trimEnd / 1000).toFixed(1);
        drawWaveform(cv, { ...live, trimStart: drag.trimStart, trimEnd: drag.trimEnd });
      };
      cv.style.cursor = 'ew-resize';
      cv.style.touchAction = 'none';
      cv.title = L('اسحب الطرفين للقص', 'Drag the ends to trim');
      cv.addEventListener('pointerdown', (e) => {
        const live = store.audioTracks().find((t) => t.id === trackId);
        if (!live) return;
        // Picking a track here is what puts it on the big waveform (no extra row in the panel).
        if (this.waveTrackId !== trackId) {
          this.waveTrackId = trackId;
          const big = host.querySelector('#tl-wave');
          if (big) {
            drawWaveform(big, live).then(() => {
              const c = big.getContext('2d');
              c.save();
              c.fillStyle = 'rgba(255,255,255,.55)';
              c.font = '11px sans-serif';
              c.textBaseline = 'top';
              c.fillText(String(live.name || ''), 6, 4);
              c.restore();
            });
          }
        }
        const total = Number(live.duration) || 1;
        const f = fractionAt(e);
        const startF = (live.trimStart || 0) / total;
        const endF = live.trimEnd == null ? 1 : live.trimEnd / total;
        drag = {
          handle: Math.abs(f - startF) <= Math.abs(f - endF) ? 'start' : 'end',
          trimStart: live.trimStart || 0,
          trimEnd: live.trimEnd == null ? (Number(live.duration) || 0) : live.trimEnd,
          last: e
        };
        try { cv.setPointerCapture?.(e.pointerId); } catch (err) { /* synthetic pointer */ }
        preview();
      });
      cv.addEventListener('pointermove', (e) => { if (drag) { drag.last = e; preview(); } });
      const commit = () => {
        if (!drag) return;
        const pending = { trimStart: drag.trimStart, trimEnd: drag.trimEnd };
        drag = null;
        const r = store.setAudioEdits(pending, trackId);
        if (!r.ok) this.ui.toast(r.reason === 'emptyRange' ? 'audioEmptyRange' : (r.reason || 'noAudio'));
        this.renderBottom();
      };
      cv.addEventListener('pointerup', commit);
      cv.addEventListener('pointercancel', commit);
    });
    host.querySelectorAll('[data-track-vol]').forEach((el) => el.addEventListener('input', () => {
      store.setAudioVolume(Number(el.value) / 100, el.dataset.trackVol);
    }));
    host.querySelectorAll('[data-track-del]').forEach((el) => el.addEventListener('click', () => {
      store.removeAudioTrack(el.dataset.trackDel);
      this.renderBottom();
    }));
    const bindTrackEdit = (attr, key) => {
      host.querySelectorAll(`[data-track-${attr}]`).forEach((el) => el.addEventListener('change', () => {
        const trackId = el.getAttribute(`data-track-${attr}`);
        const value = Number(el.value);
        const patch = {};
        patch[key] = Number.isFinite(value) ? Math.max(0, Math.round(value * 1000)) : null;
        const r = store.setAudioEdits(patch, trackId);
        if (!r.ok) { this.ui.toast(r.reason === 'emptyRange' ? 'audioEmptyRange' : (r.reason || 'noAudio')); }
        this.renderBottom();
      }));
    };
    bindTrackEdit('t0', 'trimStart');
    bindTrackEdit('t1', 'trimEnd');
    bindTrackEdit('fi', 'fadeIn');
    bindTrackEdit('fo', 'fadeOut');
    bindTrackEdit('off', 'offsetMs');
    const mp4Btn = host.querySelector('#tl-mp4');
    const mp4Resume = host.querySelector('#tl-mp4-resume');
    const mp4Q = host.querySelector('#tl-mp4-q');
    if (mp4Q) {
      try { mp4Q.value = String(Math.max(12, Math.min(40, Number(localStorage.getItem('pixexls.mp4Crf')) || 26))); } catch { /* private mode */ }
      mp4Q.addEventListener('change', () => {
        try { localStorage.setItem('pixexls.mp4Crf', String(Number(mp4Q.value) || 26)); } catch { /* private mode */ }
      });
    }
    const timelineMs = () => Math.round(store.frames().reduce((sum, f) => sum + Math.max(20, Number(f.duration) || 200), 0));
    // The export runs on its own turn budget (see export-job.js): the page keeps answering
    // clicks, the progress lands in the note, and a job that stopped is picked up here.
    const runMp4 = async (resumeJob = null) => {
      const note = host.querySelector('#tl-video-note');
      const ar = getLang() === 'ar';
      const { keepAwake, releaseAwake } = await import('../engines/export-job.js');
      const { exportFramesMp4 } = await import('../engines/mp4-engine.js');
      const lock = await keepAwake();
      const { mp4EngineCached } = await import('../engines/mp4-engine.js');
      if (!isOnline() && !mp4EngineCached()) {
        if (note) note.textContent = ar ? 'أوفلاين — محرك MP4 (٣٣MB) محتاج نت أول مرة' : 'Offline — the MP4 engine (33 MB) needs a connection the first time';
        await releaseAwake(lock);
        return;
      }
      mp4Btn.disabled = true;
      if (mp4Resume) { mp4Resume.disabled = true; mp4Resume.hidden = true; }
      const label = mp4Btn.textContent;
      mp4Btn.textContent = ar ? 'بيتصدّر…' : 'Exporting…';
      if (note) note.textContent = ar ? 'أول مرة هينزّل محرك الفيديو (~٣٥ ميجا) مرة واحدة بس…' : 'The first run downloads the video engine (~35 MB), once only…';
      let crf = 26;
      try { crf = Math.max(12, Math.min(40, Number(localStorage.getItem('pixexls.mp4Crf')) || 26)); } catch { /* private mode */ }
      // Every export goes through the one queue (req. 116): one long job at a time, one place
      // showing it, and a record that survives a reload.
      let lastNoteAt = 0;
      let lastPct = -1;
      // The browser's own H.264 encoder plus our own MP4 writer: no download, nothing to block. The
      // ffmpeg path below stays as the fallback for a browser without WebCodecs.
      let webcodecs = null;
      try {
        const mod = await import('../engines/mp4-webcodecs.js');
        if (mod.webcodecsMp4Supported()) webcodecs = mod;
      } catch { /* fall back to the engine below */ }
      if (webcodecs) {
        if (note) note.textContent = ar ? 'بيترمّز MP4 على الجهاز…' : 'Encoding the MP4 on this device…';
        const res = await runQueued({ kind: 'export', label: ar ? 'تصدير MP4' : 'MP4 export', run: () => webcodecs.exportMp4WebCodecs(store, {
          scale: Number(host.querySelector('#tl-vres')?.value) || 1,
          fps: 30,
          onProgress: (done, total) => { if (note && total) note.textContent = `${Math.min(100, Math.round((done / total) * 100))}% · ${done}/${total} ${ar ? 'إطار' : 'frames'}`; }
        }) });
        await releaseAwake(lock);
        mp4Btn.textContent = label;
        mp4Btn.disabled = false;
        if (mp4Resume) mp4Resume.disabled = false;
        if (res && res.ok) {
          downloadBlob(res.blob, `${(store.doc.name || 'pixexls').replace(/[^\w\u0600-\u06FF-]+/g, '-')}.mp4`);
          const mb = (res.bytes / 1048576).toFixed(1);
          this.ui.toast(ar ? 'الـMP4 جاهز' : 'Your MP4 is ready');
          if (note) note.textContent = `${mb} MB · ${dims(res.width, res.height)} · ${res.fps}fps · MP4 · ${res.ms}ms`;
          notify(ar ? 'الـMP4 جاهز' : 'Your MP4 is ready', `${mb} MB · ${dims(res.width, res.height)}`, { tag: 'export-mp4' });
        } else {
          this.ui.toast(ar ? 'تصدير MP4 فشل' : 'MP4 export failed');
          if (note) note.textContent = `${ar ? 'فشل: ' : 'Failed: '}${(res && (res.reason || res.message)) || 'unknown'}`;
        }
        return;
      }
      const r = await runQueued({ kind: 'export', label: ar ? 'تصدير MP4' : 'MP4 export', run: () => exportFramesMp4(store, {
        scale: resumeJob ? (Number(resumeJob.params?.scale) || 1) : (Number(host.querySelector('#tl-vres')?.value) || 1),
        crf: resumeJob ? (Number(resumeJob.params?.crf) || crf) : crf,
        resumeJob,
        onStatus: (state, info) => {
          if (!note) return;
          if (state === 'downloading') {
            // One DOM write per percent, not per chunk: the reader fires hundreds of them.
            const pct = info && info.pct != null ? Math.round(info.pct * 100) : null;
            const now = Date.now();
            if (pct != null && pct === lastPct && now - lastNoteAt < 400) return;
            if (pct == null && now - lastNoteAt < 300) return;
            lastPct = pct == null ? -1 : pct;
            lastNoteAt = now;
            const gotMb = info && info.got ? (info.got / 1048576).toFixed(1) : null;
            const totalMb = info && info.total ? (info.total / 1048576).toFixed(0) : '35';
            if (pct != null) {
              note.textContent = ar
                ? `بينزّل محرك الفيديو (${totalMb}MB) — ${pct}% · مرة واحدة بس`
                : `Downloading the video engine (${totalMb} MB) — ${pct}% · once only`;
            } else {
              note.textContent = ar
                ? `بينزّل محرك الفيديو — ${gotMb || '0'}MB لحد دلوقتي · مرة واحدة بس`
                : `Downloading the video engine — ${gotMb || '0'} MB so far · once only`;
            }
          }
          if (state === 'starting') note.textContent = ar ? 'بيبدأ المحرّك…' : 'Starting the engine…';
          if (state === 'encoding') note.textContent = ar ? 'بيترمّز MP4…' : 'Encoding MP4…';
        },
        onProgress: (done, total) => {
          if (!note || !total) return;
          const pct = Math.min(100, Math.round((done / total) * 100));
          note.textContent = `${pct}% · ${done}/${total} ${ar ? 'إطار' : 'frames'}`;
        }
      }) });
      await releaseAwake(lock);
      mp4Btn.textContent = label;
      if (r.ok) {
        downloadBlob(r.blob, `${(store.doc.name || 'pixexls').replace(/[^\w؀-ۿ-]+/g, '-')}.mp4`);
        notify(getLang() === 'ar' ? 'الـMP4 جاهز' : 'Your MP4 is ready', `${(r.bytes / 1024).toFixed(0)} KB · ${dims(r.width, r.height)}`, { tag: 'export-mp4' });
        this.ui.toast('mp4Exported');
        if (note) note.textContent = `${(r.bytes / 1024).toFixed(0)} KB · ${dims(r.width, r.height)} · ${r.fps}fps · MP4`;
      } else if (r.reason === 'aborted') {
        if (note) note.textContent = ar ? 'التصدير وقف — تقدر تكمّل من اللي اتعمل' : 'Export stopped — you can resume from where it got to';
        if (mp4Resume) mp4Resume.hidden = false;
      } else if (r.reason === 'engineBlocked') {
        // The honest one: our own policy refuses third-party scripts, so the 33 MB engine cannot be
        // imported at all. Saying "check your connection" here would send the user after nothing.
        this.ui.toast(ar ? 'محرك MP4 مش مسموح بتحميله من سيرفر خارجي' : 'The MP4 engine cannot be loaded from an outside server');
        if (note) note.textContent = ar
          ? 'محرك MP4 (٣٣MB) بيتحمّل من سيرفر خارجي، وسياسة الأمان عندنا بتمنع أي سكربت من بره — فالتصدير ده مقفول دلوقتي. صدّر WebM (من غير أي تحميل) وهو شغال.'
          : 'The MP4 engine (33 MB) comes from an outside server and our security policy blocks any third-party script, so this export is closed for now. WebM export works and needs no download.';
      } else if (r.reason === 'engineUnavailable') {
        this.ui.toast('mp4NeedsNetwork');
        if (note) note.textContent = ar ? 'المحرك محتاج نت أول مرة — جرّب تاني لما الشبكة ترجع' : 'The engine needs a connection the first time — try again when it is back';
        // Recovery (req. 347): when the network returns, fetch the engine in the background so the
        // next press of MP4 is not the slow one.
        retryOnReconnect('mp4-engine', async () => {
          const { loadMp4Engine } = await import('../engines/mp4-engine.js');
          await loadMp4Engine();
        });
      } else if (r.reason === 'emptyRender') {
        // The file would have been a valid, correctly sized, entirely black MP4 — so it is not called
        // an export. The reason is the real one: whatever made the frame render fail.
        this.ui.toast(ar ? 'التصدير طلع فاضي — الإطارات مرسمتش' : 'The export came out empty — the frames did not render');
        if (note) note.textContent = ar
          ? `التصدير طلع فاضي (${r.frames || 0} إطار كله خلفية) — السبب: ${r.message || 'رسم الإطار فشل'}`
          : `The export came out empty (${r.frames || 0} frames, all background) — reason: ${r.message || 'frame render failed'}`;
      } else {
        this.ui.toast(r.reason || 'noFrames');
        if (note) note.textContent = ar ? 'تصدير MP4 فشل' : 'MP4 export failed';
      }
      mp4Btn.disabled = false;
      if (mp4Resume) mp4Resume.disabled = false;
    };
    if (mp4Btn && !mp4Btn.disabled) mp4Btn.addEventListener('click', () => runMp4(null));
    if (mp4Resume) {
      (async () => {
        try {
          const { jobLatest } = await import('../engines/export-job.js');
          const job = await jobLatest({ timelineMs: timelineMs() });
          if (!job) return;
          mp4Resume.hidden = false;
          const ar2 = getLang() === 'ar';
          mp4Resume.textContent = `${ar2 ? 'كمّل التصدير' : 'Resume export'} ${job.params?.total ? `(${job.params.total} ${ar2 ? 'إطار' : 'frames'})` : ''}`;
          mp4Resume.addEventListener('click', () => runMp4(job));
        } catch { /* no IndexedDB, no resume chip */ }
      })();
    }
    const keyNote = host.querySelector('#tl-key-note');
    const showKeys = () => {
      if (!keyNote) return;
      const info = store.layerKeyInfo();
      if (!info.ok) { keyNote.textContent = ar ? 'اختار طبقة الأول' : 'Select a layer first'; return; }
      const times = info.keys.map((t, i) => `${(t / 1000).toFixed(2)}s${info.eases && info.eases[i] && info.eases[i] !== 'linear' ? ` (${info.eases[i]})` : ''}`).join(' · ');
      keyNote.textContent = info.count
        ? `${info.name}: ${info.count} ${ar ? 'مفتاح' : 'keys'} — ${times}`
        : (ar ? 'الطبقة دي مالهاش مفاتيح' : 'This layer has no keys');
    };
    const easeSel = host.querySelector('#tl-key-ease');
    const customBezier = () => {
      const raw = window.prompt(ar ? 'منحنى مخصّص: أربع أرقام بين 0 و1 (x1,y1,x2,y2)' : 'Custom curve: four numbers between 0 and 1 (x1,y1,x2,y2)', '0.4,0,0.2,1');
      if (!raw) return null;
      const parts = raw.split(',').map((v) => Number(v.trim()));
      if (parts.length !== 4 || parts.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) return null;
      return parts;
    };
    const rerenderKeys = () => {
      const track = host.querySelector('#tl-keytrack');
      if (!track) return;
      const info = store.layerKeyInfo();
      const total = Math.max(1, store.timelineMs());
      if (!info.ok || !info.count) {
        track.innerHTML = `<span class="small-note">${ar ? 'مفاتيح الطبقة المختارة هتظهر هنا على التراك' : 'The selected layer\'s keys show up here'}</span>`;
        return;
      }
      const shapes = { linear: 'dot-round', 'ease-in': 'dot-square', 'ease-out': 'dot-diamond', 'ease-in-out': 'dot-round-square', bezier: 'dot-tri' };
      track.innerHTML = info.keys.map((t, i) => {
        const pct = Math.min(100, (t / total) * 100);
        const ease = info.eases[i] || 'linear';
        return `<button class="tl-keydot ${shapes[ease] || 'dot-round'}" data-keyt="${t}" style="inset-inline-start:${pct}%" title="${(t / 1000).toFixed(2)}s · ${ease}"></button>`;
      }).join('') + `<span class="small-note" id="tl-keytime">${ar ? 'الزمن' : 'Time'}: ${(((store.keyTimeMs ?? 0) / 1000)).toFixed(2)}s</span>`;
      track.querySelectorAll('[data-keyt]').forEach((dot) => {
        const t = Number(dot.dataset.keyt) || 0;
        // One tap moves the playhead onto that key; a long press deletes that one key.
        dot.addEventListener('click', () => {
          store.setKeyTime(t);
          const el = host.querySelector('#tl-keytime');
          if (el) el.textContent = `${ar ? 'الزمن' : 'Time'}: ${(t / 1000).toFixed(2)}s`;
        });
        let holdTimer = 0;
        const startHold = () => { holdTimer = setTimeout(() => { store.removeLayerKey(null, t); rerenderKeys(); showKeys(); }, 550); };
        const cancelHold = () => clearTimeout(holdTimer);
        dot.addEventListener('pointerdown', startHold);
        dot.addEventListener('pointerup', cancelHold);
        dot.addEventListener('pointerleave', cancelHold);
        dot.addEventListener('contextmenu', (e) => { e.preventDefault(); store.removeLayerKey(null, t); rerenderKeys(); showKeys(); });
      });
    };
    rerenderKeys();
    host.querySelector('#tl-key')?.addEventListener('click', () => {
      const ease = easeSel ? easeSel.value : 'linear';
      const bezier = ease === 'bezier' ? customBezier() : null;
      if (ease === 'bezier' && !bezier) { if (keyNote) keyNote.textContent = ar ? 'منحنى غير صالح — كتبت أرقام بره 0..1؟' : 'That curve is not valid — numbers must be 0..1'; return; }
      const r = store.addLayerKey(null, null, ease, bezier);
      if (!r.ok) { if (keyNote) keyNote.textContent = r.reason === 'locked' ? (ar ? 'الطبقة مقفولة' : 'That layer is locked') : (ar ? 'اختار طبقة الأول' : 'Select a layer first'); return; }
      showKeys();
      rerenderKeys();
      this.ui.toast?.(`${ar ? 'مفتاح عند' : 'Key at'} ${(r.time / 1000).toFixed(2)}s`);
    });
    host.querySelector('#tl-key-del')?.addEventListener('click', () => {
      const r = store.removeLayerKey();
      if (!r.ok) { if (keyNote) keyNote.textContent = ar ? 'مفيش مفتاح في اللحظة دي' : 'No key at this moment'; return; }
      showKeys();
      rerenderKeys();
    });
    host.querySelector('#tl-key-clear')?.addEventListener('click', () => {
      store.clearLayerKeys();
      showKeys();
      rerenderKeys();
    });

    const previewBtn = host.querySelector('#tl-preview');
    if (previewBtn) previewBtn.addEventListener('click', () => {
      if (this.playing) { clearInterval(this.playing); this.playing = null; this.renderBottom(); }
      openPreview(store);
    });
    const loopBox = host.querySelector('#tl-loop');
    if (loopBox) loopBox.addEventListener('change', () => { this.loopPlayback = loopBox.checked; });
    const playBtn = host.querySelector('#tl-play');
    playBtn.addEventListener('click', () => {
      if (this.playing) {
        clearInterval(this.playing);
        this.playing = null;
        this.renderBottom();
        return;
      }
      const total = store.frames().length;
      if (total < 2) { this.ui.toast('needTwoFrames'); return; }
      let i = 0;
      this.playing = setInterval(() => {
        store.applyFrame(i % total);
        i += 1;
        this.renderBottom();
        // Loop keeps going until the user stops it; otherwise play three cycles.
        if (!this.loopPlayback && i >= total * 3) {
          clearInterval(this.playing);
          this.playing = null;
          this.renderBottom();
        }
      }, 450);
    });
  }



  // Real previews for the timeline: each frame's saved state rendered small.
  drawFrameThumbs(host) {
    const frames = this.store.frames();
    host.querySelectorAll('[data-thumb]').forEach((cv) => {
      const frame = frames[Number(cv.dataset.thumb)];
      if (!frame || !frame.snap) return;
      let doc = null;
      try { doc = validateDocument(JSON.parse(JSON.stringify(frame.snap))); } catch (err) { return; }
      if (!doc) return;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      const s = Math.min(cv.width / doc.width, cv.height / doc.height);
      ctx.save();
      ctx.translate((cv.width - doc.width * s) / 2, (cv.height - doc.height * s) / 2);
      renderDocument(doc, ctx, { scale: s });
      ctx.restore();
    });
  }

  // ---------- gradients (real fills on shapes, text and the document background) ----------
  renderGradients(host) {
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    const target = gradientTarget(this.store);
    const fillTarget = target.kind === 'fill';
    const tintTarget = target.kind === 'tint';
    const targetName = target.kind === 'background' ? L('خلفية المستند', 'Document background') : (target.name || L('العنصر', 'Layer'));
    host.innerHTML = `
      <div class="grad-block">
        <div class="grad-grid">
          ${GRADIENTS.map((g) => `<button class="grad-sw" data-grad="${g.id}" style="background:${gradientCss(g)}" title="${g.id}"></button>`).join('')}
        </div>
        <div class="grad-actions">
          <button class="dock-btn" id="grad-clear" ${target.has ? '' : 'disabled'}>${L('بدون تدرج', 'No gradient')}</button>
        </div>
        <p class="small-note">${L('هيتطبّق على:', 'Applies to:')} <b>${esc(targetName)}</b>${
          fillTarget ? '' : tintTarget ? ' — ' + L('تلوين بتدرج فوق بكسلات الطبقة', 'tints the layer pixels with the gradient')
            : ' — ' + L('اختار طبقة لو عايز التدرج عليها', 'select a layer to gradient that instead')}</p>
      </div>`;
    host.querySelectorAll('[data-grad]').forEach((b) => {
      b.addEventListener('click', () => {
        const g = GRADIENTS.find((x) => x.id === b.dataset.grad);
        if (!g) return;
        applyGradient(this.store, g);
        this.ui.toast('lookApplied');
        this.renderBottom();
      });
    });
    const clear = host.querySelector('#grad-clear');
    if (clear) clear.addEventListener('click', () => {
      clearGradient(this.store);
      this.renderBottom();
    });
  }


  // ---------- share (real OS share sheet, honest fallback) ----------
  async shareDesign() {
    const store = this.store;
    if (!store.doc) { this.ui.toast('noDoc'); return; }
    const A = this.actions();
    try {
      const canvas = flatten(store.doc, { opaque: false });
      const blob = await canvasToBlob(canvas, 'image/png');
      const file = new File([blob], `${(store.doc.name || 'pixexls').slice(0, 40)}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: store.doc.name || 'Pixexls' });
        this.ui.toast('sharedOk');
        return;
      }
      downloadBlob(blob, `${(store.doc.name || 'pixexls').slice(0, 40)}.png`);
      this.ui.toast('shareDownloaded');
    } catch (err) {
      if (String(err && err.name) === 'AbortError') return;
      this.ui.toast('shareUnavailable');
    }
  }

  // ---------- quick tools ----------
  buildQuickTools() {
    const host = document.getElementById('quick-tools');
    if (!host) return;
    const A = this.actions();
    const items = [
      { icon: 'removeBg', label: 'إزالة الخلفية', run: A.removeBg },
      { icon: 'enhance', label: 'تحسين الصورة', run: A.enhance },
      { icon: 'generate', label: 'تصميم جاهز', run: A.openTemplates },
      { icon: 'vector', label: 'إنشاء متجه', run: A.addPath },
      ...(isBeginner() ? [] : [{ icon: 'cube', label: '3D Model', run: () => this.ui.openSheet('scene3d') }]),
      { icon: 'shapes', label: 'مكتبة أشكال', run: () => this.ui.openSheet('shapes') },
      ...(isBeginner() ? [] : [{ icon: 'video', label: 'Edit Video', run: () => { if (!this.openTimeline()) this.ui.toast('comingSoon'); } }]),
      { icon: 'text', label: 'إضافة نص', run: A.addText },
      { icon: 'more', label: 'كل الأدوات', run: A.openMenuSheet }
    ];
    host.innerHTML = items.map((it, i) => `
      <button class="qt" data-qt="${i}" aria-label="${esc(it.label)}" ${it.soon ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[it.icon] || ''}</svg>
        <span>${esc(it.label)}</span>
        ${it.soon ? '<span class="qt-soon">قريبًا</span>' : ''}
      </button>`).join('');
    host.querySelectorAll('[data-qt]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = items[Number(b.dataset.qt)];
        if (it && it.run) it.run();
      });
    });
    const aiBody = document.getElementById('ai-body');
    if (aiBody) {
      aiBody.innerHTML = `
        <div class="ai-bubble">توليد صور من وصف مكتوب — مجاني وبدون مفتاح (بحد صورة كل ٤٥ ثانية).</div>
        <div class="ai-bubble"><button class="chip primary" id="ai-open">افتح مساعد AI</button> <button class="chip" id="ai-chat-open">المساعد (محادثة)</button></div>`;
      aiBody.querySelector('#ai-open')?.addEventListener('click', () => this.ui.openSheet('ai'));
      aiBody.querySelector('#ai-chat-open')?.addEventListener('click', () => this.ui.openSheet('chat'));
      const aiInput = document.getElementById('ai-input');
      const aiSend = document.getElementById('ai-send');
      const openAI = () => this.ui.openSheet('ai');
      aiInput?.addEventListener('focus', openAI);
      aiInput?.addEventListener('click', openAI);
      aiSend?.addEventListener('click', openAI);
    }
  }

  // ---------- status bar ----------
  bindStatus() {
    const slider = document.getElementById('status-zoom');
    if (slider) {
      slider.addEventListener('input', () => {
        const z = Number(slider.value) / 100;
        this.store.view.zoom = z;
        this.store.view.fit = false;
        this.view.applyTransform();
        this.syncZoom();
      });
    }
    // Switching mode changes what exists on screen, so the menus and the quick tools are rebuilt, not
    // just re-styled: a hidden row has to actually leave the bar.
    this.bus.on('mode:changed', () => { this.buildMenus(); this.buildQuickTools(); });
    this.bus.on('save:status', (status) => {
      const el = document.getElementById('status-text');
      if (!el) return;
      el.textContent = status === 'saving' ? 'بيتحفظ…' : status === 'error' ? 'خطأ في الحفظ' : 'جاهز';
      const dot = document.getElementById('status-dot');
      if (dot) dot.style.background = status === 'error' ? '#e2635a' : status === 'saving' ? '#e8b464' : '#7bbf6a';
    });
  }

  updateStatus() {
    const doc = this.store.doc;
    const size = document.getElementById('status-size');
    if (size && doc) size.textContent = `${doc.width} × ${doc.height}`;
    const badge = document.getElementById('doc-badge');
    if (badge && doc) badge.textContent = `${dims(doc.width, doc.height)}`;
  }

  syncZoom() {
    const zoom = Math.round(this.store.view.zoom * 100);
    const label = document.getElementById('status-zoom-label');
    if (label) label.textContent = `${zoom}%`;
    const slider = document.getElementById('status-zoom');
    if (slider) slider.value = String(zoom);
    const fit = document.getElementById('btn-zoom-fit');
    if (fit) fit.textContent = `${zoom}%`;
    const fit2 = document.getElementById('btn-zoom-fit-2');
    if (fit2) fit2.textContent = `${zoom}%`;
  }

  // ---------- command palette (Ctrl/Cmd + K) ----------
  // Every entry here is wired to a real action — there is no placeholder row.
  paletteCommands() {
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    const cmds = [];
    const seen = new Set();
    const push = (label, group, run, syn = '') => {
      if (!label || typeof run !== 'function') return;
      // The same command can arrive twice — once from a menu, once from the index. The second pass
      // must not be dropped: its synonyms are what make «ماسك» find «الأقنعة».
      if (seen.has(label)) {
        const existing = cmds.find((c) => c.label === label);
        if (existing && syn) existing.syn = `${existing.syn || ''} ${syn}`.trim();
        return;
      }
      seen.add(label);
      cmds.push({ label, group, run, syn });
    };
    const synFor = (label) => {
      const row = MENU_SYNONYMS.find((s) => s.ar === label || s.en === label);
      return row ? row.syn.join(' ') : '';
    };
    for (const menu of this.menuDefs()) {
      for (const item of menu.items) {
        if (item.sep || !item.run) continue;
        push(item.label, menu.label, item.run, synFor(item.label));
      }
    }
    // Panels that do not live in a menu are still commands, and «ثيم» has to find «ثيمات الواجهة».
    for (const row of SHEET_COMMANDS) {
      const label = ar ? row.ar : row.en;
      const group = ar ? row.group.ar : row.group.en;
      if (!showsSheet(row.kind)) continue;
      push(label, group, () => this.ui.openSheet(row.kind), row.syn.join(' '));
    }
    const A = this.actions();
    for (const tool of TOOL_COMMANDS) {
      if (!showsTool(tool.id)) continue;
      push(ar ? tool.ar : tool.en, L('أدوات', 'Tools'), () => A.setTool(tool.id), tool.syn.join(' '));
    }
    push(L('لوحة الخط الزمني', 'Timeline panel'), L('لوحات', 'Panels'), () => { this.setBottomTab('timeline'); });
    push(L('رجّع ترتيب اللوحات الافتراضي', 'Reset panel layout'), L('لوحات', 'Panels'), () => { this.docked = resetLayout(); this.renderBottom(); this.renderSide(); this.ui.toast(L('ترتيب اللوحات رجع زي الأول', 'Panel layout reset'), true); });
    push(L('معاينة كبيرة', 'Big preview'), L('خط زمني', 'Timeline'), () => openPreview(this.store));
    push(L('فحص الأصول الناقصة', 'Check missing assets'), L('ملف', 'File'), () => this.ui.openSheet?.('assets') ?? this.openSheet?.('assets'));
    push(L('AI — حلّل تصميمك واكتب واقترح ألوان', 'AI — read, write, suggest colours'), L('AI', 'AI'), () => this.ui.openSheet?.('aiKilo') ?? this.openSheet?.('aiKilo'));
    push(L('إعادة تسمية الطبقة', 'Rename the layer'), L('لوحات', 'Panels'), () => this.startLayerRename(), 'اسم الطبقة rename layer name F2 تسمية');
    push(L('تخطيط تلقائي للطبقات', 'Auto-arrange the layers'), L('لوحات', 'Panels'), async () => {
      const r = await this.store.autoLayoutLayers();
      this.ui.toast(r.ok ? L(`اترتّبت ${r.count} طبقة على شبكة`, `Arranged ${r.count} layers on a grid`) : L('محتاج طبقتين على الأقل', 'Needs at least two layers'), r.ok);
      this.refreshAll?.();
    });
    push(L('لوحة الطبقات', 'Layers panel'), L('لوحات', 'Panels'), () => this.setBottomTab('layers'));
    push(L('لوحة الخصائص', 'Properties panel'), L('لوحات', 'Panels'), () => this.setBottomTab('props'));
    push(L('لوحة الألوان', 'Colour panel'), L('لوحات', 'Panels'), () => this.setBottomTab('color'));
    push(L('لوحة التدرجات', 'Gradients panel'), L('لوحات', 'Panels'), () => this.setBottomTab('gradients'));
    push(L('لوحة المسارات', 'Paths panel'), L('لوحات', 'Panels'), () => this.setBottomTab('paths'));
    push(L('إطار جديد', 'New frame'), L('خط زمني', 'Timeline'), () => { this.store.saveCurrentFrame(); this.store.addFrame(); this.renderBottom(); });
    push(L('تصدير فيديو WebM', 'Export WebM video'), L('خط زمني', 'Timeline'), () => { this.setBottomTab('timeline'); this.ui.toast('videoHint'); });

    // The things you reach for while working, two keystrokes away.
    push(L('خطوات العمل (السجل)', 'Step history'), L('لوحات', 'Panels'), () => this.ui.openSheet('history'));
    push(L('املأ الصندوق بالنص', 'Fit text to its box'), L('نص', 'Text'), () => {
      const res = this.store.fitTextToBox();
      this.ui.toast(res.ok ? L(`اتظبط: ${res.from} → ${res.to}px`, `Fitted: ${res.from} → ${res.to}px`) : (res.reason === 'alreadyFits' ? L('النص مالي الصندوق خلاص', 'The text already fills its box') : L('مفيش طبقة نص محددة', 'No text layer selected')), true);
    });
    push(this.store.rulers === false ? L('إظهار المساطر', 'Show rulers') : L('إخفاء المساطر', 'Hide rulers'), L('عرض', 'View'),
      () => { this.store.setRulers(this.store.rulers === false); });
    push(L('شيل مناطق أمان المنصات', 'Clear platform safe zones'), L('عرض', 'View'), () => {
      this.store.setSafeZone(null);
      this.ui.toast(L('المناطق اتشالت', 'Safe zones cleared'), true);
    });
    push(L('امسح كل الأدلة', 'Clear all guides'), L('عرض', 'View'), () => {
      const had = this.store.clearGuides();
      this.ui.toast(had ? L('اتمسحت كل الأدلة', 'All guides cleared') : L('مفيش أدلة', 'No guides'), had);
    });
    push(L('احفظ اللون الحالي في عيناتي', 'Save current colour to my swatches'), L('ألوان', 'Colour'), () => {
      const res = addSwatch(this.store.toolSettings.brush.color);
      this.ui.toast(res.ok ? L(`اتحفظ ${res.color}`, `Saved ${res.color}`) : (res.reason === 'alreadyThere' ? L('اللون محفوظ أصلًا', 'That colour is already saved') : L('مش قادر أحفظ اللون', 'Could not save the colour')), res.ok);
    });
    // Saved styles become commands: «ستايل نص: عنوان» applies it to the selection.
    for (const style of readStyles()) {
      push(`${L('ستايل نص', 'Text style')}: ${style.name}`, L('ستايلات', 'Styles'), () => {
        const ids = this.store.selectionIds();
        const res = this.store.applyTextStyleTo(ids, stylePatch(style.style));
        this.ui.toast(res.ok ? L(`اتطبّق «${style.name}» على ${res.count}`, `Applied «${style.name}» to ${res.count}`) : L('مفيش طبقة نص محددة', 'No text layer selected'), res.ok);
      });
    }
    for (const preset of allPresets()) {
      push(`${L('ستايل تأثير', 'Effect style')}: ${preset.name}`, L('ستايلات', 'Styles'), () => {
        const patch = presetPatch(preset);
        if (!patch) return;
        const res = this.store.applyEffectsTo(this.store.selectionIds(), patch.effects);
        this.ui.toast(res.ok ? L(`اتطبّق «${preset.name}» على ${res.count}`, `Applied «${preset.name}» to ${res.count}`) : L('مفيش طبقة محددة', 'No layer selected'), res.ok);
      });
    }
    return cmds;
  }

  setBottomTab(tab) {
    saveLayout({ side: this.docked.side, bottom: tab });
    const btn = document.querySelector(`[data-btab="${tab}"]`);
    if (btn) btn.click();
  }

  // Recently run commands, so the palette opens on what you actually use.
  recentCommands() {
    return recentLabels(5);
  }

  rememberCommand(label, group) {
    if (!label) return;
    recordCommand(label, group);
  }

  // Smart search (req. 242/243): the palette searches what the person actually has — the layers of
  // the open design and the saved projects — not just the menu. Every row runs a real action.
  paletteDynamic() {
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    const out = [];
    const layers = (this.store?.doc?.layers || []).slice().reverse();
    for (const layer of layers) {
      out.push({
        label: layer.name || layer.id,
        group: L('طبقة في التصميم', 'Layer in the design'),
        run: () => {
          this.store.select?.(layer.id);
          this.bus?.emit('layer:selected', layer);
          this.ui?.toast?.(L(`اتختارت «${layer.name || layer.id}»`, `Selected “${layer.name || layer.id}”`), true);
        }
      });
    }
    return out;
  }

  async paletteProjects() {
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    let items = [];
    try { items = await this.store.listProjects(); } catch { items = []; }
    return (items || []).slice(0, 40).map((p) => ({
      label: p.name || p.id,
      group: L('مشروع محفوظ', 'Saved project'),
      run: () => this.ui?.openProject?.(p.id)
    }));
  }

  // One entry point for renaming the active layer: F2, the command palette and a double-click on the
  // layer row all land here, so the three cannot drift apart.
  startLayerRename() {
    const store = this.store;
    if (!store?.doc?.activeLayerId) { this.ui.toast?.('noLayer'); return false; }
    this.ui.openSheet('layers');
    // The panel renders asynchronously and the first render can be replaced by a second one, which
    // drops the focus. So the field is polled for a moment and focused whenever it is not the active
    // element — looking it up fresh each time, because the node itself can be replaced.
    const started = Date.now();
    const grab = () => {
      const input = document.getElementById('layer-rename');
      if (input && document.activeElement !== input) {
        input.focus();
        input.select?.();
        input.scrollIntoView({ block: 'center' });
      }
      if (Date.now() - started < 1500) setTimeout(grab, 100);
    };
    grab();
    return true;
  }

  openPalette() {
    if (this.paletteEl) { this.closePalette(); return; }
    // Same reason as openSheet: the command palette must not open under the first-run card.
    if (document.getElementById('first-run')) import('./first-run.js').then((m) => m.dismissFirstRun()).catch(() => {});
    const ar = getLang() === 'ar';
    const L = (a, e) => (ar ? a : e);
    let all = this.paletteCommands().concat(this.paletteDynamic());
    const el = document.createElement('div');
    el.className = 'cp-scrim';
    el.innerHTML = `
      <div class="cp-box" role="dialog" aria-label="${L('كل الأوامر', 'All commands')}">
        <input class="cp-input" id="cp-input" placeholder="${L('اكتب اسم الأمر…', 'Type a command…')}" autocomplete="off" />
        <div class="cp-list" id="cp-list"></div>
        <div class="cp-foot">${L('↑↓ للتنقل · Enter للتشغيل · Esc للإغلاق', '↑↓ to move · Enter to run · Esc to close')}</div>
      </div>`;
    document.body.appendChild(el);
    this.paletteEl = el;
    const input = el.querySelector('#cp-input');
    const list = el.querySelector('#cp-list');
    const recent = this.recentCommands();
    const recents = recent.map((label) => all.find((c) => c.label === label)).filter(Boolean);
    let shown = (recents.length ? recents.concat(all.filter((c) => !recent.includes(c.label))) : all).slice(0, 12);
    let cursor = 0;
    let hiddenHit = null;
    const paint = () => {
      list.innerHTML = shown.length
        ? shown.map((c, i) => `<button class="cp-item ${i === cursor ? 'active' : ''}" data-cp="${all.indexOf(c)}"><span class="cp-label">${esc(c.label)}</span><span class="cp-group">${esc(c.group)}</span></button>`).join('')
        : hiddenHit
          ? `<div class="cp-empty">${L(`«${hiddenHit.label}» موجود، بس مخفي في وضع المبتدئ.`, `“${hiddenHit.label}” exists — it is hidden in Beginner mode.`)}<br><button class="chip" id="cp-switch">${L('بدّل لمحترف', 'Switch to Expert')}</button></div>`
          : `<div class="cp-empty">${L('مفيش حاجة بالاسم ده — جرّب كلمة تانية', 'Nothing matches that — try another word')}</div>`;
      list.querySelectorAll('[data-cp]').forEach((b) => b.addEventListener('click', () => runAt(Number(b.dataset.cp))));
      list.querySelector('#cp-switch')?.addEventListener('click', () => {
        this.closePalette();
        this.ui.openSheet?.('menu');
      });
    };
    const runAt = (idx) => {
      const cmd = all[idx];
      this.closePalette();
      if (!cmd) return;
      this.rememberCommand(cmd.label, cmd.group);
      cmd.run();
    };
    // «بق» must find the report panel and not «طبقة»: anything two letters or shorter has to start a
    // word, longer queries keep the tolerant contains-match.
    const commandMatches = (cmd, q) => {
      const hay = `${cmd.label} ${cmd.group} ${cmd.syn || ''}`;
      const clean = normaliseArabic(q).trim();
      if (clean.length > 2) return matchesQuery(hay, q);
      return normaliseArabic(hay).split(/\s+/).some((word) => word.startsWith(clean));
    };
    const filter = () => {
      const q = input.value.trim();
      const pool = q ? all : (recents.length ? recents.concat(all.filter((c) => !recent.includes(c.label))) : all);
      // Arabic matching has to survive the definite article and the harakat, so «الطبقة» finds «طبقة».
      shown = (q ? pool.filter((c) => commandMatches(c, q)) : pool).slice(0, 12);
      hiddenHit = null;
      if (q && !shown.length) {
        const hiddenRow = SHEET_COMMANDS.find((c) => !showsSheet(c.kind) && commandMatches({
          label: ar ? c.ar : c.en,
          group: ar ? c.group.ar : c.group.en,
          syn: c.syn.join(' ')
        }, q));
        if (hiddenRow) hiddenHit = { label: ar ? hiddenRow.ar : hiddenRow.en, kind: hiddenRow.kind };
      }
      cursor = 0;
      paint();
    };
    input.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.closePalette(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); cursor = Math.min(shown.length - 1, cursor + 1); paint(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); cursor = Math.max(0, cursor - 1); paint(); return; }
      if (e.key === 'Enter') { e.preventDefault(); const cmd = shown[cursor]; if (cmd) runAt(all.indexOf(cmd)); }
    });
    el.addEventListener('mousedown', (e) => { if (e.target === el) this.closePalette(); });
    paint();
    input.focus();
    // Saved projects are read from storage: they land a moment later and repaint only if the palette
    // is still open and the person has not typed something that would replace the list.
    this.paletteProjects().then((rows) => {
      if (!this.paletteEl || !rows.length) return;
      all = all.concat(rows);
      filter();
    });
  }

  closePalette() {
    if (!this.paletteEl) return;
    this.paletteEl.remove();
    this.paletteEl = null;
  }

  // ---------- command search ----------
  bindSearch() {
    const trigger = document.getElementById('cmd-search');
    if (!trigger) return;
    // The bar holds a trigger, not a second field: the palette's input is the only place a person
    // types, so there is no "which box did my text go into?" question and one placeholder on screen.
    trigger.addEventListener('click', () => {
      if (this.paletteEl) return;
      this.openPalette();
    });
  }
}
