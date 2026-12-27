# API — واجهات المحركات (داخلية)

المشروع كله وحدات ES؛ كل استيراد مباشر من `js/engines/*` و`js/core/*`.

## Document Engine (`engines/document-engine.js`)
```js
createDocument({name, width, height, background, backgroundColor}) -> doc
validateDocument(raw) -> doc            // تحقق + تعقيم أي مشروع قادم من التخزين
modelDoc(doc) -> snapshot               // نسخة JSON بدون كانفسات (للتراجع/الحفظ)
duplicateDocument(doc, name) -> doc
PRESETS, clampDim(v), normalizeColor(v), makeId(prefix), touch(doc)
```

## Layer Engine (`engines/layer-engine.js`)
```js
createRasterLayer(doc, {name, w, h}) / createTextLayer(doc, opts) / createShapeLayer(doc, opts)
addLayer(doc, layer, index?) / removeLayer(doc, id) / moveLayer(doc, from, to)
moveLayerById(doc, id, 'up'|'down') / duplicateLayer(doc, id)
findLayer(doc, id) / activeLayer(doc) / uniqueName(doc, base) / BLEND_MODES
```

## Paint Engine (`engines/paint-engine.js`)
```js
replayOps(layer, {selectionPath}) -> canvas   // إعادة بناء كانفس الطبقة من ops
drawStroke(ctx, op, selectionPath)            // تنفيذ عملية واحدة
drawSegment(ctx, op, from, to, selectionPath) // للرسم اللحظي
loadImage(src) -> HTMLImageElement|null
```

## Selection Engine (`engines/selection-engine.js`)
```js
const sel = new SelectionEngine()
sel.begin('rect'|'lasso', point) / sel.update(point) / sel.finish() -> bool
sel.selectAll(doc) / sel.clear() / sel.drawOverlay(ctx, zoom)
sel.active, sel.path (Path2D), sel.rev
```

## Color Engine (`engines/color-engine.js`)
```js
applyAdjust(srcCanvas, adjust) -> canvas      // غير مُدمِّر
adjustedCanvas(layer, rawCanvas) -> canvas    // مع كاش لكل طبقة
buildCurveLUT(points) -> Uint8ClampedArray    // منحنى أحادي الرتابة
isIdentity(adjust) -> bool
```

## Text / Shape / Render / Export
```js
renderTextLayer(layer) -> canvas ; drawTextLayer(ctx, layer) ; layoutText(layer) ; ARABIC_FONTS
renderShapeLayer(layer) -> canvas ; drawShapeLayer(ctx, layer)
renderDocument(doc, ctx, {scale, withBackground}) ; layerBitmap(layer) ; layerBounds(layer)
flatten(doc, {opaque}) -> canvas ; exportImage(doc, 'png'|'jpg', quality) -> {blob, fileName}
downloadBlob(blob, name) ; thumbnail(doc, max)
```

## Store (`core/store.js`)
```js
store.newDocument(opts) / store.setDocument(doc) / store.commit(label, {coalesce})
store.undo() / store.redo() / store.historyState()
store.addLayer('raster'|'text'|'shape', opts) / addImageLayer(src, w, h, name)
store.deleteLayer(id) / duplicateLayerById(id) / reorderLayer(from, to) / setLayerOrder(idsTopFirst)
store.updateLayer(id, patch, {commit, label, coalesce}) / setAdjust(patch) / resetAdjust()
store.selectAll() / deselect()
store.saveProject() / listProjects() / openProject(id) / deleteProject(id) / exportTo(format, quality)
```

## EventBus (`core/eventbus.js`)
أحداث الواجهة: `doc:loaded`, `doc:changed`, `layer:selected`, `tool:changed`, `selection:changed`,
`view:changed`, `history:changed`, `save:status`, `text:edit`, `color:picked`, `toast`.
