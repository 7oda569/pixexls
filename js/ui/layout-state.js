// Saved panel layout (req. 146): which panel is docked where, kept across reloads.
// A designer who works with the timeline open should not have to open it again every morning.
const KEY = 'pixexls.layout';
const DEFAULTS = { side: 'layers', bottom: 'properties' };

export function loadLayout() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    return {
      side: typeof parsed.side === 'string' ? parsed.side : DEFAULTS.side,
      bottom: typeof parsed.bottom === 'string' ? parsed.bottom : DEFAULTS.bottom
    };
  } catch { return { ...DEFAULTS }; }
}

export function saveLayout(layout) {
  try { localStorage.setItem(KEY, JSON.stringify({ side: layout.side, bottom: layout.bottom })); } catch { /* private mode */ }
}

export function resetLayout() {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
  return { ...DEFAULTS };
}

export { DEFAULTS as DEFAULT_LAYOUT };
