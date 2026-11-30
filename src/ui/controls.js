import { toUnit, fromUnit } from '../config.js';

export const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter((k) => k != null));
  return n;
};

let uid = 0;
/** Each builder returns { node, sync } where sync re-reads the config. */
export function number(store, c) {
  const id = `f${uid++}`, len = c.type === 'len';
  const get = () => store.get(c.path);
  const unit = () => (len ? store.state.units : c.unit ?? '');
  const show = (v) => (len ? toUnit(v, store.state.units) : Number(v.toFixed(2)));
  const range = el('input', { type: 'range', min: c.min, max: c.max, step: c.step ?? 1, 'aria-label': c.label, tabIndex: -1 });
  const num = el('input', { type: 'number', id, step: 'any', inputMode: 'decimal' });
  const suffix = el('span', { class: 'unit' });
  range.addEventListener('input', () => store.set(c.path, +range.value));
  num.addEventListener('change', () => {
    const raw = num.valueAsNumber;
    if (Number.isFinite(raw)) {
      // Typed values may exceed the slider, but stay physically sensible.
      const v = len ? fromUnit(raw, store.state.units) : raw;
      store.set(c.path, Math.min(c.hard ?? c.max, Math.max(c.min, v)));
    }
    sync();
  });
  const sync = () => {
    const v = get();
    range.max = Math.max(c.max, v);
    range.value = v;
    range.style.setProperty('--fill', `${((v - c.min) / (range.max - c.min || 1)) * 100}%`);
    if (document.activeElement !== num || num.valueAsNumber !== show(v)) num.value = show(v);
    suffix.textContent = unit();
  };
  return { node: el('div', { class: 'row num' }, el('label', { htmlFor: id }, c.label), range, el('span', { class: 'field' }, num, suffix)), sync };
}

export function choice(store, c) {
  const id = `f${uid++}`;
  const entries = Object.entries(c.options);
  if (entries.length <= 3 && !c.menu) {
    const btns = entries.map(([v, l]) => el('button', { type: 'button', onclick: () => store.set(c.path, v) }, l));
    return {
      node: el('div', { class: 'row' }, el('span', { id, class: 'lbl' }, c.label), el('div', { class: 'seg', role: 'group', 'aria-labelledby': id }, ...btns)),
      sync: () => btns.forEach((b, i) => b.setAttribute('aria-pressed', entries[i][0] === store.get(c.path))),
    };
  }
  const s = el('select', { id, onchange: () => (c.apply ? c.apply(s.value) : store.set(c.path, s.value)) }, ...entries.map(([v, l]) => el('option', { value: v }, l)));
  return { node: el('div', { class: 'row' }, el('label', { htmlFor: id }, c.label), s), sync: () => { s.value = store.get(c.path); } };
}

export function toggle(store, c) {
  const id = `f${uid++}`;
  const i = el('input', { type: 'checkbox', id, class: 'switch', onchange: () => store.set(c.path, i.checked) });
  return { node: el('div', { class: 'row' }, el('label', { htmlFor: id }, c.label), i), sync: () => { i.checked = store.get(c.path); } };
}

export function color(store, c) {
  const id = `f${uid++}`;
  const i = el('input', { type: 'color', id, oninput: () => store.set(c.path, i.value) });
  return { node: el('div', { class: 'row' }, el('label', { htmlFor: id }, c.label), i), sync: () => { i.value = store.get(c.path); } };
}
