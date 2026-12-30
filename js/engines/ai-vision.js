// Pictures in the AI path. The chat used to send text only, so an image could never reach a model
// even when the provider and the key were fine. A message now carries OpenAI-style content parts:
// one text part plus one `image_url` part per picture, and the picture is downscaled before it is
// sent so a 1080x1350 poster does not become megabytes of base64 on a phone connection.

export function partsText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter((p) => p && p.type === 'text').map((p) => String(p.text || '')).join('\n');
}

// The guard runs on words, so it only ever sees the text part.
export function messageText(messages) {
  return (messages || []).map((m) => partsText(m && m.content)).join('\n');
}

export function imageMessage(text, images = []) {
  const parts = [];
  const t = String(text || '').trim();
  if (t) parts.push({ type: 'text', text: t });
  for (const src of images) {
    if (!src || typeof src !== 'string' || !src.startsWith('data:image/')) continue;
    parts.push({ type: 'image_url', image_url: { url: src } });
  }
  return { role: 'user', content: parts.length === 1 && parts[0].type === 'text' ? t : parts };
}

// Downscale + re-encode before sending. Returns the original when it is already small enough, and
// the original when the browser cannot decode it — a picture that cannot be resized is still worth
// sending rather than dropping silently.
export async function shrinkImage(dataUrl, { maxSide = 768, quality = 0.8 } = {}) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return dataUrl;
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode-failed'));
      el.src = dataUrl;
    });
    const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (!longest) return dataUrl;
    const k = Math.min(1, maxSide / longest);
    if (k >= 1 && dataUrl.length < 220000) return dataUrl;
    const w = Math.max(1, Math.round((img.naturalWidth || img.width) * k));
    const h = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return cv.toDataURL('image/jpeg', quality);
  } catch {
    return dataUrl;
  }
}

// Rough byte size of the base64 payload, for the honest line in the panel.
export function dataUrlBytes(dataUrl) {
  const s = String(dataUrl || '');
  const i = s.indexOf(',');
  if (i < 0) return 0;
  return Math.round(((s.length - i - 1) * 3) / 4);
}
