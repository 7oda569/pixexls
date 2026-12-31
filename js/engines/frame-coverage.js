// Shared "did anything actually get drawn?" measurement for every video format.
// The rule that used to exist only in the MP4 path counted a frame as empty when it was
// completely black, so "all the images were lost and one text line survived" passed as a
// success. Coverage is the fraction of pixels that carry something, so a frame that lost its
// images can be compared with the document the editor is actually showing.

export function coverageOf(data) {
  if (!data || !data.length) return 0;
  const px = Math.floor(data.length / 4);
  const step = Math.max(1, Math.floor(px / 20000));
  let seen = 0;
  let hit = 0;
  for (let p = 0, i = 0; p < px; p += step, i += 4 * step) {
    seen += 1;
    if (data[i] > 6 || data[i + 1] > 6 || data[i + 2] > 6) hit += 1;
  }
  return seen ? hit / seen : 0;
}

// A frame is "lost" when the document itself has visible content (reference coverage) but the
// rendered frame keeps less than a quarter of it. Fully blank documents are judged on their own
// so an intentionally empty canvas is not reported as an export failure.
export function judgeFrames(coverages, reference) {
  const list = (coverages || []).map((c) => Number(c) || 0);
  const count = list.length;
  if (!count) return { count: 0, blank: 0, lost: 0, worst: 0, best: 0, reference: Number(reference) || 0, emptyRender: false, reason: '' };
  const ref = Number(reference) || 0;
  const blank = list.filter((c) => c < 0.001).length;
  const lost = ref >= 0.02 ? list.filter((c) => c < ref * 0.25).length : 0;
  const worst = Math.min(...list);
  const best = Math.max(...list);
  const allBlank = blank === count;
  const mostlyLost = ref >= 0.02 && lost >= Math.ceil(count / 2);
  return {
    count,
    blank,
    lost,
    worst,
    best,
    reference: ref,
    // A document with nothing in it renders blank frames by definition: that is not a lost export.
    // Only a document that HAS visible content and still produced blank frames is a failure.
    emptyRender: (allBlank && ref >= 0.02) || mostlyLost,
    reason: (allBlank && ref >= 0.02) ? 'every frame rendered as background'
      : (mostlyLost ? 'frames kept less than a quarter of the document content' : ''),
  };
}
