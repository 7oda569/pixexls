// AI seam — the one place a model gets connected later.
// Right now nothing is connected: the editor never sends anything anywhere, and the
// prompt builder works from its own rules. When a key arrives, an adapter registers
// here and the panels gain a real "enhance with the model" step; nothing else changes.

let adapter = null;

// Register a model adapter: { name, enhance(text, kind) -> Promise<string> }.
export function setModelAdapter(next) {
  adapter = next && typeof next.enhance === 'function' ? next : null;
  return status();
}

export function status() {
  return {
    connected: !!adapter,
    provider: adapter ? String(adapter.name || 'model') : null,
    // Said plainly in the UI so nobody waits for a feature that is not there yet.
    note: adapter
      ? 'الموديل متوصل — التحسين بالذكاء الاصطناعي شغال.'
      : 'موديل الذكاء الاصطناعي مش متوصل. باني البرومبت بيشتغل بقواعد مكتوبة، بدون مفتاح وبدون إنترنت.'
  };
}

// Ask the model to improve a prompt. With no adapter this returns ok:false so the
// caller can fall back to the rule-based result instead of pretending.
export async function enhancePrompt(text, kind = 'image') {
  if (!adapter) return { ok: false, reason: 'noModel', text: String(text || '') };
  try {
    const improved = await adapter.enhance(String(text || ''), kind);
    if (!improved || typeof improved !== 'string') return { ok: false, reason: 'emptyAnswer', text: String(text || '') };
    return { ok: true, text: improved, provider: adapter.name || 'model' };
  } catch (err) {
    return { ok: false, reason: 'failed', message: String(err && err.message || err), text: String(text || '') };
  }
}
