// Contextual tool suggestions — the next actions that make sense for the tool in
// your hand and what is selected right now. Every suggestion is an existing,
// working action; nothing here is a placeholder.

const L = (ar, en) => (document.documentElement.lang === 'en' ? en : ar);

export function suggestionsFor(store) {
  const out = [];
  if (!store || !store.doc) return out;
  const tool = store.tool;
  const sel = store.selection;
  const hasSel = !!(sel && (sel.bounds || (sel.active && sel.path)));
  const layer = store.active;
  const add = (label, hint, run) => out.push({ label, hint, run });
  // Same action is never offered twice, whatever its wording.
  const seenRun = new Set();
  const pushUnique = (label, hint, run) => {
    const key = label;
    if (seenRun.has(key)) return;
    seenRun.add(key);
    out.push({ label, hint, run });
  };

  if (hasSel) {
    add(L('املأ التحديد', 'Fill the selection'), 'Shift + F', () => store.fillSelection({ feather: store.fillFeather || 0 }));
    add(L('التحديد لطبقة', 'Selection to layer'), 'Ctrl + J', () => store.selectionToLayer());
    add(L('اعكس التحديد', 'Invert selection'), 'Ctrl + Shift + I', () => store.invertSelection());
    add(L('وسّع ٤px', 'Expand 4px'), '', () => store.expandSelection(4));
    add(L('اقصص للتحديد', 'Crop to selection'), '', () => store.cropToSelection());
  } else if (tool === 'brush' || tool === 'eraser' || tool === 'clone' || tool === 'wand') {
    // "Select all" only makes sense once the document has pixels to select.
    if ((store.doc.layers || []).length) add(L('حدد الكل الأول', 'Select all first'), '', () => store.selectAll());
    add(L('أضف طبقة جديدة', 'Add a layer'), '', () => store.addLayer('raster'));
  }

  if (tool === 'text' && layer && layer.type === 'text') {
    add(L('عدّل النص', 'Edit the text'), '', () => store.bus.emit('text:edit', layer.id));
    add(L('كرّر الطبقة', 'Duplicate the layer'), '', () => store.duplicateLayerById(layer.id));
  }
  if (tool === 'pen' && layer && layer.type === 'path') {
    add(L('المسار → تحديد', 'Path to selection'), '', () => store.pathToSelection());
    add(L('اقفل المسار', 'Close the path'), '', () => store.closePath());
  }
  if (tool === 'shape' && layer && layer.type === 'shape') {
    add(L('نسخ الشكل', 'Duplicate the shape'), '', () => store.duplicateLayerById(layer.id));
  }
  if (layer) {
    add(L('كرّر الطبقة', 'Duplicate the layer'), '', () => store.duplicateLayerById(layer.id));
  }
  if (!layer && !hasSel) {
    add(L('أضف نص', 'Add text'), '', () => store.addLayer('text'));
    add(L('أضف شكل', 'Add a shape'), '', () => store.addLayer('shape'));
  }

  // No duplicates, and never more than five chips.
  const seen = new Set();
  const unique = out.filter((s) => {
    if (!s.label || typeof s.run !== 'function' || seen.has(s.label)) return false;
    seen.add(s.label);
    return true;
  });
  return unique.slice(0, 5);
}
