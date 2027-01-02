// Context-aware help (req. 246): the documentation center reads the document and puts the four topics that
// fit what the person is doing right now at the top, each with the reason it is there. A help panel that
// only lists thirty topics makes the person search for the name of a problem they cannot name yet.
//
// Every topic id below exists in GUIDE_TOPICS — a suggestion that opens nothing would be worse than none.
// The rules are read off the document, not off what the person says they want.

const has = (layers, fn) => layers.some(fn);

export function contextTopics(store, { limit = 4 } = {}) {
  const doc = store && store.doc;
  if (!doc) return [];
  const layers = (doc.layers || []).filter((l) => l.visible !== false);
  const out = [];
  const add = (id, ar, en, weight) => { if (!out.some((x) => x.id === id)) out.push({ id, ar, en, weight }); };

  if (!layers.length) {
    add('import', 'التصميم لسه فاضي — ابدأ بصورة أو شكل', 'The canvas is empty — start with a picture or a shape', 100);
    add('canvas-size', 'قبل ما ترسم: مقاس المستند', 'Before drawing: the document size', 90);
  } else {
    add('layers', `${layers.length} طبقة — رتّبهم في مجموعات`, `${layers.length} layers — group them`, 40);
  }

  const images = layers.filter((l) => l.type === 'image' || l.type === 'raster');
  const texts = layers.filter((l) => l.type === 'text');
  const videos = layers.filter((l) => l.type === 'video');
  if (images.length) add('export-image', `${images.length} صورة في التصميم — اصدّرها`, `${images.length} pictures — export them`, 60);
  if (texts.length) add('text', `${texts.length} طبقة نص — العربي والنص المتجه`, `${texts.length} text layers — Arabic and vector text`, 70);
  if (videos.length) add('export-video', `${videos.length} كليب فيديو — اصدّر الحركة`, `${videos.length} video clips — export the motion`, 65);
  if (layers.length >= 8) add('smart-layout', `${layers.length} طبقة — التخطيط الذكي يوفّر وقتك`, `${layers.length} layers — smart layout saves the arranging`, 55);
  if (doc.tokens) add('themes', 'التصميم فيه توكنز — ثبّت الألوان والمقاسات', 'The design carries tokens — lock the colours and sizes', 30);

  const tool = store.tool || (store.ui && store.ui.tool);
  if (tool === 'brush') add('brush', 'إنت شغال بالفرشاة', 'You are on the brush', 80);
  if (tool === 'eraser') add('eraser', 'إنت شغال بالممحاة', 'You are on the eraser', 80);

  // A design that was never exported is the most common place to stop: say it once, at the top.
  let exported = false;
  try { exported = !!window.localStorage.getItem('pixexls.lastExport'); } catch (e) { exported = false; }
  if (layers.length && !exported) add('export-image', 'لسه ما صدّرتش التصميم ده', 'This design has not been exported yet', 75);

  return out.sort((a, b) => b.weight - a.weight).slice(0, limit);
}
