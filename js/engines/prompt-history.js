// Prompt history — the last prompts you built, on this device only. A designer iterates:
// losing the prompt that worked is worse than losing the picture it made.
const KEY = 'pixexls.prompts.v1';
const MAX = 20;

const read = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e.prompt === 'string') : [];
  } catch (err) { return []; }
};

const write = (list) => {
  try { window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); return true; } catch (err) { return false; }
};

export function addPrompt(entry = {}) {
  const prompt = String(entry.prompt || '').trim();
  if (!prompt) return { ok: false, reason: 'empty' };
  const item = {
    prompt,
    negative: String(entry.negative || ''),
    idea: String(entry.idea || '').slice(0, 200),
    design: String(entry.design || ''),
    style: String(entry.style || ''),
    ratio: String(entry.ratio || ''),
    seed: Number(entry.seed || 0),
    at: Date.now()
  };
  const list = read().filter((e) => e.prompt !== prompt);
  list.unshift(item);
  write(list);
  return { ok: true, count: Math.min(list.length, MAX) };
}

export function listPrompts() {
  return read();
}

export function clearPrompts() {
  write([]);
  return { ok: true };
}

export function promptFileName(item) {
  const d = new Date(item && item.at ? item.at : Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `pixexls-prompt-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.txt`;
}
