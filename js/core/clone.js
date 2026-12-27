// Structural clone that survives older mobile browsers without structuredClone.
export function cloneDoc(doc) {
  if (typeof structuredClone === 'function') {
    try { return structuredClone(doc); } catch { /* fall through */ }
  }
  return JSON.parse(JSON.stringify(doc));
}
