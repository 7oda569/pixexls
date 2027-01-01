// «افتح في Photopea» — the design goes out to Photopea and comes back, inside the browser. Nothing is
// uploaded and there is no account: the file travels as an ArrayBuffer over the browser's own message
// channel (Photopea's Live Messaging), and Photopea hands the edited document back the same way.
//
// The frame has to carry a configuration in its hash. Without one, Photopea shows its own front page
// instead of the editor and never announces that it is ready — measured, not guessed.
import { getLang } from '../../core/i18n.js';
import { exportPsd } from '../../engines/export-engine.js';
import { readPsd, layerToRgba } from '../../engines/psd-reader.js';

const FRAME_SRC = 'https://www.photopea.com/#%7B%22files%22%3A%5B%5D%7D';
const READY_TIMEOUT_MS = 25000;

export function photopeaSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const kb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.round(b / 1024)}KB`);

  const html = `
    <div class="group" style="padding:0">
      <div style="position:relative;width:100%;height:52vh;background:#1b1b1b;border-radius:8px;overflow:hidden">
        <iframe id="pp-frame" src="${FRAME_SRC}" style="width:100%;height:100%;border:0" allow="clipboard-write"></iframe>
        <div id="pp-wait" class="small-note" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(20,20,20,.92);color:#fff">${L('بيتحمّل…', 'Loading…')}</div>
      </div>
    </div>
    <div class="group">
      <div class="row wrap" style="gap:8px">
        <button class="btn primary" id="pp-send" type="button" disabled>${L('افتح التصميم في Photopea', 'Open the design in Photopea')}</button>
        <button class="btn" id="pp-back" type="button" disabled>${L('رجّع لبيكسلز', 'Bring it back')}</button>
        <button class="btn" id="pp-undo" type="button" hidden>${L('تراجع', 'Undo')}</button>
      </div>
      <div style="height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:10px">
        <div id="pp-bar" style="height:100%;width:0%;background:#f0a13a;transition:width .25s ease"></div>
      </div>
      <div class="small-note" id="pp-state" role="status" aria-live="polite" style="margin-top:8px">${L('بيتحمّل…', 'Loading…')}</div>
    </div>`;

  function bind(root) {
    const frame = root.querySelector('#pp-frame');
    const waitBox = root.querySelector('#pp-wait');
    const sendBtn = root.querySelector('#pp-send');
    const backBtn = root.querySelector('#pp-back');
    const undoBtn = root.querySelector('#pp-undo');
    const state = root.querySelector('#pp-state');
    const bar = root.querySelector('#pp-bar');
    // One bar, four honest stops: what is happening, not a spinner that means nothing.
    const say = (t, pct) => { if (state) state.textContent = t; if (bar && typeof pct === 'number') bar.style.width = `${Math.max(0, Math.min(100, pct))}%`; };
    let ready = false;
    let opened = false;
    let snapshot = null;
    let timer = null;

    const finishWait = () => { if (waitBox) waitBox.style.display = 'none'; };

    const onMessage = (e) => {
      if (!frame || e.source !== frame.contentWindow) {
        // Photopea answers from its own frame; anything else is not ours to read.
        if (!e.origin || !/photopea\.com$/.test(e.origin)) return;
      }
      if (e.data === 'done') {
        const first = !ready;
        ready = true;
        clearInterval(ping);
        finishWait();
        if (timer) clearTimeout(timer);
        sendBtn.disabled = false;
        // Photopea answers «done» after every message, so the ready line is written once — otherwise it
        // overwrites what the last action actually said.
        if (first) say(L('Photopea جاهز — اضغط «افتح التصميم».', 'Photopea is ready — press «Open the design».'), 10);
        return;
      }
      if (e.data instanceof ArrayBuffer) {
        ready = true; clearInterval(ping); finishWait();
        sendBtn.disabled = false;
        onReturned(e.data);
      }
    };
    window.addEventListener('message', onMessage);

    const post = (data) => { try { frame.contentWindow.postMessage(data, '*'); } catch { say(L('مش قادر أبعت لـPhotopea.', 'Could not reach Photopea.')); } };

    // Photopea announces itself once, right after it boots — and the sheet's frame can start loading
    // before this listener exists, so that one message is easy to miss. A quiet ping every second makes
    // the frame answer «done» again, which both proves it is alive and covers the missed announcement.
    const ping = setInterval(() => {
      if (ready) { clearInterval(ping); return; }
      try { frame.contentWindow.postMessage('app.echoToOE("ping")', '*'); } catch { /* frame not ready yet */ }
    }, 1200);

    timer = setTimeout(() => {
      if (ready) return;
      finishWait();
      say(L('Photopea مفتحش. اتأكد من النت وجرّب تاني.', 'Photopea did not load. Check the connection and try again.'), 0);
    }, READY_TIMEOUT_MS);

    sendBtn?.addEventListener('click', async () => {
      sendBtn.disabled = true;
      say(L('بيتحمّل التصميم…', 'Sending the design…'), 35);
      try {
        const { blob } = await exportPsd(store.doc, { compressed: true });
        const buf = await blob.arrayBuffer();
        post(buf);
        opened = true;
        backBtn.disabled = false;
        say(L(`راح لـPhotopea (${kb(buf.byteLength)}). عدّل وارجع اضغط «رجّع لبيكسلز».`, `Sent to Photopea (${kb(buf.byteLength)}). Edit it, then press «Bring it back».`), 60);
      } catch (err) {
        sendBtn.disabled = false;
        say(L('التصدير فشل — مفيش حاجة اتبعتت.', 'The export failed — nothing was sent.'));
      }
    });

    backBtn?.addEventListener('click', () => {
      if (!opened) return;
      say(L('بستنى الملف من Photopea…', 'Waiting for the file from Photopea…'), 80);
      post('app.activeDocument.saveToOE("psd")');
    });

    async function onReturned(buffer) {
      try {
        say(L('وصل الملف — بيفتح…', 'The file arrived — opening…'), 90);
        const parsed = readPsd(buffer);
        if (!parsed || !parsed.ok) throw new Error('unreadable');
        // The editor's document, rebuilt from the file: same layers, same names, same rectangles.
        // The file's tree is walked as a tree: groups keep their children. Reading only the flat layer
        // list would drop every layer that sits inside a folder, which is most real designs.
        const groups = [];
        const flat = [];
        let gid = 0;
        const walk = (nodes, groupId) => {
          for (const node of nodes || []) {
            if (node.kind === 'group') {
              const id = `ppg-${Date.now()}-${gid}`;
              gid += 1;
              groups.push({ id, name: node.name || `Group ${gid}`, visible: node.visible !== false, blend: node.blend || 'normal' });
              walk(node.children, id);
            } else if (node.rec) {
              flat.push(makeLayer(parsed, node.rec, groupId));
            }
          }
        };
        walk(parsed.layers, null);
        // The reader hands back top-first; the document keeps its layers bottom-first.
        flat.reverse();
        const doc = { ...store.doc, width: parsed.width, height: parsed.height, layers: flat, groups };
        snapshot = JSON.parse(JSON.stringify({ layers: store.doc.layers, groups: store.doc.groups || [] }));
        store.doc.layers = doc.layers;
        store.doc.groups = doc.groups;
        store.commit?.('photopea-import', { coalesce: false });
        undoBtn.hidden = false;
        say(L(`رجع من Photopea (${kb(buffer.byteLength)}) بـ${flat.length} طبقة و${groups.length} مجموعة. الضغط عندنا صغّره لـ${kb((await exportPsd(store.doc, { compressed: true })).blob.size)}.`, `Back from Photopea (${kb(buffer.byteLength)}), saved here at ${kb((await exportPsd(store.doc, { compressed: true })).blob.size)}.`), 100);
      } catch (err) {
        say(L('الملف الراجع مش مقروء — المستند زي ما هو.', 'The returned file could not be read — the document is unchanged.'));
      }
    }

    undoBtn?.addEventListener('click', () => {
      if (!snapshot) return;
      store.doc.layers = snapshot.layers;
      store.doc.groups = snapshot.groups;
      store.commit?.('photopea-undo', { coalesce: false });
      snapshot = null;
      undoBtn.hidden = true;
      say(L('رجعت زي ما كانت.', 'Back to how it was.'));
    });

    return () => { clearInterval(ping); if (timer) clearTimeout(timer); window.removeEventListener('message', onMessage); };
  }

  return { title: L('Photopea', 'Photopea'), html, bind };
}

// One layer of the returned document, with its rectangle, opacity and blend kept.
function makeLayer(parsed, rec, groupId) {
  return {
    id: `pp-${Date.now()}-${Math.round(Math.random() * 1e6)}`,
    name: rec.name || 'Layer',
    type: 'raster',
    visible: rec.visible !== false,
    x: rec.rect.left,
    y: rec.rect.top,
    w: Math.max(1, rec.width),
    h: Math.max(1, rec.height),
    opacity: rec.opacity ?? 1,
    blend: rec.blend || 'normal',
    group: groupId || undefined,
    ops: [{ type: 'image', src: layerPng(parsed, rec), x: 0, y: 0, w: Math.max(1, rec.width), h: Math.max(1, rec.height) }]
  };
}

// One layer's pixels as a PNG data URL, taken from the file Photopea returned.
function layerPng(parsed, rec) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, rec.width);
  canvas.height = Math.max(1, rec.height);
  const ctx = canvas.getContext('2d');
  const rgba = layerToRgba(rec);
  if (rgba) ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), canvas.width, canvas.height), 0, 0);
  return canvas.toDataURL('image/png');
}
