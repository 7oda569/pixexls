// Small DOM helpers shared by every panel. No framework, no build step.
export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function slider({ id, label, value, min, max, step = 1, unit = '' }) {
  return `<div class="field">
    <div class="row"><span class="lbl">${esc(label)}</span><span class="grow"></span>
      <input type="number" class="num" id="${id}-num" value="${value}" step="${step}" aria-label="${esc(label)}">
    </div>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}" aria-label="${esc(label)}">
  </div>`;
}

export function bindSlider(root, id, onChange) {
  const range = root.querySelector(`#${id}`);
  const num = root.querySelector(`#${id}-num`);
  if (!range) return;
  const apply = (raw) => {
    let v = Number(raw);
    if (!Number.isFinite(v)) return;
    v = Math.min(Number(range.max), Math.max(Number(range.min), v));
    range.value = v;
    if (num) num.value = v;
    onChange(v);
  };
  range.addEventListener('input', () => apply(range.value));
  if (num) {
    num.addEventListener('input', () => apply(num.value));
    num.addEventListener('blur', () => apply(num.value));
  }
}

export function seg({ id, options, value }) {
  return `<div class="seg" id="${id}">${options.map((o) =>
    `<button type="button" data-value="${esc(o.value)}" class="${o.value === value ? 'on' : ''}">${esc(o.label)}</button>`).join('')}</div>`;
}

export function bindSeg(root, id, onChange) {
  const segEl = root.querySelector(`#${id}`);
  if (!segEl) return;
  segEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-value]');
    if (!btn) return;
    for (const b of segEl.querySelectorAll('button')) b.classList.toggle('on', b === btn);
    onChange(btn.dataset.value);
  });
}

export function select({ id, options, value }) {
  return `<select id="${id}">${options.map((o) =>
    `<option value="${esc(o.value)}" ${o.value === value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
}

export function colorField({ id, label, value }) {
  return `<div class="field"><span class="lbl">${esc(label)}</span>
    <input type="color" id="${id}" value="${esc(value)}" aria-label="${esc(label)}"></div>`;
}

export function bindColor(root, id, onChange) {
  const input = root.querySelector(`#${id}`);
  if (!input) return;
  input.addEventListener('input', () => onChange(input.value));
}

// One way to write user text into markup: `html` escapes every interpolation unless it is wrapped in
// raw(), so a template cannot forget esc() on one value out of six. Interpolating a string that came
// from a layer name, a document name, a file name or a plugin must go through this.
const RAW = Symbol('raw');
export function raw(str) {
  return { [RAW]: String(str == null ? '' : str) };
}
export function html(strings, ...values) {
  let out = '';
  strings.forEach((chunk, i) => {
    out += chunk;
    if (i >= values.length) return;
    const v = values[i];
    if (v && typeof v === 'object' && RAW in v) out += v[RAW];
    else if (Array.isArray(v)) out += v.map((x) => (x && typeof x === 'object' && RAW in x ? x[RAW] : esc(x))).join('');
    else out += esc(v == null ? '' : v);
  });
  return out;
}
// Writing text (never markup) is the safe default for a node that shows user input.
export function setText(el, str) {
  if (el) el.textContent = str == null ? '' : String(str);
  return el;
}
