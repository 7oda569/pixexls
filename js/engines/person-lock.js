// The person lock (req. 6 of Mahmoud's recipe, in the editor): two or three pictures of the same person,
// measured on the device, become one written block that goes first in the prompt — skin tone as a hex,
// hair and face proportions named, texture kept, and an explicit "do not drift".
//
// What this can and cannot do is written down here, because the panel has to say it: the free providers
// are text-to-image only (measured earlier — image-to-image needs multipart and a paid model), so the
// pictures never reach the model. What reaches it is what was measured from them. That is why the block
// carries numbers instead of "the person in the photo".

const rgb = (hex) => {
  const h = String(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
};
const hex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const dist = (a, b) => {
  const [r1, g1, b1] = rgb(a); const [r2, g2, b2] = rgb(b);
  return Math.round(Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2));
};

// Skin, from the picture's own dominant colours: the warmest one (red over green over blue) that is not
// so dark it is a shadow and not so bright it is a highlight. No skin model, no guess at ethnicity.
export function skinTone(measure) {
  const list = (measure && measure.colours) || [];
  const warm = list.filter((c) => {
    const [r, g, b] = rgb(c.hex);
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return r > g && g >= b && l > 50 && l < 235;
  });
  const pick = (warm.length ? warm : list).slice(0, 1)[0];
  return pick ? pick.hex : null;
}

export function lockFromReferences(measures = []) {
  const list = (measures || []).filter(Boolean);
  if (list.length < 2) {
    return { ok: false, reason: 'tooFew', message_ar: 'محتاج صورتين على الأقل للشخص — صورة واحدة مش بتوريك لو الوش ثابت.' };
  }
  if (list.length > 3) {
    return { ok: false, reason: 'tooMany', message_ar: 'تلات صور كفاية — زيادة عليهم بتخلي الإضاءة تختلف والقياس يتلخبط.' };
  }
  const tones = list.map(skinTone).filter(Boolean);
  if (tones.length < 2) {
    return { ok: false, reason: 'noTone', message_ar: 'مش لاقي لون جلد في الصور دي — جرّب صور أوضح.' };
  }
  const [r, g, b] = tones.map(rgb).reduce((acc, c) => [acc[0] + c[0] / tones.length, acc[1] + c[1] / tones.length, acc[2] + c[2] / tones.length], [0, 0, 0]);
  const tone = hex(r, g, b);
  const spread = Math.max(...tones.map((t) => dist(t, tone)));
  const kelvins = list.map((m) => (m.kelvin && m.kelvin.kelvin) || 0).filter(Boolean);
  const kelvinAvg = kelvins.length ? Math.round(kelvins.reduce((a, b) => a + b, 0) / kelvins.length) : null;
  const kelvinSpread = kelvins.length > 1 ? Math.max(...kelvins) - Math.min(...kelvins) : 0;
  const scales = list.map((m) => Math.round((m.place && m.place.coverage) || 0));
  const scaleSpread = Math.max(...scales) - Math.min(...scales);

  const notes = [];
  // Two pictures of two different people average into a tone that is neither of them. Say it, with the
  // number, instead of locking a face nobody has.
  const consistent = spread <= 40;
  if (!consistent) notes.push({ ar: `لون الجلد اختلف بين الصور بمقدار ${spread} — يا إما مش نفس الشخص، يا إما الإضاءة مختلفة. الوش مش مقفول.` });
  if (kelvinSpread > 1500) notes.push({ ar: `حرارة اللون اختلفت ${kelvinSpread}K بين الصور — الإضاءة مش واحدة، فالتلاتة مش مرجع متماثل.` });
  if (scaleSpread > 35) notes.push({ ar: `حجم الشخص في الفريم اختلف ${scaleSpread}% — القفل بيعتمد على لون الجلد والملامح، مش على مسافة الكاميرا.` });

  const lock = consistent
    ? `FACE & SKIN LOCK: one and the same person as the references — the same face proportions, jawline, nose and hairline · skin tone ${tone}, measured from ${tones.length} references, spread ${spread} · keep pores, freckles and skin texture · no beauty smoothing, no face reshaping, no age change · the identity must not drift between images`
    : '';

  const fields = [
    { ar: 'لون الجلد', en: consistent ? tone : `${tone} (الصور مختلفة — مش مقفول)`, picked: `${tones.length} صور` },
    { ar: 'تشابه الصور', en: `spread ${spread}`, picked: consistent ? 'متسقة' : 'مختلفة' },
    { ar: 'حرارة الإضاءة', en: kelvinAvg ? `${kelvinAvg}K ± ${kelvinSpread}` : 'مش متقاس', picked: 'تقديري' },
    { ar: 'حجم الشخص', en: scales.join('% · ') + '%', picked: 'اتقاس' }
  ];
  return { ok: consistent, reason: consistent ? 'locked' : 'inconsistent', lock, tone, spread, notes, fields, count: tones.length, kelvinAvg, kelvinSpread, scaleSpread };
}

// One sentence for the panel: what is locked, and what the lock cannot promise.
export function lockSummary(result) {
  if (!result) return '';
  if (!result.ok) return result.message_ar || 'الوش مش مقفول.';
  return `الوش مقفول من ${result.count} صور · لون الجلد ${result.tone} · اختلاف ${result.spread}. الصور نفسها مش بتروح للمولّد — اللي بيروح القياس المكتوب.`;
}
