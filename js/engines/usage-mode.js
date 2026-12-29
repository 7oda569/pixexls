// Usage mode (req. 153/154) — beginner or expert. A beginner sees the tools and panels that carry a
// first design; everything else stays installed and one switch away. Nothing is removed, nothing is
// disabled: the hidden rows come back the moment the mode changes, and the mode is remembered.
const KEY = 'pixexls.usageMode.v1';

export const MODES = [
  {
    id: 'beginner',
    ar: 'مبتدئ',
    en: 'Beginner',
    detailAr: 'الأدوات الأساسية بس: تحريك، فرشاة، ممحاة، نص، شكل، تحديد. اللوحات المتقدمة والقوائم الطويلة بتتخبى.',
    detailEn: 'Only the essentials: move, brush, eraser, text, shape, selection. Advanced panels and long menus are hidden.'
  },
  {
    id: 'expert',
    ar: 'محترف',
    en: 'Expert',
    detailAr: 'كل الأدوات واللوحات زي ما هي.',
    detailEn: 'Every tool and panel, as they are.'
  }
];

// Tools that need a reason to reach for: paths, masks, cloning, the magic wand, the hand tool.
export const ADVANCED_TOOLS = ['clone', 'lasso', 'eyedropper', 'wand', 'pen', 'hand'];
// Panels that are about the machinery, or about a specialist job, rather than about getting a first
// design out. The accessibility and consistency audits stay visible in both modes on purpose: they
// are about the person's own screen, not about the machinery behind it.
// This list is the only place that answers the question — the rail, the menus and the palette all
// read it, so a beginner cannot be told "hidden" in one place and shown the panel in another.
export const ADVANCED_SHEETS = [
  'apiKeys', 'settingsIO', 'plugins', 'aiPermissions', 'approvals', 'orchestrator',
  'scene3d', 'videoTrim', 'videoLayer', 'prompt', 'workflow', 'analysis', 'extract',
  'assistant', 'faceSwap', 'perspective', 'mask', 'smartLayout'
];

export function getMode() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === 'expert' ? 'expert' : 'beginner';
  } catch {
    return 'beginner';
  }
}

export function setMode(mode) {
  const clean = mode === 'expert' ? 'expert' : 'beginner';
  try { localStorage.setItem(KEY, clean); } catch { /* private mode */ }
  return clean;
}

export function isBeginner() {
  return getMode() === 'beginner';
}

// One place that answers "does this show in the current mode?", used by the toolbar and the menus.
export function showsTool(id) {
  return !isBeginner() || !ADVANCED_TOOLS.includes(id);
}

export function showsSheet(kind) {
  return !isBeginner() || !ADVANCED_SHEETS.includes(kind);
}

export function modeLabel(mode = getMode(), lang = 'ar') {
  const m = MODES.find((x) => x.id === mode) || MODES[0];
  return lang === 'ar' ? m.ar : m.en;
}
