// Document tabs (req. 157): more than one project open at once, switched without reloading the
// page. Every switch saves the document you are leaving first, so a tab is never a lossy copy of
// what was on screen.
import { getLang } from '../core/i18n.js';
import { esc } from './ui-kit.js';

const L = (ar, en) => (getLang() === 'ar' ? ar : en);

export function mountDocTabs(store, { openProjects = null } = {}) {
  if (typeof document === 'undefined' || document.getElementById('doc-tabs')) return null;
  const tabs = [];
  let activeId = null;
  let switching = false;

  const strip = document.createElement('div');
  strip.id = 'doc-tabs';
  strip.setAttribute('role', 'tablist');
  document.body.appendChild(strip);

  const indexOf = (id) => tabs.findIndex((t) => t.id === id);

  function remember(doc) {
    if (!doc || !doc.id) return;
    const i = indexOf(doc.id);
    const entry = { id: doc.id, name: doc.name || L('بدون اسم', 'Untitled') };
    if (i === -1) tabs.push(entry);
    else tabs[i] = { ...tabs[i], ...entry };
    activeId = doc.id;
  }

  function render() {
    strip.innerHTML = tabs.map((t) => `
      <button class="doc-tab ${t.id === activeId ? 'active' : ''}" role="tab" aria-selected="${t.id === activeId}" data-tab="${esc(t.id)}" title="${esc(t.name)}">
        <span class="doc-tab-name">${esc(t.name)}</span>
        <span class="doc-tab-x" data-close="${esc(t.id)}" role="button" aria-label="${L('إغلاق', 'Close')}">✕</span>
      </button>`).join('') + `<button class="doc-tab-add" id="doc-tab-add" title="${L('افتح مشروع تاني', 'Open another project')}" aria-label="${L('تبويب مستند جديد', 'New document tab')}">+</button>`;
    strip.querySelectorAll('[data-tab]').forEach((el) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return;
      switchTo(el.dataset.tab);
    }));
    strip.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(el.dataset.close);
    }));
    strip.querySelector('#doc-tab-add')?.addEventListener('click', () => {
      if (openProjects) openProjects();
      else newTab();
    });
  }

  async function switchTo(id) {
    if (switching || !id || id === activeId) return;
    const i = indexOf(id);
    if (i === -1) return;
    switching = true;
    try {
      await store.saveProject();
      const ok = await store.openProject(id);
      if (ok) activeId = id;
    } finally {
      switching = false;
      render();
    }
  }

  async function newTab() {
    if (switching) return;
    switching = true;
    try {
      await store.saveProject();
      const doc = store.newDocument({ name: L('تصميم جديد', 'Untitled') });
      await store.saveProject();
      remember(doc);
    } finally {
      switching = false;
      render();
    }
  }

  async function closeTab(id) {
    const i = indexOf(id);
    if (i === -1) return;
    await store.saveProject();
    tabs.splice(i, 1);
    if (id === activeId) {
      const next = tabs[Math.min(i, tabs.length - 1)];
      activeId = null;
      if (next) await switchTo(next.id);
      else {
        const doc = store.newDocument({ name: L('تصميم جديد', 'Untitled') });
        await store.saveProject();
        remember(doc);
      }
    }
    render();
  }

  // A document opened from anywhere else (the projects sheet, a new file) becomes a tab.
  store.bus.on('doc:loaded', (doc) => {
    remember(doc);
    render();
  });
  // The tab must carry the document's real name: renaming a project has to show up on its tab,
  // not leave the name it had when the tab opened.
  store.bus.on('doc:changed', (doc) => {
    if (!doc || !doc.id) return;
    const i = indexOf(doc.id);
    if (i === -1) { remember(doc); render(); return; }
    if (tabs[i].name !== (doc.name || '')) {
      tabs[i] = { ...tabs[i], name: doc.name || tabs[i].name };
      render();
    }
  });

  remember(store.doc);
  render();
  return { tabs: () => tabs.map((t) => ({ ...t })), active: () => activeId, switchTo, newTab, closeTab, refresh: render };
}
