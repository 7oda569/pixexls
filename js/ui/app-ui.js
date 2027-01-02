// AppUI — toolbar, contextual options, panels, modals, toasts and the top bar.
// It never touches pixels: it calls the Store and lets the engines do the work.
import { canvasMeasurer, probeMissing, glyphLabel } from '../engines/arabic-type.js';
import { dims } from '../core/dims.js';
import { t, setLang, getLang, onLangChange } from '../core/i18n.js';
import { checkFile, reasonText } from '../engines/file-guard.js';
import { esc, slider, bindSlider, seg, bindSeg, select, colorField, bindColor } from './ui-kit.js';
import { queueSave, readQueue, clearQueue, requestBackgroundSync } from '../engines/push-engine.js';
import { PRESETS } from '../engines/document-engine.js';
import { extractProfile, parseIcc, profileToStorable } from '../engines/icc.js';
import { ARABIC_FONTS } from '../engines/text-engine.js';
import { showsTool, showsSheet, getMode, setMode, MODES, ADVANCED_SHEETS } from '../engines/usage-mode.js';
import { SHEET_COMMANDS, TOOL_COMMANDS, visibleSheetCount } from '../engines/command-index.js';
import { BRUSH_HEADS } from '../engines/brush-heads.js';
import { pushRecent } from '../engines/palette.js';
import { matchAction, isTypingTarget } from '../core/shortcuts.js';
import { suggestionsFor } from './suggestions.js';

// Every image the browser itself can decode is importable. It used to be png/jpeg/webp only, so a
// dropped GIF, AVIF, BMP or SVG was silently ignored — the file dialog did not even offer them.
const IMPORTABLE = /^image\/(png|jpeg|webp|gif|avif|bmp|svg\+xml|x-icon|vnd\.microsoft\.icon)$/;
const IMPORT_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/svg+xml,application/pdf,.psd,image/vnd.adobe.photoshop';
const isImportableImage = (f) => IMPORTABLE.test(f.type || '');

const TOOLS = [
  { id: 'move', icon: '<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>' },
  { id: 'brush', icon: '<path d="M4 20c3 1 5-1 5-4 0-2-2-3-3-2"/><path d="M14 4l6 6-8 6-4-4z"/>' },
  { id: 'clone', icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>' },
  { id: 'eraser', icon: '<path d="M4 16l8-8 6 6-6 6H8z"/><path d="M10 8l6 6"/>' },
  { id: 'select-rect', icon: '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="4 3"/>' },
  { id: 'lasso', icon: '<path d="M12 4c4 0 7 2.4 7 5.4 0 3-3 5.4-7 5.4-2.4 0-4.5-.8-5.8-2"/><path d="M6.5 13c-.3 1.4.3 2.6 1.5 3.2-.4 1.6-1.2 2.4-2.5 3"/>' },
  { id: 'text', icon: '<path d="M5 6h14M12 6v13M9 19h6"/>' },
  { id: 'shape', icon: '<rect x="3.5" y="3.5" width="9" height="9" rx="1.5"/><circle cx="16.5" cy="16.5" r="4.5"/>' },
  { id: 'eyedropper', icon: '<path d="M15 4l5 5-8 8H7v-5z"/><path d="M13 6l5 5"/>' },
  { id: 'wand', icon: '<path d="M5 19L17 7"/><path d="M15 5l2-2 2 2-2 2z"/><path d="M4 4v4M2 6h4M18 16v4M16 18h4"/>' },
  { id: 'pen', icon: '<path d="M12 3l6 9-6 9-6-9z"/><path d="M12 12v6"/><circle cx="12" cy="10" r="1.4"/>' },
  { id: 'hand', icon: '<path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-1.5V6a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-3a1.5 1.5 0 0 1 3 0"/>' }
];

// What the current mode really shows, counted from the same lists the rail, the menus and the palette
// filter by — so the number in the panel cannot drift from the number of buttons on screen.
function modeCounts(mode, lang) {
  const ar = lang !== 'en';
  const sheets = visibleSheetCount(mode);
  const tools = TOOL_COMMANDS.filter((tool) => mode === 'expert' || showsTool(tool.id)).length;
  const hidden = SHEET_COMMANDS.filter((c) => mode !== 'expert' && ADVANCED_SHEETS.includes(c.kind)).map((c) => (ar ? c.ar : c.en));
  const head = ar
    ? `ظاهر الآن: ${sheets} لوحة من ${SHEET_COMMANDS.length} · ${tools} أدوات من ${TOOL_COMMANDS.length}`
    : `Showing now: ${sheets} of ${SHEET_COMMANDS.length} panels · ${tools} of ${TOOL_COMMANDS.length} tools`;
  const tail = hidden.length
    ? (ar ? `<br>مخفي في الوضع ده (${hidden.length}): ${hidden.join(' · ')}` : `<br>Hidden in this mode (${hidden.length}): ${hidden.join(' · ')}`)
    : '';
  return head + tail;
}


// The reader is synchronous by design (so node can test it without a browser); a ZIP-compressed channel
// needs an async inflate, so this wrapper resolves the compression up front.
async function readPsdAsync(buf, inflate, readPsd) {
  try {
    return readPsd(buf, { inflate: null });
  } catch (err) {
    if (!/zipNeedsInflate/.test(String(err && err.message))) throw err;
    // One key function for the whole dance: the probe collected channels under one key and the final
    // pass looked them up under another, so every lookup missed and every channel came back empty.
    const keyOf = (u) => `${u.length}:${u[0]}:${u[u.length - 1]}`;
    const cache = new Map();
    const need = new Map();
    try {
      readPsd(buf, { inflate: (u) => { need.set(keyOf(u), u); return new Uint8Array(0); } });
    } catch { /* the probe is allowed to fail: it only exists to collect the compressed channels */ }
    for (const [k, u] of need) cache.set(k, await inflate(u));
    const missing = () => new Uint8Array(0);
    return readPsd(buf, { inflate: (u) => cache.get(keyOf(u)) || missing() });
  }
}

const MENU_ITEMS = [
  { kind: 'guide', label: 'docCenter' },
  { kind: 'a11y', label: 'a11yAudit' },
  { kind: 'layers', label: 'layers' },
  { kind: 'adjust', label: 'adjustments' },
  { kind: 'localEdit', label: 'localEditMenu' },
  { kind: 'colorManage', label: 'colorManageMenu' },
  { kind: 'colourAnalysis', label: 'colourAnalysisMenu' },
  { kind: 'improvements', label: 'improvementsMenu' },
  { kind: 'cinematic', label: 'cinematicMenu' },
  { kind: 'designKnowledge', label: 'designKnowledgeMenu' },
  { kind: 'assetHealth', label: 'assetHealthMenu' },
  { kind: 'psdClean', label: 'psdCleanMenu' },
  { kind: 'photopea', label: 'photopeaMenu' },
  { kind: 'precisePrompt', label: 'precisePromptMenu' },
  { kind: 'reference', label: 'referenceMenu' },
  { kind: 'tokens', label: 'tokensMenu' },
  { kind: 'responsive', label: 'responsiveMenu' },
  { kind: 'engines', label: 'enginesMenu' },
  { kind: 'projectSafety', label: 'projectSafetyMenu' },
  { kind: 'assetSearch', label: 'assetSearchMenu' },
  { kind: 'patterns', label: 'patternsMenu' },
  { kind: 'decisions', label: 'decisionsMenu' },
  { kind: 'knowledge', label: 'knowledgeMenu' },
  { kind: 'security', label: 'securityMenu' },
  { kind: 'adr', label: 'adrMenu' },
  { kind: 'perf', label: 'perfMenu' },
  { kind: 'apiContract', label: 'apiContractMenu' },
  { kind: 'docsHub', label: 'docsHubMenu' },
  { kind: 'resources', label: 'resourcesMenu' },
  { kind: 'dependencies', label: 'dependenciesMenu' },
  { kind: 'workspaces', label: 'workspacesMenu' },
  { kind: 'referenceSets', label: 'referenceSetsMenu' },
  { kind: 'knowledgeIndex', label: 'knowledgeIndexMenu' },
  { kind: 'knowledgeUpdates', label: 'knowledgeUpdatesMenu' },
  { kind: 'ossCompliance', label: 'ossComplianceMenu' },
  { kind: 'language', label: 'languageMenu' },
  { kind: 'filters', label: 'filters' },
  { kind: 'mask', label: 'mask' },
  { kind: 'shapes', label: 'shapeLibrary' },
  { kind: 'smartLayout', label: 'smartLayout' },
  { kind: 'templates', label: 'templates' },
  { kind: 'perspective', label: 'perspective' },
  { kind: 'faceSwap', label: 'faceSwap' },
  { kind: 'videoTrim', label: 'videoTrim' },
  { kind: 'videoLayer', label: 'videoLayer' },
  { kind: 'versions', label: 'versionHistory' },
  { kind: 'history', label: 'history' },
  { kind: 'transform', label: 'transform' },
  { kind: 'doc', label: 'document' },
  { kind: 'projects', label: 'projects' },
  { kind: 'plugins', label: 'plugins' },
  { kind: 'ocr', label: 'ocrPanel' },
  { kind: 'preflight', label: 'preflightMenu' },
  { kind: 'prompt', label: 'promptBuilder' },
  { kind: 'artDirector', label: 'artDirector' },
  { kind: 'scene3d', label: 'scene3d' },
  { kind: 'ai', label: 'aiAssistant' },
  { kind: 'settingsIO', label: 'settingsIO' },
  { kind: 'chat', label: 'assistantChat' },
  { kind: 'review', label: 'reviewMenu' },
  { kind: 'approvals', label: 'approvalsMenu' },
  { kind: 'orchestrator', label: 'orchestratorMenu' },
  { kind: 'aiPermissions', label: 'aiPermissionsMenu' },
  { kind: 'compare', label: 'compareMenu' },
  { kind: 'theme', label: 'themeMenu' },
  { kind: 'chart', label: 'chartMenu' },
  { kind: 'consistency', label: 'consistencyMenu' },
  { kind: 'issue', label: 'issueMenu' },
  { kind: 'about', label: 'about' }
];

export class AppUI {
  constructor({ store, bus, view, els }) {
    this.store = store;
    this.bus = bus;
    this.view = view;
    this.els = els;
    this.currentSheet = null;
    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = IMPORT_ACCEPT;
    // Several photos at once is the normal case when importing; each becomes its own layer.
    this.fileInput.multiple = true;
    this.fileInput.style.display = 'none';
    document.body.appendChild(this.fileInput);
    this.fileInput.addEventListener('change', () => this.handleImport());
    this.bindImageDropAndPaste();
    window.addEventListener('pixexls:flush-queue', () => this.flushSaveQueue());

    this.buildToolbar();
    this.bindTop();
    this.bindBus();
    this.renderOptions();
    this.updateHistoryButtons();
    this.updateSaveState(this.store.saveState);
    this.els.docName.value = this.store.doc?.name ?? 'Untitled';
    onLangChange(() => this.refreshAll());
    this.takeOcrHandoff();
  }

  // The standalone OCR page (ocr.html) hands its text over through localStorage, once. Coming
  // back with ?ocr=1 means the user asked for it as a text layer, so it lands on the canvas.
  takeOcrHandoff() {
    let payload = null;
    try { payload = JSON.parse(window.localStorage.getItem('pixexls-ocr-handoff') || 'null'); } catch (err) { payload = null; }
    if (!payload || !payload.text) return;
    try { window.localStorage.removeItem('pixexls-ocr-handoff'); } catch (err) { /* private mode */ }
    const text = String(payload.text).trim();
    if (!text) return;
    // The document may still be loading from IndexedDB when the UI is built, so wait for it.
    if (!this.store.doc) {
      let tries = 0;
      const waitForDoc = () => {
        tries += 1;
        if (this.store.doc) this.placeOcrText(text);
        else if (tries < 40) setTimeout(waitForDoc, 100);
      };
      waitForDoc();
      return;
    }
    this.placeOcrText(text);
  }

  placeOcrText(text) {
    const doc = this.store.doc;
    const maxW = Math.max(120, (doc?.width || 1080) - 80);
    const layer = this.store.addLayer('text', {
      x: Math.round(((doc?.width || 1080) - maxW) / 2),
      y: Math.round((doc?.height || 1080) * 0.12),
      text,
      w: maxW
    });
    if (!layer) { this.toast('noLayer'); return; }
    this.bus.emit('layer:selected', layer.id);
    this.toast('ocrLayerAdded');
  }

  // ---------- toolbar ----------
  buildToolbar() {
    const bar = this.els.toolbar;
    // Two panels are used constantly but used to live only inside the menu. They get their own rail
    // buttons, below a divider, so they are one click away (measured: 128px free at 390px wide, so the
    // rail still does not scroll).
    const ACTIONS = [
      // Short labels for the rail (one line, no wrapping); the full name stays in title/aria-label.
      { sheet: 'prompt', label: 'promptBuilder', short: 'promptShort', icon: '<path d="M4 6h16M4 12h10M4 18h7"/><path d="M17 14l3 3-3 3"/>' },
      { sheet: 'plugins', label: 'plugins', short: 'pluginsShort', icon: '<path d="M9 4v3M15 4v3"/><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M9 12h6M12 12v5"/>' }
    ];
    // Actions sit at the TOP of the rail: at the bottom they landed under the mobile bottom bar and the
    // preview pill, which made them look cut off on a 390px screen.
    bar.innerHTML = ACTIONS.map((a) => `
      <button class="tool tool-action" data-sheet="${a.sheet}" title="${t(a.label)}" aria-label="${t(a.label)}">
        <svg viewBox="0 0 24 24">${a.icon}</svg>
        <span>${t(a.short || a.label)}</span>
      </button>`).join('')
      + '<div class="tool-sep" role="separator"></div>'
      + TOOLS.filter((tool) => showsTool(tool.id)).map((tool) => `
      <button class="tool ${tool.id === this.store.tool ? 'active' : ''}" data-tool="${tool.id}" title="${t(tool.id === 'select-rect' ? 'selectRect' : tool.id)}">
        <svg viewBox="0 0 24 24">${tool.icon}</svg>
        <span>${t(tool.id === 'select-rect' ? 'selectRect' : tool.id)}</span>
      </button>`).join('');
    bar.addEventListener('click', (e) => {
      const action = e.target.closest('[data-sheet]');
      if (action) { this.openSheet(action.dataset.sheet); return; }
    });
    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tool]');
      if (!btn) return;
      this.store.setTool(btn.dataset.tool);
    });
    this.bus.on('doc:changed', () => this.renderSuggestions());
    this.bus.on('selection:changed', () => this.renderSuggestions());
    this.bus.on('layer:selected', () => this.renderSuggestions());
    this.bus.on('tool:changed', (tool) => {
      bar.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
      this.renderOptions();
    });
  }

  // ---------- contextual options ----------
  renderOptions() {
    const bar = this.els.optionsBar;
    const tool = this.store.tool;
    const s = this.store.toolSettings;
    let html = '';
    if (tool === 'brush') {
      const cfg = s.brush;
      html = `<div class="row" style="gap:10px">
        ${colorField({ id: 'opt-brush-color', label: t('color'), value: cfg.color })}
        <div style="min-width:130px">${slider({ id: 'opt-brush-size', label: t('size'), value: cfg.size, min: 1, max: 200 })}</div>
        <div style="min-width:130px">${slider({ id: 'opt-brush-hard', label: t('hardness'), value: Math.round(cfg.hardness * 100), min: 0, max: 100 })}</div>
        <div style="min-width:130px">${slider({ id: 'opt-brush-op', label: t('opacity'), value: Math.round(cfg.opacity * 100), min: 1, max: 100 })}</div>
        <div class="field" style="min-width:110px"><span class="lbl">${t('brushHead')}</span>
          <select id="opt-brush-head" class="sel" aria-label="${t('brushHead')}">${BRUSH_HEADS.map((h) => `<option value="${h.id}"${(cfg.head || 'round') === h.id ? ' selected' : ''}>${getLang() === 'ar' ? h.ar : h.en}</option>`).join('')}</select>
        </div>
      </div>`;
    } else if (tool === 'eraser') {
      const cfg = s.eraser;
      html = `<div class="row" style="gap:10px">
        <div style="min-width:130px">${slider({ id: 'opt-er-size', label: t('size'), value: cfg.size, min: 2, max: 200 })}</div>
        <div style="min-width:130px">${slider({ id: 'opt-er-hard', label: t('hardness'), value: Math.round(cfg.hardness * 100), min: 0, max: 100 })}</div>
        <div style="min-width:130px">${slider({ id: 'opt-er-op', label: t('opacity'), value: Math.round(cfg.opacity * 100), min: 1, max: 100 })}</div>
      </div>`;
    } else if (tool === 'select-rect' || tool === 'lasso') {
      html = `<div class="row">
        <button class="chip" id="opt-sel-all">${t('selectAll')}</button>
        <button class="chip" id="opt-sel-none">${t('deselect')}</button>
        <button class="chip" id="opt-sel-crop">${t('cropDoc')}</button>
        ${seg({ id: 'opt-sel-combine', value: this.store.selectCombine, options: [
          { value: 'new', label: t('selNew') }, { value: 'add', label: t('selAdd') }, { value: 'subtract', label: t('selSub') }] })}
      </div>`;
    } else if (tool === 'clone') {
      const cfg = s.clone;
      const src = cfg.srcX === null ? t('cloneNoSource') : `${cfg.srcX}, ${cfg.srcY}`;
      html = `<div class="row" style="gap:8px">
        ${seg({ id: 'opt-clone-mode', value: cfg.mode, options: [{ value: 'clone', label: t('cloneStamp') }, { value: 'heal', label: t('spotHeal') }] })}
        <button class="chip" id="opt-clone-src">${t('clonePickSource')}</button>
        <span class="small-note">${t('cloneSource')}: ${src}</span>
        <div style="min-width:110px">${slider({ id: 'opt-clone-size', label: t('size'), value: cfg.size, min: 10, max: 300 })}</div>
        <div style="min-width:110px">${slider({ id: 'opt-clone-hard', label: t('hardness'), value: Math.round(cfg.hardness * 100), min: 0, max: 100 })}</div>
        <div style="min-width:110px">${slider({ id: 'opt-clone-op', label: t('opacity'), value: Math.round(cfg.opacity * 100), min: 0, max: 100 })}</div>
      </div>`;
    } else if (tool === 'text') {
      const cfg = s.text;
      html = `<div class="row" style="gap:8px">
        ${colorField({ id: 'opt-text-color', label: t('color'), value: cfg.color })}
        <div class="field" style="min-width:110px"><span class="lbl">${t('font')}</span>
          ${select({ id: 'opt-text-font', options: ARABIC_FONTS.map((f) => ({ value: f.family, label: f.ar })), value: cfg.font })}
        </div>
        <button class="chip" id="opt-text-edit">${t('text')}</button>
        <span class="small-note">${t('selectToolFirst')}</span>
      </div>`;
    } else if (tool === 'shape') {
      const cfg = s.shape;
      html = `<div class="row" style="gap:8px">
        ${seg({ id: 'opt-shape-kind', value: cfg.shape, options: [{ value: 'rect', label: t('rect') }, { value: 'ellipse', label: t('ellipse') }, { value: 'line', label: t('line') }] })}
        ${colorField({ id: 'opt-shape-fill', label: t('fill'), value: cfg.fill })}
        <div style="min-width:110px">${slider({ id: 'opt-shape-sw', label: t('strokeWidth'), value: cfg.strokeWidth, min: 0, max: 40 })}</div>
      </div>`;
    } else if (tool === 'move') {
      const grid = this.store.grid;
      html = `<div class="row wrap">
        <button class="chip" id="opt-transform">${t('transform')}</button>
        <button class="chip ${grid.on ? 'on' : ''}" id="opt-grid">${t('showGrid')}</button>
        <button class="chip ${grid.snap ? 'on' : ''}" id="opt-snap">${t('snapToGrid')}</button>
        <button class="chip ${this.store.guides ? 'on' : ''}" id="opt-guides">الأدلة الذكية</button>
        <div style="min-width:120px">${slider({ id: 'opt-grid-size', label: t('gridSize'), value: grid.size, min: 8, max: 400 })}</div>
      </div>`;
    } else if (tool === 'pen') {
      const cfg = s.pen;
      html = `<div class="row" style="gap:8px">
        ${colorField({ id: 'opt-pen-fill', label: t('fill'), value: cfg.fill })}
        <div style="min-width:110px">${slider({ id: 'opt-pen-sw', label: t('strokeWidth'), value: cfg.strokeWidth, min: 0, max: 40 })}</div>
        <button class="chip" id="opt-pen-close">${t('closePath')}</button>
        <button class="chip" id="opt-pen-del">${t('deleteNode')}</button>
        <button class="chip" id="opt-pen-done">${t('finishPath')}</button>
      </div>`;
    } else if (tool === 'wand') {
      html = `<div class="row" style="gap:10px">
        <div style="min-width:150px">${slider({ id: 'opt-wand-tol', label: t('tolerance'), value: this.store.toolSettings.wand.tolerance, min: 4, max: 120 })}</div>
        <div style="min-width:150px">${slider({ id: 'opt-wand-feather', label: t('feather'), value: this.store.toolSettings.wand.feather, min: 0, max: 12 })}</div>
        <button class="chip" id="opt-wand-panel">${t('bgRemove')}</button>
      </div>`;
    } else if (tool === 'eyedropper') {
      html = `<div class="row"><span class="small-note">${t('pickColor')}</span><span class="swatch" id="opt-picked" style="background:${this.store.toolSettings.brush.color}"></span></div>`;
    } else {
      html = `<div class="row"><span class="small-note">${t('tipPan')}</span></div>`;
    }
    bar.innerHTML = html;

    // wire whatever this tool rendered
    if (tool === 'brush') {
      bindColor(bar, 'opt-brush-color', (v) => { this.store.toolSettings.brush.color = v; });
      bindSlider(bar, 'opt-brush-size', (v) => { this.store.toolSettings.brush.size = v; });
      bindSlider(bar, 'opt-brush-hard', (v) => { this.store.toolSettings.brush.hardness = v / 100; });
      bindSlider(bar, 'opt-brush-op', (v) => { this.store.toolSettings.brush.opacity = v / 100; });
      const headSel = bar.querySelector('#opt-brush-head');
      headSel?.addEventListener('change', () => { this.store.toolSettings.brush.head = headSel.value; });
    } else if (tool === 'eraser') {
      bindSlider(bar, 'opt-er-size', (v) => { this.store.toolSettings.eraser.size = v; });
      bindSlider(bar, 'opt-er-hard', (v) => { this.store.toolSettings.eraser.hardness = v / 100; });
      bindSlider(bar, 'opt-er-op', (v) => { this.store.toolSettings.eraser.opacity = v / 100; });
    } else if (tool === 'clone') {
      bindSeg(bar, 'opt-clone-mode', (v) => this.store.setCloneMode(v));
      bar.querySelector('#opt-clone-src').addEventListener('click', () => {
        this.store.pickCloneSource();
        this.toast('cloneTapSource');
      });
      bindSlider(bar, 'opt-clone-size', (v) => { this.store.toolSettings.clone.size = v; });
      bindSlider(bar, 'opt-clone-hard', (v) => { this.store.toolSettings.clone.hardness = v / 100; });
      bindSlider(bar, 'opt-clone-op', (v) => { this.store.toolSettings.clone.opacity = v / 100; });
    } else if (tool === 'select-rect' || tool === 'lasso') {
      bindSeg(bar, 'opt-sel-combine', (v) => this.store.setSelectCombine(v));
      bar.querySelector('#opt-sel-all').addEventListener('click', () => this.store.selectAll());
      bar.querySelector('#opt-sel-none').addEventListener('click', () => this.store.deselect());
      bar.querySelector('#opt-sel-crop').addEventListener('click', () => {
        const res = this.store.cropToSelection();
        this.toast(res.ok ? 'cropped' : (res.reason || 'noSelectionCrop'));
        if (res.ok) this.view.setDocument(this.store.doc);
      });
    } else if (tool === 'text') {
      bindColor(bar, 'opt-text-color', (v) => { this.store.toolSettings.text.color = v; const l = this.store.active; if (l?.type === 'text') this.store.updateLayer(l.id, { color: v }, { label: 'text-color' }); });
      const font = bar.querySelector('#opt-text-font');
      font.addEventListener('change', () => {
        this.store.toolSettings.text.font = font.value;
        const l = this.store.active;
        if (l?.type === 'text') this.store.updateLayer(l.id, { font: font.value }, { label: 'text-font', coalesce: false });
      });
      bar.querySelector('#opt-text-edit').addEventListener('click', () => this.openSheet('text'));
    } else if (tool === 'shape') {
      bindSeg(bar, 'opt-shape-kind', (v) => { this.store.toolSettings.shape.shape = v; });
      bindColor(bar, 'opt-shape-fill', (v) => { this.store.toolSettings.shape.fill = v; });
      bindSlider(bar, 'opt-shape-sw', (v) => { this.store.toolSettings.shape.strokeWidth = v; });
    } else if (tool === 'pen') {
      bindColor(bar, 'opt-pen-fill', (v) => {
        this.store.toolSettings.pen.fill = v;
        const layer = this.store.activePath();
        if (layer) this.store.updateLayer(layer.id, { fill: v }, { label: 'path-fill' });
      });
      bindSlider(bar, 'opt-pen-sw', (v) => {
        this.store.toolSettings.pen.strokeWidth = v;
        const layer = this.store.activePath();
        if (layer) this.store.updateLayer(layer.id, { strokeWidth: v }, { label: 'path-stroke' });
      });
      bar.querySelector('#opt-pen-close').addEventListener('click', () => {
        if (!this.store.closePath()) this.toast('pathNeedsNodes');
      });
      bar.querySelector('#opt-pen-del').addEventListener('click', () => {
        if (!this.store.deleteLastNode()) this.toast('pathNeedsNodes');
      });
      bar.querySelector('#opt-pen-done').addEventListener('click', () => this.store.setTool('move'));
    } else if (tool === 'wand') {
      bindSlider(bar, 'opt-wand-tol', (v) => { this.store.toolSettings.wand.tolerance = v; });
      bindSlider(bar, 'opt-wand-feather', (v) => { this.store.toolSettings.wand.feather = v; });
      bar.querySelector('#opt-wand-panel').addEventListener('click', () => this.openSheet('mask'));
    } else if (tool === 'move') {
      bar.querySelector('#opt-transform').addEventListener('click', () => this.openSheet('transform'));
      const gridBtn = bar.querySelector('#opt-grid');
      if (gridBtn) gridBtn.addEventListener('click', () => {
        const g = this.store.setGrid({ on: !this.store.grid.on });
        gridBtn.classList.toggle('on', g.on);
      });
      const snapBtn = bar.querySelector('#opt-snap');
      if (snapBtn) snapBtn.addEventListener('click', () => {
        const g = this.store.setGrid({ snap: !this.store.grid.snap });
        snapBtn.classList.toggle('on', g.snap);
        if (g.snap && !g.on) this.store.setGrid({ on: true });
        this.renderOptions();
      });
      bindSlider(bar, 'opt-grid-size', (v) => { this.store.setGrid({ size: v }); });
      const guidesBtn = bar.querySelector('#opt-guides');
      if (guidesBtn) guidesBtn.addEventListener('click', () => {
        this.store.guides = !this.store.guides;
        guidesBtn.classList.toggle('on', this.store.guides);
      });
    }
    this.renderSuggestions();
  }

  // Contextual suggestions: chips that follow the tool and the selection.
  renderSuggestions() {
    const host = document.getElementById('suggest-bar');
    if (!host || !this.store.doc) return;
    const items = suggestionsFor(this.store);
    if (!items.length) { host.innerHTML = ''; host.hidden = true; return; }
    host.hidden = false;
    host.innerHTML = `<span class="sg-label">${getLang() === 'ar' ? 'مقترح:' : 'Suggested:'}</span>` + items.map((it, i) => `
      <button class="sg-chip" data-sg="${i}">${esc(it.label)}${it.hint ? `<span class="sg-hint">${esc(it.hint)}</span>` : ''}</button>`).join('');
    host.querySelectorAll('[data-sg]').forEach((b) => b.addEventListener('click', () => {
      const it = items[Number(b.dataset.sg)];
      if (!it) return;
      it.run();
      this.renderSuggestions();
    }));
  }

  // ---------- top bar + bus ----------
  bindTop() {
    const { btnUndo, btnRedo, btnLang, btnMenu, docName } = this.els;
    btnUndo.addEventListener('click', () => { if (!this.store.undo()) this.toast('nothingToUndo'); });
    btnRedo.addEventListener('click', () => { if (!this.store.redo()) this.toast('nothingToRedo'); });
    // One button, every language: the panel shows what each one covers instead of flipping between two.
    btnLang.addEventListener('click', () => this.openSheet('language'));
    btnMenu.addEventListener('click', () => this.openSheet('menu'));
    docName.addEventListener('input', () => {
      this.store.doc.name = docName.value.slice(0, 80);
      this.store.commit('doc-name', { coalesce: true });
    });
    window.addEventListener('keydown', (e) => {
      // An open panel owns Tab; the editor behind it must not receive focus (req. 127).
      if (this.trapSheetTab(e)) return;
      // Escape is the way out of an open panel — measured: it closed nothing, so a keyboard user who
      // opened a panel had to reach for the mouse.
      if (e.key === 'Escape' && this.currentSheet) { e.preventDefault(); this.closeSheet(); return; }
      // Bindings live in core/shortcuts.js so the user can change them. While the
      // user is typing in a field, the keystroke belongs to that field.
      if (isTypingTarget(e)) return;
      const action = matchAction(e);
      if (!action) return;
      if (action === 'palette') return;           // the shell owns the command palette
      e.preventDefault();
      switch (action) {
        case 'undo': if (!this.store.undo()) this.toast('nothingToUndo'); break;
        case 'redo': if (!this.store.redo()) this.toast('nothingToRedo'); break;
        case 'save': this.saveNow(); break;
        case 'copy': {
          const r = this.store.copySelection();
          this.toast(r.ok ? 'copiedSelection' : (r.reason || 'noSelection'));
          break;
        }
        case 'cut': {
          const r = this.store.cutSelection();
          this.toast(r.ok ? 'cutSelectionDone' : (r.reason || 'noSelection'));
          break;
        }
        case 'paste': {
          if (this._imagePastedAt && Date.now() - this._imagePastedAt < 400) break;
          const r = this.store.pasteClipboard();
          this.toast(r.ok ? 'pasted' : (r.reason || 'emptyClipboard'));
          break;
        }
        case 'invert': {
          const r = this.store.invertSelection();
          this.toast(r.ok ? (r.inverted ? 'selectionInverted' : 'selectionRestored') : (r.reason || 'noSelection'));
          break;
        }
        case 'selectionToLayer': {
          const r = this.store.selectionToLayer();
          this.toast(r.ok ? 'selectionToLayerDone' : (r.reason || 'noSelection'));
          break;
        }
        case 'fill': {
          const r = this.store.fillSelection({ feather: this.store.fillFeather || 0 });
          this.toast(r.ok ? 'filledSelection' : (r.reason || 'noSelection'));
          break;
        }
        case 'nudgeLeft':
        case 'nudgeRight':
        case 'nudgeUp':
        case 'nudgeDown': {
          const layer = this.store.active;
          if (!layer) break;
          const step = e.shiftKey ? 10 : 1;
          const dx = action === 'nudgeLeft' ? -step : action === 'nudgeRight' ? step : 0;
          const dy = action === 'nudgeUp' ? -step : action === 'nudgeDown' ? step : 0;
          this.store.updateLayer(layer.id, { x: Math.round(layer.x + dx), y: Math.round(layer.y + dy) }, { label: 'nudge', coalesce: true });
          break;
        }
        case 'duplicateLayer': {
          const layer = this.store.active;
          if (!layer) { this.toast('noLayer'); break; }
          this.store.duplicateLayerById(layer.id);
          break;
        }
        case 'deleteLayer':
        case 'deleteLayerBack': {
          const layer = this.store.active;
          if (!layer) { this.toast('noLayer'); break; }
          this.store.deleteLayer(layer.id);
          break;
        }
        case 'brushSmaller':
          this.store.toolSettings.brush.size = Math.max(1, this.store.toolSettings.brush.size - 4);
          this.renderOptions();
          break;
        case 'brushBigger':
          this.store.toolSettings.brush.size = Math.min(200, this.store.toolSettings.brush.size + 4);
          this.renderOptions();
          break;
        default: break;
      }
    });
    window.addEventListener('beforeunload', () => { this.store.autosave.flush(); });
  }

  bindBus() {
    this.bus.on('history:changed', () => this.updateHistoryButtons());
    this.bus.on('save:status', (status) => this.updateSaveState(status));
    this.bus.on('doc:changed', () => this.refreshSheetIfOpen());
    this.bus.on('doc:loaded', (doc) => {
      this.els.docName.value = doc.name;
      this.updateHistoryButtons();
    });
    this.bus.on('layer:selected', () => this.refreshSheetIfOpen());
    this.bus.on('text:edit', (layerId) => this.openSheet('text', { layerId }));
    this.bus.on('toast', (key) => this.toast(key));
    // A producer that stages a proposal sends the person to the review panel instead of applying it.
    this.bus.on('sheet:open', (kind) => { if (typeof kind === 'string') this.openSheet(kind); });
    this.bus.on('color:picked', ({ hex, empty }) => {
      if (empty) { this.toast('noSelection'); return; }
      this.store.toolSettings.brush.color = hex;
      pushRecent(hex);   // eyedropper picks are "used colours" too
      if (this.store.tool === 'brush') this.renderOptions();
      this.toast(hex, true);
    });
    this.bus.on('view:changed', () => this.updateZoomLabel());
    this.els.sheetClose.addEventListener('click', () => this.closeSheet());
    this.els.scrim.addEventListener('click', () => this.closeSheet());
  }

  updateHistoryButtons() {
    const state = this.store.historyState();
    this.els.btnUndo.disabled = !state.canUndo;
    this.els.btnRedo.disabled = !state.canRedo;
  }

  updateSaveState(status) {
    const el = this.els.saveState;
    el.classList.remove('saving', 'error');
    if (status === 'saving') { el.textContent = t('saving'); el.classList.add('saving'); }
    else if (status === 'error') {
      el.textContent = t('saveError');
      el.classList.add('error');
      // A red word is not enough on the day the storage is full: say what happened and what to do
      // about it, once per failing run (not on every debounced retry).
      if (!this.saveWarned) {
        this.saveWarned = true;
        import('../engines/storage-engine.js').then((m) => {
          this.toast(m.saveFailureMessage(this.store.saveError, getLang() === 'ar'), true);
        }).catch(() => {});
      }
    } else {
      el.textContent = t('saved');
      this.saveWarned = false;
    }
  }

  updateZoomLabel() {
    const zoom = Math.round(this.store.view.zoom * 100);
    this.els.zoomFit.textContent = `${zoom}%`;
    this.els.docBadge.textContent = `${this.store.doc.width}×${this.store.doc.height}`;
  }

  refreshAll() {
    this.buildToolbar();
    this.renderOptions();
    this.updateHistoryButtons();
    this.updateSaveState(this.store.saveState);
    this.updateZoomLabel();
    if (this.currentSheet) this.openSheet(this.currentSheet.kind, this.currentSheet.opts);
  }

  // ---------- sheets ----------
  async sheetFor(kind, opts = {}) {
    const handlers = {
      // Sheets show their own result messages through this, in the user's language.
      // Sheets pass finished Arabic sentences, so they go through the raw path; `ok` is accepted
      // for callers that want to branch on failure later.
      toast: (text, ok = true) => { this.toast(String(text), true); return ok; },
      importImage: () => this.fileInput.click(),
      openSheet: (kind) => this.openSheet(kind),
      exportAs: (format, quality, opts) => this.exportAs(format, quality, opts),
      exportPagesZip: (quality, opts) => this.exportPagesZip(quality, opts),
      copyImage: (opts) => this.copyImageToClipboard(opts),
      exportOpts: () => this.exportOpts || { scale: 1, transparent: false },
      setExportOpts: (opts) => { this.exportOpts = opts; },
      saveNow: () => this.saveNow(),
      sharePng: () => this.sharePng && this.sharePng(),
      newDocument: () => this.openNewDocModal(),
      duplicateDocument: () => { this.store.duplicateCurrent(); this.toast('projectSaved'); },
      openProject: (id) => this.openProject(id),
      openProjectFile: () => {
        this.projectMode = true;
        this.fileInput.accept = '.json,application/json';
        this.fileInput.click();
      },
      refresh: () => { this.updateZoomLabel(); if (this.currentSheet) this.openSheet(this.currentSheet.kind, this.currentSheet.opts); }
    };
    switch (kind) {
      case 'layers': { const m = await import('./sheets/pack1.js'); return m.layersSheet(this.store); }
      case 'text': { const m = await import('./sheets/pack1.js'); return m.textSheet(this.store, opts.layerId); }
      case 'adjust': { const m = await import('./sheets/pack2.js'); return m.adjustSheet(this.store); }
      case 'transform': { const m = await import('./sheets/pack4.js'); return m.transformSheet(this.store); }
      case 'doc': { const m = await import('./sheets/pack4.js'); return m.docSheet(this.store, handlers); }
      case 'projects': { const m = await import('./sheets/pack2.js'); return m.projectsSheet(this.store, handlers); }
      case 'filters': { const m = await import('./sheets/pack4.js'); return m.filtersSheet(this.store); }
      case 'mask': { const m = await import('./sheets/pack3.js'); return m.maskSheet(this.store); }
      case 'shapes': { const m = await import('./sheets/pack1.js'); return m.shapesSheet(this.store); }
      case 'smartLayout': { const m = await import('./sheets/pack1.js'); return m.smartLayoutSheet(this.store); }
      case 'templates': { const m = await import('./sheets/pack2.js'); return m.templatesSheet(this.store, { onLoad: () => this.closeSheet() }); }
      case 'perspective': { const m = await import('./sheets/pack4.js'); return m.perspectiveSheet(this.store); }
      case 'videoLayer': { const m = await import('./sheets/pack2.js'); return m.videoLayerSheet(this.store, {
        refresh: handlers.refresh,
        openTrim: () => this.openSheet('videoTrim'),
        addImageLayer: (src, w, h) => this.store.addImageLayer(src, w || 1024, h || 1024, 'فريم فيديو')
      }); }
      case 'videoTrim': { const m = await import('./sheets/pack2.js'); return m.videoTrimSheet(this.store, {
        openLayerSheet: () => this.openSheet('videoLayer'),
        addImageLayer: (src, w, h) => this.store.addImageLayer(src, w || 1024, h || 1024, 'فريم فيديو')
      }); }
      case 'faceSwap': { const m = await import('./sheets/pack1.js'); return m.faceSwapSheet(this.store, {
        refresh: handlers.refresh,
        addImageLayer: (src) => this.store.addImageLayer(src, 1024, 1024, t('faceSwap'))
      }); }
      case 'assets': { const m = await import('./sheets/pack3.js'); return m.assetsSheet(this.store, { refresh: handlers.refresh }); }
      case 'aiKilo': { const m = await import('./sheets/pack4.js'); return m.aiKiloSheet(this.store, { refresh: handlers.refresh }); }
      case 'history': { const m = await import('./sheets/pack3.js'); return m.historySheet(this.store); }
      case 'versions': { const m = await import('./sheets/pack1.js'); return m.versionsSheet(this.store); }
      case 'export': { const m = await import('./sheets/pack3.js'); return m.exportSheet(this.store, handlers); }
      case 'share': { const m = await import('./sheets/pack1.js'); return m.shareSheet(this.store, { sharePng: handlers.sharePng }); }
      case 'plugins': { const m = await import('./sheets/pack3.js'); return m.pluginsSheet(this.store, { refresh: handlers.refresh, toast: (key) => this.toast(key) }); }
      case 'ocr': { const m = await import('./sheets/pack3.js'); return m.ocrSheet(this.store, { refresh: handlers.refresh, toast: (key) => this.toast(key) }); }
      case 'prompt': { const m = await import('./sheets/pack4.js'); return m.promptSheet(this.store, { toast: (key) => this.toast(key), openSheet: (id) => this.openSheet(id) }); }
      case 'scene3d': { const m = await import('./sheets/pack2.js'); return m.scene3dSheet(this.store, { refresh: handlers.refresh }); }
      case 'ai': { const m = await import('./sheets/pack4.js'); return m.aiSheet(this.store, { openPrompt: () => this.openSheet('prompt') }); }
      case 'analysis': { const m = await import('./sheets/pack3.js'); return m.analysisSheet(this.store, {}); }
      case 'metrics': { const m = await import('./sheets/metrics-sheet.js'); return m.metricsSheet(this.store, {}); }
      case 'preflight': { const m = await import('./sheets/preflight-sheet.js'); return m.preflightSheet(this.store); }
      case 'elements': { const m = await import('./sheets/elements-sheet.js'); return m.elementsSheet(this.store, {}); }
      case 'colourCorrect': { const m = await import('./sheets/colour-correct-sheet.js'); return m.colourCorrectSheet(this.store); }
      case 'extract': { const m = await import('./sheets/pack1.js'); return m.extractSheet(this.store, { toast: (key) => this.toast(key) }); }
      case 'assistant': { const m = await import('./sheets/pack3.js'); return m.assistantSheet(this.store, { openSheet: (id) => this.openSheet(id) }); }
      case 'review': { const m = await import('./sheets/review-sheet.js'); return m.reviewSheet(this.store); }
      case 'approvals': { const m = await import('./sheets/approvals-sheet.js'); return m.approvalsSheet(this.store); }
      case 'orchestrator': { const m = await import('./sheets/orchestrator-sheet.js'); return m.orchestratorSheet(this.store, { openSheet: (id) => this.openSheet(id) }); }
      case 'aiPermissions': { const m = await import('./sheets/ai-permissions-sheet.js'); return m.aiPermissionsSheet(); }
      case 'compare': { const m = await import('./sheets/compare-sheet.js'); return m.compareSheet(this.store); }
      case 'theme': { const m = await import('./sheets/theme-sheet.js'); return m.themeSheet(); }
      case 'chart': { const m = await import('./sheets/chart-sheet.js'); return m.chartSheet(this.store); }
      case 'consistency': {
        const m = await import('./sheets/consistency-sheet.js');
        // Every sheet kind this build can open, so a menu row that points nowhere is caught.
        const known = ['layers','text','adjust','transform','doc','projects','filters','mask','shapes','smartLayout','templates','perspective','videoLayer','videoTrim','faceSwap','assets','aiKilo','history','versions','export','share','plugins','ocr','prompt','scene3d','ai','analysis','extract','assistant','workflow','apiKeys','pages','settingsIO','chat','a11y','guide','about','shortcuts','review','approvals','orchestrator','aiPermissions','compare','theme','chart','consistency','issue','localEdit','colorManage','colourAnalysis','improvements','reference','tokens','responsive','engines','projectSafety','assetSearch','patterns','decisions','metrics','preflight','elements','colourCorrect','knowledge','security','adr','perf','apiContract','docsHub','resources','dependencies','workspaces','referenceSets','knowledgeIndex','knowledgeUpdates','ossCompliance','aiRouter','analysisAgent','language','menu','promptBuilder','artDirector','assetHealth','psdClean','photopea','sensor','precisePrompt'];
        return m.consistencySheet({ menuItems: MENU_ITEMS, knownSheets: known });
      }
      case 'workflow': { const m = await import('./sheets/pack1.js'); return m.workflowSheet(this.store, { openImport: () => handlers.importImage() }); }
      case 'apiKeys': { const m = await import('./sheets/pack2.js'); return m.apiKeysSheet(this.store, {}); }
      case 'pages': { const m = await import('./sheets/pack2.js'); return m.pagesSheet(this.store); }
      case 'settingsIO': { const m = await import('./sheets/pack4.js'); return m.settingsSheet(this.store, { refresh: handlers.refresh }); }
      case 'chat': { const m = await import('./sheets/pack2.js'); return m.chatSheet(this.store, { openAI: () => this.openSheet('ai') }); }
      case 'a11y': { const m = await import('./sheets/a11y-sheet.js'); return m.a11ySheet(); }
      case 'colourAnalysis': { const m = await import('./sheets/colour-analysis-sheet.js'); return m.colourAnalysisSheet(this.store); }
      case 'improvements': { const m = await import('./sheets/improvements-sheet.js'); return m.improvementsSheet(this.store); }
      case 'cinematic': { const m = await import('./sheets/cinematic-sheet.js'); return m.cinematicSheet(this.store); }
      case 'designKnowledge': { const m = await import('./sheets/design-knowledge-sheet.js'); return m.designKnowledgeSheet(this.store); }
      case 'promptBuilder': { const m = await import('./sheets/prompt-builder-sheet.js'); return m.promptBuilderSheet(this.store); }
      case 'artDirector': { const m = await import('./sheets/art-director-sheet.js'); return m.artDirectorSheet(this.store); }
      case 'psdClean': { const m = await import('./sheets/psd-clean-sheet.js'); return m.psdCleanSheet(this.store); }
      case 'photopea': { const m = await import('./sheets/photopea-sheet.js'); return m.photopeaSheet(this.store); }
      case 'sensor': { const m = await import('./sheets/sensor-sheet.js'); return m.sensorSheet(this.store, handlers); }
      case 'assetHealth': { const m = await import('./sheets/asset-health-sheet.js'); return m.assetHealthSheet(this.store, handlers); }
      case 'precisePrompt': { const m = await import('./sheets/precise-prompt-sheet.js'); return m.precisePromptSheet(this.store, handlers); }
      case 'reference': { const m = await import('./sheets/reference-sheet.js'); return m.referenceSheet(this.store); }
      case 'tokens': { const m = await import('./sheets/tokens-sheet.js'); return m.tokensSheet(this.store); }
      case 'responsive': { const m = await import('./sheets/responsive-sheet.js'); return m.responsiveSheet(this.store); }
      case 'engines': { const m = await import('./sheets/engines-sheet.js'); return m.enginesSheet(this.store); }
      case 'projectSafety': { const m = await import('./sheets/project-safety-sheet.js'); return m.projectSafetySheet(this.store); }
      case 'assetSearch': { const m = await import('./sheets/asset-search-sheet.js'); return m.assetSearchSheet(this.store); }
      case 'patterns': { const m = await import('./sheets/patterns-sheet.js'); return m.patternsSheet(this.store); }
      case 'decisions': { const m = await import('./sheets/decisions-sheet.js'); return m.decisionsSheet(this.store); }
      case 'knowledge': { const m = await import('./sheets/knowledge-sheet.js'); return m.knowledgeSheet(this.store); }
      case 'security': { const m = await import('./sheets/security-sheet.js'); return m.securitySheet(this.store); }
      case 'adr': { const m = await import('./sheets/adr-sheet.js'); return m.adrSheet(this.store); }
      case 'perf': { const m = await import('./sheets/perf-sheet.js'); return m.perfSheet(this.store); }
      case 'apiContract': { const m = await import('./sheets/api-contract-sheet.js'); return m.apiContractSheet(this.store); }
      case 'docsHub': { const m = await import('./sheets/docs-hub-sheet.js'); return m.docsHubSheet(); }
      case 'resources': { const m = await import('./sheets/resource-sheet.js'); return m.resourceSheet(this.store); }
      case 'dependencies': { const m = await import('./sheets/dependency-sheet.js'); return m.dependencySheet(this.store); }
      case 'workspaces': { const m = await import('./sheets/workspace-sheet.js'); return m.workspaceSheet(this.store, { shell: this.shell }); }
      case 'referenceSets': { const m = await import('./sheets/reference-collections-sheet.js'); return m.referenceCollectionsSheet(this.store); }
      case 'knowledgeIndex': { const m = await import('./sheets/knowledge-index-sheet.js'); return m.knowledgeIndexSheet(this.store, { openSheet: (id) => this.openSheet(id) }); }
      case 'knowledgeUpdates': { const m = await import('./sheets/knowledge-updates-sheet.js'); return m.knowledgeUpdatesSheet(this.store, { openSheet: (id) => this.openSheet(id) }); }
      case 'ossCompliance': { const m = await import('./sheets/oss-sheet.js'); return m.ossSheet({ openSheet: (id) => this.openSheet(id) }); }
      case 'aiRouter': { const m = await import('./sheets/ai-router-sheet.js'); return m.aiRouterSheet(); }
      case 'analysisAgent': { const m = await import('./sheets/analysis-agent-sheet.js'); return m.analysisAgentSheet(this.store); }
      case 'language': { const m = await import('./sheets/language-sheet.js'); return m.languageSheet(); }
      case 'colorManage': { const m = await import('./sheets/color-manage-sheet.js'); return m.colorManageSheet(this.store); }
      case 'localEdit': { const m = await import('./sheets/local-edit-sheet.js'); return m.localEditSheet(this.store); }
      case 'issue': { const m = await import('./sheets/issue-report-sheet.js'); return m.issueReportSheet(this.store, opts); }
      case 'guide': { const m = await import('./sheets/guide-sheet.js'); return m.guideSheet(this.store, { openSheet: (id) => this.openSheet(id), setTool: (id) => this.store.setTool(id) }); }
      case 'about': { const m = await import('./sheets/pack3.js'); return m.aboutSheet(); }
      case 'shortcuts': { const m = await import('./sheets/pack4.js'); return m.shortcutsSheet(); }
      case 'menu':
      default: {
        // Beginner mode hides the machinery, not the design tools: the rows stay one switch away.
        const items = MENU_ITEMS.filter((m) => showsSheet(m.kind));
        const mode = getMode();
        // On a phone the menu bar is hidden, so the five menus live here: the same rows, the same
        // actions, reachable from ☰. Without this the whole File/Edit/Image menu tree was desktop-only.
        const menus = (this.shell && typeof this.shell.menuDefs === 'function') ? this.shell.menuDefs() : [];
        const menuHtml = menus.map((m) => {
          const rows = (m.items || []).filter((it) => it && !it.sep && typeof it.run === 'function');
          if (!rows.length) return '';
          return `<div class="group" data-menu-group="${m.id}">
            <strong style="display:block;font-size:12px;margin-bottom:6px">${m.label}</strong>
            <div class="row wrap">${rows.map((it, i) => `<button class="chip" data-menu-run="${m.id}:${i}">${it.label}</button>`).join('')}</div>
          </div>`;
        }).join('');
        return {
          title: t('menu'),
          html: `${menuHtml}<div class="group">
            <div class="row wrap" style="gap:6px;align-items:center;margin-bottom:8px">
              <strong style="flex:1;min-width:110px;font-size:12px">${t('usageMode')}</strong>
              ${MODES.map((m) => `<button class="chip ${m.id === mode ? 'on' : ''}" data-mode="${m.id}">${t(m.id === 'beginner' ? 'modeBeginner' : 'modeExpert')}</button>`).join('')}
            </div>
            <p class="small-note" id="mode-hint">${t(mode === 'beginner' ? 'modeBeginnerHint' : 'modeExpertHint')}</p>
            <p class="small-note" id="mode-count">${modeCounts(mode, getLang())}</p>
            <div class="row wrap">${items.map((m) => `<button class="chip" data-open-sheet="${m.kind}">${t(m.label)}</button>`).join('')}</div>
          </div>`,
          bind: (root) => {
            root.querySelectorAll('[data-menu-run]').forEach((b) => b.addEventListener('click', () => {
              const [menuId, idx] = String(b.dataset.menuRun).split(':');
              const menu = menus.find((m) => m.id === menuId);
              const rows = menu ? (menu.items || []).filter((it) => it && !it.sep && typeof it.run === 'function') : [];
              const item = rows[Number(idx)];
              if (!item) return;
              this.closeSheet();
              try { item.run(); } catch (err) { this.toast(String((err && err.message) || err)); }
            }));
            root.querySelectorAll('[data-open-sheet]').forEach((b) => b.addEventListener('click', () => this.openSheet(b.dataset.openSheet)));
            root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
              const next = setMode(b.dataset.mode);
              this.buildToolbar();
              this.bus.emit('mode:changed', next);
              this.toast(next === 'beginner' ? 'modeIsBeginner' : 'modeIsExpert');
              this.openSheet('menu');
            }));
          }
        };
      }
    }
  }

  async openSheet(kind, opts = {}) {
    this.hideToast();
    // Wide screen: layers / adjust / text are already docked beside the canvas, so asking for them
    // docks the panel instead of covering the work with the phone sheet (req. 146).
    if (this.shell && typeof this.shell.setSide === 'function' && this.shell.setSide(kind)) return;
    // The first-run card sits above every panel by design (it is a takeover), so a panel opened while
    // it is up would render underneath it. Opening a panel is the user moving on: drop the card first.
    if (typeof document !== 'undefined' && document.getElementById('first-run')) {
      try { (await import('./first-run.js')).dismissFirstRun(); } catch { /* cosmetic */ }
    }
    // Error boundary per panel (req. 274): a panel that throws must say so inside the panel and offer
    // a way out, instead of leaving an empty sheet — or taking the whole app down with it.
    let sheet;
    try {
      sheet = await this.sheetFor(kind, opts);
      if (!sheet || typeof sheet.html !== 'string') throw new Error(`panel ${kind} returned nothing`);
    } catch (err) {
      this.showPanelError(kind, opts, err);
      return;
    }
    this.currentSheet = { kind, opts };
    this.els.sheetTitle.textContent = sheet.title;
    this.els.sheetBody.innerHTML = sheet.html;
    this.els.sheet.hidden = false;
    this.els.scrim.hidden = false;
    document.body.classList.add('sheet-open');
    this.els.sheetBody.scrollTop = 0;
    // The panel's height follows its content and the window, so its top edge is watched rather than
    // assumed: the toast docks to it and the reserved space is measured against it.
    if (!this.sheetSizeObserver && typeof ResizeObserver === 'function') {
      this.sheetSizeObserver = new ResizeObserver(() => this.reserveFloaters());
      this.sheetSizeObserver.observe(this.els.sheet);
    }
    this.reserveFloaters();
    try {
      sheet.bind(this.els.sheetBody, () => this.openSheet(kind, opts));
    } catch (err) {
      // The panel drew but its wiring failed: same boundary, same way out.
      this.showPanelError(kind, opts, err);
      return;
    }
    this.els.sheetBody.addEventListener('sheet:refresh', () => this.openSheet(kind, opts));
    this.els.sheetBody.addEventListener('pick-image', (e) => {
      this.importMode = e.detail?.mode === 'replace' ? 'replace' : 'add';
      this.fileInput.click();
    });
    this.els.sheetBody.addEventListener('pointerdown', () => { this.sheetPointerDown = true; });
    window.addEventListener('pointerup', () => { this.sheetPointerDown = false; });
    // Keyboard and screen-reader users (req. 127): the panel is a modal, so it says so, focus moves into
    // it, Tab stays inside while it is open, and closing puts focus back where the user came from.
    this.els.sheet.setAttribute('role', 'dialog');
    this.els.sheet.setAttribute('aria-modal', 'true');
    this.els.sheet.setAttribute('aria-label', sheet.title || kind);
    if (!this._focusBeforeSheet) this._focusBeforeSheet = document.activeElement;
    const first = this.els.sheetBody.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    try { (first || this.els.sheet).focus({ preventScroll: true }); } catch { /* focus is best-effort */ }
  }

  // Tab must not walk out of an open panel into the editor behind it.
  trapSheetTab(e) {
    if (!this.currentSheet || e.key !== 'Tab') return false;
    const sheet = this.els.sheet;
    if (sheet.hidden) return false;
    const items = [...sheet.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!items.length) return false;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!sheet.contains(active)) { e.preventDefault(); first.focus(); return true; }
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); return true; }
    if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); return true; }
    return false;
  }

  // Never rebuild a panel while the user is typing in it or dragging one of its sliders.
  refreshSheetIfOpen() {
    if (!this.currentSheet) return;
    const kind = this.currentSheet.kind;
    if (kind !== 'layers') return;
    if (this.sheetPointerDown) return;
    const active = document.activeElement;
    if (active && this.els.sheetBody.contains(active)) return;
    clearTimeout(this.sheetRefreshTimer);
    this.sheetRefreshTimer = setTimeout(() => {
      if (!this.currentSheet || this.currentSheet.kind !== 'layers') return;
      const scroll = this.els.sheetBody.scrollTop;
      this.openSheet('layers', this.currentSheet.opts);
      this.els.sheetBody.scrollTop = scroll;
    }, 300);
  }

  // What a user sees when a panel fails: what happened, that their work is safe, and three ways on.
  showPanelError(kind, opts, err) {
    const message = String((err && (err.message || err)) || 'unknown');
    this.currentSheet = { kind, opts };
    this.els.sheetTitle.textContent = t('panelErrorTitle');
    this.els.sheetBody.innerHTML = `
      <div class="group">
        <p class="small-note">${t('panelErrorBody')}</p>
        <p class="small-note" style="opacity:.65">${t('panelErrorWhich')}: ${esc(String(kind))}</p>
        <div class="row wrap">
          <button class="btn primary" id="pe-retry">${t('panelErrorRetry')}</button>
          <button class="btn" id="pe-report">${t('panelErrorReport')}</button>
          <button class="btn" id="pe-guide">${t('panelErrorGuide')}</button>
          <button class="btn" id="pe-close">${t('close')}</button>
        </div>
      </div>`;
    this.els.sheet.hidden = false;
    this.els.scrim.hidden = false;
    document.body.classList.add('sheet-open');
    this.reserveFloaters();
    this.els.sheetBody.querySelector('#pe-retry')?.addEventListener('click', () => this.openSheet(kind, opts));
    this.els.sheetBody.querySelector('#pe-guide')?.addEventListener('click', () => this.openSheet('guide'));
    this.els.sheetBody.querySelector('#pe-report')?.addEventListener('click', () => this.openSheet('issue', { kind: 'crash', panel: kind }));
    this.els.sheetBody.querySelector('#pe-close')?.addEventListener('click', () => this.closeSheet());
    // The crash is still a crash: the app-wide bar records it, and the work is already saved.
    import('../engines/app-health.js').then((m) => m.reportError(new Error(`${kind}: ${message}`))).catch(() => {});
    this.bus.emit('panel:error', { kind, message });
  }

  closeSheet() {
    this.els.sheet.hidden = true;
    this.els.scrim.hidden = true;
    this.currentSheet = null;
    document.body.classList.remove('sheet-open');
    this.reserveFloaters();
    // Back to where the user was before the panel took over (req. 127).
    const back = this._focusBeforeSheet;
    this._focusBeforeSheet = null;
    if (back && typeof back.focus === 'function' && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch { /* gone */ } }
  }

  // Nothing that floats may cover a panel. Two things happen here:
  //   · --sheet-h tells the toast where the panel's top edge is, so the toast parks above it;
  //   · --float-h reserves room inside the panel for any notice that still renders above it, so the
  //     last row of the panel is never the thing hidden underneath a banner.
  reserveFloaters() {
    const root = document.documentElement;
    const sheet = this.els.sheet;
    const sheetOpen = !!(sheet && !sheet.hidden);
    const sr = sheetOpen ? sheet.getBoundingClientRect() : null;
    const sheetZ = sheetOpen ? (Number(getComputedStyle(sheet).zIndex) || 0) : 0;
    // Every fixed overlay is a direct child of body, so one pass over body.children finds any notice,
    // including ones added later by other modules. Full-screen takeovers (a modal, the first-run tour,
    // the big preview) are deliberately not notices: they own the screen and bring their own way out.
    let reserve = 0;
    let noticeH = 0;
    for (const el of document.body.children) {
      if (el === sheet || el === this.els.scrim || el === this.els.toast) continue;
      if (el.id === 'big-preview' || el.id === 'first-run') continue;
      if (el.classList.contains('modal') || el.classList.contains('cp-scrim')) continue;
      if (el.hidden) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed') continue;
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (!r.height || r.height > window.innerHeight * 0.5) continue; // a takeover, not a notice
      const z = Number(cs.zIndex) || 0;
      // A notice parked on the bottom edge pushes the toast up, so the two never sit on each other.
      if (r.bottom >= window.innerHeight - 40) noticeH = Math.max(noticeH, Math.round(window.innerHeight - r.top));
      if (!sheetOpen || z <= sheetZ) continue; // behind the panel: it cannot cover anything
      const overlapX = Math.min(r.right, sr.right) - Math.max(r.left, sr.left);
      const overlapY = Math.min(r.bottom, sr.bottom) - Math.max(r.top, sr.top);
      if (overlapX > 0 && overlapY > 0) reserve = Math.max(reserve, Math.round(overlapY));
    }
    if (noticeH > 0) root.style.setProperty('--notice-h', `${noticeH}px`);
    else root.style.removeProperty('--notice-h');
    if (!sheetOpen) {
      root.style.removeProperty('--sheet-h');
      root.style.removeProperty('--float-h');
      return;
    }
    root.style.setProperty('--sheet-h', `${Math.round(sr.height)}px`);
    if (reserve > 0) root.style.setProperty('--float-h', `${reserve}px`);
    else root.style.removeProperty('--float-h');
  }

  // ---------- new document modal ----------
  openNewDocModal() {
    const modal = this.els.newDocModal;
    const body = this.els.newDocBody;
    let preset = PRESETS[0];
    let background = 'transparent';
    body.innerHTML = `
      <h2>${t('newDoc')}</h2>
      <div class="field"><span class="lbl">${t('preset')}</span>
        <div class="preset-grid" id="preset-grid">${PRESETS.map((p) => `
          <button class="preset ${p.id === preset.id ? 'on' : ''}" data-preset="${p.id}">${getLang() === 'ar' ? p.ar : p.en}<small>${p.w} × ${p.h}</small></button>`).join('')}
        </div>
      </div>
      <div class="row">
        <div class="field grow"><span class="lbl">${t('width')}</span><input type="number" id="nd-w" value="${preset.w}" min="16" max="5000"></div>
        <div class="field grow"><span class="lbl">${t('height')}</span><input type="number" id="nd-h" value="${preset.h}" min="16" max="5000"></div>
      </div>
      <div class="row">
        <div class="field grow"><span class="lbl">${t('background')}</span>
          ${seg({ id: 'nd-bg', value: 'transparent', options: [{ value: 'transparent', label: t('transparent') }, { value: 'color', label: t('solidColor') }] })}
        </div>
        <input type="color" id="nd-bg-color" value="#ffffff">
      </div>
      <div class="row">
        <button class="btn grow" id="nd-cancel">${t('cancel')}</button>
        <button class="btn primary grow" id="nd-create">${t('create')}</button>
      </div>`;
    modal.hidden = false;
    const w = body.querySelector('#nd-w');
    const h = body.querySelector('#nd-h');
    body.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        preset = PRESETS.find((p) => p.id === btn.dataset.preset);
        body.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('on', b === btn));
        w.value = preset.w; h.value = preset.h;
      });
    });
    bindSeg(body, 'nd-bg', (v) => { background = v; });
    body.querySelector('#nd-cancel').addEventListener('click', () => { modal.hidden = true; });
    body.querySelector('#nd-create').addEventListener('click', () => {
      const width = Number(w.value), height = Number(h.value);
      if (!width || !height || width < 16 || height < 16) { this.toast('invalidNumber'); return; }
      modal.hidden = true;
      this.closeSheet();
      this.store.newDocument({
        name: `${preset.id}-${width}x${height}`,
        width, height,
        background,
        backgroundColor: body.querySelector('#nd-bg-color').value
      });
      this.els.docName.value = this.store.doc.name;
      this.toast('projectSaved');
    });
  }

  // ---------- actions ----------
  async handleProjectImport(file) {
    if (!file) return;
    const text = await file.text();
    const res = await this.store.importProjectFile(text);
    if (res.ok) {
      // An upgraded file says so instead of the generic "opened": the user should know why a very old
      // project may look slightly different (req. 142/271).
      this.toast(res.migrated ? 'fileUpgraded' : 'projectOpened');
      this.els.docName.value = this.store.doc.name;
      this.view.setDocument(this.store.doc);
      this.refreshAll();
    } else {
      this.toast(res.reason === 'notProject' ? 'notProjectFile' : (res.reason === 'notJson' ? 'notJsonFile' : 'loadFailed'));
    }
  }

  // One image from anywhere — the import button, a drag from the desktop, or the
  // clipboard — ends up as the same layer with the same checks.
  // A picture bigger than the document is fitted to it, and that used to happen in silence: an 8000px
  // photo landed as 1080 and nobody said so. The note carries the three numbers — what came in, what the
  // document is, and what the layer became — and it never blocks the import.
  // Returns the sentence to show instead of the plain «imported», so the two never fight over the toast.
  noteIfFitted(naturalW, naturalH, layer) {
    const doc = this.store && this.store.doc;
    if (!doc || !layer) return '';
    if (naturalW <= doc.width && naturalH <= doc.height) return '';
    return `الصورة ${naturalW}×${naturalH} أكبر من التصميم ${doc.width}×${doc.height} — دخلت بمقاس ${layer.w}×${layer.h} عشان تبان كاملة`;
  }

  async importImageFile(file, { name = '' } = {}) {
    if (!file) return { ok: false, reason: 'noFile' };
    // A PDF opens as the page image inside it. That is a flat page, and it says so: the text in it is
    // not editable, and a vector-only PDF is refused with its reason instead of a blank canvas.
    if (/pdf/i.test(file.type || '') || /\.pdf$/i.test(file.name || '')) {
      const { readPdfPageImage } = await import('../engines/pdf-reader.js');
      const res = await readPdfPageImage(file).catch((err) => ({ ok: false, reason: 'read', message: String(err && err.message || err) }));
      if (!res.ok) {
        this.bus?.emit?.('toast', res.message || 'الملف مش مدعوم');
        return { ok: false, reason: res.reason, message: res.message };
      }
      this.store.addImageLayer(res.dataUrl, res.width, res.height, (name || file.name || 'PDF').replace(/\.pdf$/i, '').slice(0, 40) || 'PDF');
      this.toast(`اتفتح كصفحة مسطّحة — النصوص مش قابلة للتعديل (${res.width}×${res.height}${res.pages > 1 ? ` · ${res.pages} صفحات، الصفحة الأولى` : ''})`);
      this.refreshSheetIfOpen?.();
      return { ok: true, flat: true, width: res.width, height: res.height, pages: res.pages, kind: res.kind };
    }
    // A PSD opens as its real layers: rect, name, blend mode, opacity and visibility carried across.
    // Groups are the one thing the document model has no shape for yet, so their children come in as
    // layers carrying the group's name and its opacity, and the toast says so — never silently flat.
    if (/\.psd$/i.test(file.name || '') || /photoshop/i.test(file.type || '')) {
      const { readPsd, layerToRgba } = await import('../engines/psd-reader.js');
      const buf = new Uint8Array(await file.arrayBuffer());
      const inflate = (u) => {
        const ds = new DecompressionStream('deflate');
        const stream = new Blob([u]).stream().pipeThrough(ds);
        return new Response(stream).arrayBuffer().then((b) => new Uint8Array(b));
      };
      let parsed;
      try {
        parsed = await readPsdAsync(buf, inflate, readPsd);
      } catch (err) {
        this.toast('الملف مقدرش يتقرا');
        return { ok: false, reason: 'read', message: String(err && err.message || err) };
      }
      if (!parsed.ok) {
        const why = {
          notPsd: 'الملف ده مش PSD حقيقي',
          psdDepth: `PSD بـ${parsed.depth} بت لكل قناة — البرنامج بيقرا ٨ بت بس`,
          psdColorMode: `PSD بوضع ألوان ${parsed.colorMode} — البرنامج بيقرا RGB بس (CMYK مرفوض صريح)`,
          psdVersion: 'نسخة PSD مش مدعومة'
        }[parsed.reason] || 'الملف مش مدعوم';
        this.toast(why);
        return { ok: false, reason: parsed.reason, message: why };
      }
      const toCanvas = (rec) => {
        const c = document.createElement('canvas');
        c.width = Math.max(1, rec.width); c.height = Math.max(1, rec.height);
        const ctx = c.getContext('2d');
        const img = ctx.createImageData(c.width, c.height);
        img.data.set(layerToRgba(rec));
        ctx.putImageData(img, 0, 0);
        return c.toDataURL('image/png');
      };
      // Opening a file means opening its canvas too: an empty document takes the PSD's own size. A
      // document that already has work in it keeps its size, and the layers land at their own offsets.
      const wasEmpty = !(this.store.doc.layers || []).length;
      if (wasEmpty && (this.store.doc.width !== parsed.width || this.store.doc.height !== parsed.height)) {
        this.store.resizeCanvas(parsed.width, parsed.height);
      }
      // Bottom-first, the way the file stores them, so the stack lands in the same order.
      const order = [];
      const walk = (nodes, group) => {
        for (const node of [...nodes].reverse()) {
          if (node.kind === 'group') { walk(node.children, node); continue; }
          order.push({ node, group });
        }
      };
      walk(parsed.layers, null);
      // A PSD group becomes a real group here too: same folder in the layers panel, its own opacity and
      // blend, and hiding it hides its children — not a name prefix on flat layers.
      const groupIds = new Map();
      for (const { group } of order) {
        if (!group || groupIds.has(group)) continue;
        const made = this.store.addGroup(group.name || 'مجموعة');
        if (!made) continue;
        groupIds.set(group, made.id);
        this.store.setGroupOpacity(made.id, group.opacity == null ? 1 : group.opacity);
        if (group.blend && group.blend !== 'passThrough') this.store.setGroupBlend(made.id, group.blend);
        if (group.visible === false) this.store.setGroupVisible(made.id, false);
      }
      const made = [];
      const skipped = [];
      for (const { node, group } of order) {
        const rec = node.rec;
        if (!rec.width || !rec.height) { skipped.push(rec.name); continue; }
        const layer = this.store.addImageLayer(toCanvas(rec), rec.width, rec.height, rec.name);
        if (!layer) continue;
        layer.x = rec.rect.left; layer.y = rec.rect.top;
        // The group's own opacity now lives on the group, so the child keeps only its own.
        layer.opacity = Math.max(0, Math.min(1, rec.opacity));
        const gid = group ? groupIds.get(group) : null;
        if (gid) layer.group = gid;
        layer.blend = rec.blend === 'passThrough' ? 'normal' : rec.blend;
        layer.visible = rec.visible && (!group || group.visible !== false);
        // A real layer mask in the file becomes a real mask here: PSD stores 255 = shown, and this
        // app's mask hides by alpha, so the value is flipped into the hide image.
        const mp = rec.planes && rec.planes[-2];
        if (mp && rec.width && rec.height) {
          const mc = document.createElement('canvas');
          mc.width = rec.width; mc.height = rec.height;
          const mctx = mc.getContext('2d');
          const img = mctx.createImageData(rec.width, rec.height);
          for (let i = 0; i < rec.width * rec.height; i += 1) {
            const o = i * 4;
            img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 255;
            img.data[o + 3] = 255 - mp[i];
          }
          mctx.putImageData(img, 0, 0);
          const { ensureMask } = await import('../engines/mask-engine.js');
          ensureMask(layer);
          layer.mask.ops.push({ type: 'image', mode: 'hide', src: mc.toDataURL('image/png') });
          layer.mask.enabled = true;
          layer.mask.rev = (layer.mask.rev || 0) + 1;
        }
        made.push(layer);
      }
      this.store.commit('psd-import', { coalesce: false });
      const groups = parsed.flat.filter((r) => r.section === 1 || r.section === 2).length;
      const parts = [`${made.length} ${made.length === 1 ? 'طبقة' : 'طبقات'}`];
      const masked = made.filter((l) => l.mask && l.mask.enabled).length;
      if (masked) parts.push(`${masked} ${masked === 1 ? 'ماسك' : 'ماسكات'}`);
      if (groups) parts.push(`${groups} ${groups === 1 ? 'مجموعة' : 'مجموعات'} (اتفتحت طبقات باسمها)`);
      if (parsed.unmappedBlends?.length) parts.push(`blend اتحوّل: ${parsed.unmappedBlends.join(' · ')}`);
      this.toast(`PSD: ${parts.join(' · ')}`);
      this.refreshSheetIfOpen?.();
      return { ok: true, layers: made.length, groups, unmappedBlends: parsed.unmappedBlends || [], width: parsed.width, height: parsed.height };
    }
    // The type the browser reports comes from the extension; the bytes are the real answer.
    const guard = await checkFile(file, { expect: 'image' }).catch(() => ({ ok: false, reason: 'read' }));
    if (!guard.ok) {
      this.toast('loadFailed');
      this.bus?.emit?.('toast', reasonText(guard.reason, true));
      return { ok: false, reason: guard.reason, detail: guard };
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    }).catch(() => null);
    if (!dataUrl) { this.toast('loadFailed'); return { ok: false, reason: 'read' }; }
    const img = await new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = dataUrl;
    });
    if (!img) { this.toast('loadFailed'); return { ok: false, reason: 'decode' }; }
    const label = name || String(file.name || '').replace(/\.[^.]+$/, '').slice(0, 40) || 'Image';
    // An SVG with a viewBox but no width/height decodes with naturalWidth 0, which used to make a
    // zero-size layer that could not be seen or selected. Fall back to a usable canvas size.
    const w = img.naturalWidth || 1024;
    const h = img.naturalHeight || 1024;
    // A picture can be small on disk and enormous in memory: 8000×8000 is 256MB of pixels, which is a
    // crashed tab on a phone. It is scaled down to fit the cap and said out loud — with the three numbers
    // that matter: what came in, the cap, and what it became.
    const MAX_IMPORT_PIXELS = 40 * 1000 * 1000;
    let src = dataUrl;
    let outW = w;
    let outH = h;
    if (w * h > MAX_IMPORT_PIXELS) {
      const k = Math.sqrt(MAX_IMPORT_PIXELS / (w * h));
      const nw = Math.max(1, Math.round(w * k));
      const nh = Math.max(1, Math.round(h * k));
      const c = document.createElement('canvas');
      c.width = nw; c.height = nh;
      const cx = c.getContext('2d');
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(img, 0, 0, nw, nh);
      src = c.toDataURL('image/png');
      outW = nw; outH = nh;
      this.toast(`الصورة ${w}×${h} = ${Math.round((w * h) / 1e6)} ميجابكسل، والحد ${Math.round(MAX_IMPORT_PIXELS / 1e6)} — صغّرتها لـ${nw}×${nh} عشان المتصفح ما يقعش`);
    }
    const layer = this.store.addImageLayer(src, outW, outH, label);
    const fitted = this.noteIfFitted(w, h, layer);
    if (fitted) this.toast(fitted);
    else if (w * h <= MAX_IMPORT_PIXELS) this.toast('imported');
    return { ok: true, layer, scaled: outW !== w, width: outW, height: outH, original: { width: w, height: h } };
  }

  // Dropping a photo on the window and pasting one from the clipboard are how most
  // people move an image in; both used to do nothing at all.
  bindImageDropAndPaste() {
    const hasFiles = (e) => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
    window.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    window.addEventListener('drop', async (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files || []);
      // A dropped project file opens as a project, not as an image: this is the only way to open a
      // project without the system file dialog, and the only way to test file migration by hand.
      const project = files.find((f) => /\.json$/i.test(f.name) || f.type === 'application/json');
      if (project) { await this.handleProjectImport(project); return; }
      const images = files.filter(isImportableImage);
      if (!images.length) { this.toast('loadFailed'); return; }
      for (const file of images.slice(0, 8)) await this.importImageFile(file);
    });
    window.addEventListener('paste', async (e) => {
      const items = Array.from((e.clipboardData && e.clipboardData.items) || []);
      const imageItem = items.find((i) => i.kind === 'file' && /^image\//.test(i.type));
      if (!imageItem) return; // no image: the normal in-app paste keeps working
      e.preventDefault();
      this._imagePastedAt = Date.now();
      const file = imageItem.getAsFile();
      if (file) await this.importImageFile(file);
    });
  }

  async handleImport() {
    const files = [...(this.fileInput.files || [])];
    this.fileInput.value = '';
    if (this.projectMode) {
      this.projectMode = false;
      this.fileInput.accept = IMPORT_ACCEPT;
      if (files[0]) await this.handleProjectImport(files[0]);
      return;
    }
    if (!files.length) return;
    // The picker advertises PDF and PSD, and both are handled by importImageFile — but this handler used
    // to filter them out as «not an image» and answer «loadFailed», so the two files the dialog offered
    // by name were the two it refused. They go to the handler that knows them, first.
    const documents = files.filter((f) => !isImportableImage(f) && (/pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || '') || /\.psd$/i.test(f.name || '') || /photoshop/i.test(f.type || '')));
    for (const doc of documents.slice(0, 4)) await this.importImageFile(doc);
    const images = files.filter(isImportableImage);
    if (!images.length) { if (!documents.length) this.toast('loadFailed'); return; }
    const mode = this.importMode || 'add';
    this.importMode = 'add';
    const readAsDataUrl = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    // The colour profile lives in the file's bytes, not in the data URL the canvas re-encodes, so it
    // is read here and carried onto the layer (req. 110).
    const readProfile = async (file) => {
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        const found = extractProfile(buf);
        if (!found) return null;
        if (found.png) return { description: found.name || 'iCCP', colorSpace: 'RGB', supported: false, isLut: false, reason: 'pngCompressed' };
        return profileToStorable(parseIcc(found));
      } catch { return null; }
    };
    const decode = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    let added = 0;
    let replaced = false;
    for (const file of images) {
      try {
        const dataUrl = await readAsDataUrl(file);
        const img = await decode(dataUrl);
        // "replace" only makes sense for one file: it swaps the smart object's source.
        if (mode === 'replace' && !replaced && this.store.active?.smartId) {
          const res = this.store.replaceSmart(this.store.active.id, dataUrl, img.naturalWidth, img.naturalHeight);
          this.toast(res.ok ? 'smartReplaced' : (res.reason || 'loadFailed'));
          replaced = res.ok;
          continue;
        }
        const icc = await readProfile(file);
        const madeLayer = this.store.addImageLayer(dataUrl, img.naturalWidth, img.naturalHeight, file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Image', { icc });
        const fitNote = this.noteIfFitted(img.naturalWidth, img.naturalHeight, madeLayer);
        if (fitNote) this.pendingFitNote = fitNote;
        added += 1;
      } catch { /* one unreadable file must not stop the rest */ }
    }
    const fit = this.pendingFitNote || '';
    this.pendingFitNote = '';
    if (added) this.toast(fit || (added === 1 ? 'imported' : `${t('imported')}: ${added}`), added > 1);
    else if (!replaced) this.toast('loadFailed');
    this.refreshSheetIfOpen();
  }

  // Called by the worker's sync event, or by the page's own online event on browsers
  // without Background Sync. One attempt, then the queue is cleared only on success.
  async flushSaveQueue() {
    const pending = readQueue();
    if (!pending.length) return { ok: true, flushed: 0 };
    try {
      await this.store.saveProject();
      clearQueue();
      this.toast('saveQueuedFlushed');
      return { ok: true, flushed: pending.length };
    } catch (err) {
      return { ok: false, reason: 'stillOffline' };
    }
  }

  // Text the chosen font cannot draw becomes a box in the file. Checked before the export runs, named
  // in the toast, and never blocking: the user's file still gets written.
  missingGlyphReport() {
    const doc = this.store && this.store.doc;
    if (!doc || typeof document === 'undefined') return [];
    const out = [];
    for (const layer of doc.layers || []) {
      if (layer.type !== 'text' || layer.visible === false || !(layer.text || '').trim()) continue;
      try {
        const measure = canvasMeasurer(layer.font || 'Cairo', Math.round(layer.size || 48));
        const missing = probeMissing(layer.text, measure.drawGlyph);
        if (missing.length) out.push({ id: layer.id, name: layer.name || layer.text.slice(0, 16), missing });
      } catch { /* a font that cannot be measured is not a reason to stop an export */ }
    }
    return out;
  }

  async exportAs(format, quality = 0.92, opts = null) {
    try {
      const options = opts || this.exportOpts || { scale: 1, transparent: false };
      const glyphGaps = this.missingGlyphReport();
      const name = await this.store.exportTo(format, quality, options);
      // Honest wording: the file was written, but there was nothing on the canvas to put in it.
      if (this.store._lastExportBlank) this.toast(t('exportedButEmpty') + ` — ${name}`, false);
      else if (glyphGaps.length) {
        const list = glyphGaps.map((g) => `${g.name}: ${g.missing.map((c) => `"${glyphLabel(c)}"`).join(' ')}`).join(' · ');
        this.toast((getLang() === 'ar' ? 'اتصدّر، بس الخط ناقصه حروف هتطلع مربعات — ' : 'Exported, but the font is missing characters that draw as boxes — ') + list + ` — ${name}`, false);
      }
      else if (this.store._lastExportLowContrast) this.toast(t('exportLowContrast') + ` — ${name}`, false);
      else this.toast(`${t('exported')}: ${name}`, true);
    } catch (err) {
      if (err && err.reason === 'emptyRender') {
        this.toast(t('exportEmpty') || (getLang() === 'ar' ? 'التصدير طلع فاضي — مفيش محتوى في التصميم' : 'The export came out empty — there is nothing in the design'));
        return;
      }
      console.error(err);
      this.toast('saveFailed');
    }
  }

  // Copy the flattened design to the clipboard as a PNG — the fastest way into a chat or a doc.
  async copyImageToClipboard(opts = null) {
    try {
      const options = opts || this.exportOpts || { scale: 1, transparent: false };
      const { exportImage } = await import('../engines/export-engine.js');
      const res = await exportImage(this.store.doc, 'png', 0.92, { scale: options.scale, transparent: options.transparent, bleed: options.bleed });
      if (res && res.ok === false) { this.toast(getLang() === 'ar' ? 'مفيش حاجة تتنقل — التصميم فاضي' : 'Nothing to copy — the design is empty'); return { ok: false, reason: res.reason }; }
      const hasApi = typeof navigator !== 'undefined' && navigator.clipboard && typeof window.ClipboardItem === 'function';
      if (!hasApi) { this.toast('copyImageUnsupported'); return { ok: false, reason: 'noClipboardApi' }; }
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': res.blob })]);
      this.toast('imageCopied', true);
      return { ok: true, bytes: res.blob.size };
    } catch (err) {
      console.error(err);
      this.toast('copyImageUnsupported');
      return { ok: false, reason: err?.name || 'copyFailed' };
    }
  }

  async exportPagesZip(quality = 0.92, opts = null) {
    try {
      const options = opts || this.exportOpts || { scale: 1, transparent: false };
      const res = await this.store.exportPagesZip(quality, options);
      this.toast(`${t('exported')}: ${res.fileName} (${res.count})`, true);
      return res;
    } catch (err) {
      console.error(err);
      this.toast('saveFailed');
      return { ok: false };
    }
  }

  async saveNow() {
    try {
      await this.store.saveProject();
      this.toast('projectSaved');
    } catch (err) {
      console.error(err);
      // Out of luck right now: keep the save in the queue and ask the browser to wake us
      // when there is a connection again (Background Sync), or flush on the online event.
      queueSave({ kind: 'save', name: this.store.doc?.name || '' });
      const sync = await requestBackgroundSync();
      this.toast(sync.ok ? 'saveQueued' : 'saveFailed');
    }
  }

  async openProject(id) {
    try {
      const ok = await this.store.openProject(id);
      if (!ok) { this.toast('loadFailed'); return; }
      this.els.docName.value = this.store.doc.name;
      this.closeSheet();
      this.toast('projectLoaded');
    } catch (err) {
      console.error(err);
      this.toast('loadFailed');
    }
  }

  toast(text, raw = false) {
    const el = this.els.toast;
    // The toast parks above whatever the phone panel occupies: it used to sit on the colour and font
    // row for the whole four seconds, right when the user needed them.
    try {
      const panel = document.getElementById('mobile-editor-panel');
      const shown = panel && panel.offsetParent !== null && panel.getBoundingClientRect().height > 0;
      el.style.bottom = shown ? `${Math.max(12, Math.round(window.innerHeight - panel.getBoundingClientRect().top + 8))}px` : '';
    } catch { el.style.bottom = ''; }
    el.textContent = raw ? text : t(text);
    el.dir = raw ? 'ltr' : (getLang() === 'ar' ? 'rtl' : 'ltr');
    el.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.hideToast(), 1800);
  }

  hideToast() {
    clearTimeout(this.toastTimer);
    this.els.toast.hidden = true;
  }
}
