// Colour management panel (req. 110): what profile the picture carries, whether this build can read
// it, and the conversion to sRGB when it can. When it cannot, it says why with the numbers instead of
// showing a switch that changes nothing.
import { getLang } from '../../core/i18n.js';
import { profileFromStorable, iccToSrgb, transformCanvas, describeProfile, isSrgbLike } from '../../engines/icc.js';
import { layerBitmap } from '../../engines/render-engine.js';
import { replayOps } from '../../engines/paint-engine.js';

export function colorManageSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const layer = store.active;
  if (!layer) {
    return { title: L('إدارة الألوان', 'Colour management'), html: `<p class="small-note">${L('اختار طبقة الأول.', 'Select a layer first.')}</p>`, bind: () => {} };
  }
  const stored = layer.icc || null;
  const profile = stored ? profileFromStorable(stored) : null;
  const srgb = !stored || isSrgbLike(profile);
  const supported = !!(profile && profile.supported);
  const isLut = !!(profile && profile.isLut);

  const rows = [
    [L('البروفايل', 'Profile'), stored ? describeProfile(profile, ar) : L('مفيش بروفايل مضمّن — يعني sRGB', 'No embedded profile — treated as sRGB')],
    [L('المساحة', 'Colour space'), profile?.colorSpace || 'sRGB'],
    [L('النوع', 'Kind'), isLut ? 'LUT / CLUT' : supported ? L('مصفوفة + منحنى (TRC)', 'matrix + TRC') : stored ? L('مش مقروء', 'not readable') : '—']
  ];

  const html = `
    <div class="group">
      <h3>${L('بروفايل اللون في الطبقة', 'The layer’s colour profile')}</h3>
      <div class="list-plain">
        ${rows.map(([k, v]) => `<li><span>${k}</span><span class="small-note">${v}</span></li>`).join('')}
      </div>
      <p class="small-note" style="margin-top:8px">${srgb
        ? L('الطبقة دي ألوانها sRGB أصلًا — مفيش حاجة تتحوّل.', 'This layer is already sRGB — nothing to convert.')
        : supported
          ? L('البروفايل من النوع اللي بيتقري: مصفوفة ألوان + منحنى لكل قناة. التحويل لـsRGB بيحسب كل بكسل صح.', 'This profile is the readable kind: a colourant matrix plus a curve per channel. Converting to sRGB computes every pixel properly.')
          : L('البروفايل من نوع LUT/CLUT (مطابع CMYK أو سكانر) — ده محتاج مُدخِّل جدول ثلاثي الأبعاد كامل، ومش حاجة البرنامج ده بيعملها دلوقتي.', 'This is a LUT/CLUT profile (CMYK presses, scanners). That needs a full 3D CLUT interpolator, which this build does not have.')}</p>
    </div>
    <div class="group">
      <h3>${L('التحويل', 'The conversion')}</h3>
      <div class="row wrap" style="gap:6px">
        <button class="btn primary" id="cm-convert" ${supported && !srgb ? '' : 'disabled'}>${L('حوّل الطبقة لـsRGB', 'Convert the layer to sRGB')}</button>
        <button class="btn" id="cm-check">${L('قِس فرق الألوان', 'Measure the colour shift')}</button>
      </div>
      <div class="small-note" id="cm-state" role="status" aria-live="polite"></div>
      <p class="small-note" style="margin-top:8px">${L('التحويل بيتم على بكسلات الطبقة مرة واحدة (ومنه تراجع)، والبروفايل بيتشال منها بعدها لأن الألوان بقت sRGB.', 'The conversion rewrites the layer’s pixels once (and is undoable), then the profile is dropped because the colours are sRGB now.')}</p>
    </div>
    <div class="group">
      <h3>${L('اللي مش موجود، وبسببه', 'What is not here, and why')}</h3>
      <ul class="small-note" style="line-height:1.8;padding-inline-start:18px">
        <li>${L('بروفايلات LUT/CLUT: محتاجة مُدخِّل جدول ٣٣×٣٣×٣٣ × ٣ قنوات ≈ ١٠٧٬٨١١ قيمة لكل اتجاه، مع استيفاء ثلاثي. مفيش في البناء ده.', 'LUT/CLUT profiles need a 33×33×33 × 3 CLUT (about 107,811 values) per direction with trilinear interpolation. This build has no such engine.')}</li>
        <li>${L('بروفايلات CMYK: نفس السبب، وكمان مفيش تحويل GCR/black generation.', 'CMYK profiles: same reason, plus there is no GCR/black-generation step.')}</li>
        <li>${L('كتابة بروفايل جوه ملف التصدير: التصدير بيطلع sRGB. الـPNG محتاج ضغط zlib لخانة iCCP، والبناء ده بيقرا اسم الخانة بس.', 'Writing a profile into the exported file: exports are sRGB. A PNG needs zlib for the iCCP chunk, and this build only reads the chunk name.')}</li>
      </ul>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#cm-state');
    const measure = () => {
      const src = layerBitmap(layer);
      if (!src) return null;
      const t = iccToSrgb(profile);
      if (!t) return null;
      const ctx = src.getContext('2d');
      const d = ctx.getImageData(0, 0, Math.min(src.width, 64), Math.min(src.height, 64)).data;
      let worst = 0, sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const out = t(d[i], d[i + 1], d[i + 2]);
        const diff = Math.max(Math.abs(out[0] - d[i]), Math.abs(out[1] - d[i + 1]), Math.abs(out[2] - d[i + 2]));
        worst = Math.max(worst, diff);
        sum += diff; n += 1;
      }
      return n ? { worst, avg: Math.round((sum / n) * 10) / 10, n } : null;
    };

    root.querySelector('#cm-check')?.addEventListener('click', () => {
      if (!supported || srgb) { state.textContent = L('مفيش تحويل يتقاس على الطبقة دي.', 'There is no conversion to measure on this layer.'); return; }
      const m = measure();
      state.textContent = m
        ? L(`أكبر فرق في أول ${m.n} بكسل: ${m.worst} درجة · المتوسط ${m.avg} درجة (من ٢٥٥).`, `Biggest shift in the first ${m.n} pixels: ${m.worst} levels · average ${m.avg} of 255.`)
        : L('مقدرتش أقرا بكسلات الطبقة.', 'Could not read the layer’s pixels.');
    });

    root.querySelector('#cm-convert')?.addEventListener('click', async () => {
      const t = iccToSrgb(profile);
      if (!t) { state.textContent = L('البروفايل ده مش مدعوم للتحويل.', 'This profile is not convertible here.'); return; }
      const src = layerBitmap(layer);
      if (!src) { state.textContent = L('مفيهاش بكسلات.', 'No pixels.'); return; }
      const copy = document.createElement('canvas');
      copy.width = src.width; copy.height = src.height;
      copy.getContext('2d').drawImage(src, 0, 0);
      transformCanvas(copy, t);
      const dataUrl = copy.toDataURL('image/png');
      // The op draws through an Image: it has to be decoded before the layer re-renders, or the
      // rebuild paints an empty (black) layer and the conversion looks like it failed.
      await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('icc-image'));
        img.src = dataUrl;
      }).catch(() => {});
      // The layer's pixels are the image op it was built from; replacing it is one undoable step.
      const op = (layer.ops || []).find((o) => o.type === 'image');
      if (op) op.src = dataUrl;
      else {
        layer.ops = [{ type: 'image', src: dataUrl, x: 0, y: 0, w: layer.w, h: layer.h }];
      }
      delete layer.icc;
      layer.iccConvertedTo = 'sRGB';
      // The pixels are cached on the layer: rebuild them from the new op or the canvas keeps the old
      // colours while the panel says the conversion happened.
      delete layer.canvas;
      delete layer._adjKey;
      delete layer._filterKey;
      replayOps(layer);
      store.commit('icc-convert');
      state.textContent = L('اتحوّلت لـsRGB — البروفايل اتشال من الطبقة. تراجع واحد بيرجّع الحالة القديمة.', 'Converted to sRGB — the profile was removed from the layer. One undo brings the old state back.');
    });
  }

  return { title: L('إدارة الألوان (ICC)', 'Colour management (ICC)'), html, bind };
}
