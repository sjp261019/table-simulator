import { el, number, choice, toggle, color } from './controls.js';
import { spec } from './spec.js';
import { SLOTS, asset, setAsset, removeAsset, onAssets } from '../assets.js';

const BUILD = { len: number, num: number, choice, toggle, color };
const MAX_MB = 80;

export function createPanel(root, store, act) {
  const syncs = [], tabs = {}, pages = {};
  const bar = el('div', { class: 'tabs', role: 'tablist' }), body = el('div', { class: 'pages' });
  const show = (name) => {
    for (const k in tabs) {
      tabs[k].setAttribute('aria-selected', k === name);
      tabs[k].tabIndex = k === name ? 0 : -1;
      pages[k].hidden = k !== name;
    }
    body.scrollTop = 0;
  };
  const addTab = (name, page) => {
    page.id = `page-${name.replace(/\W+/g, '-')}`; page.setAttribute('role', 'tabpanel');
    tabs[name] = el('button', { type: 'button', role: 'tab', 'aria-controls': page.id, onclick: () => show(name) }, name);
    pages[name] = page;
    bar.append(tabs[name]); body.append(page);
  };
  bar.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    const names = Object.keys(tabs), i = names.findIndex((n) => tabs[n].getAttribute('aria-selected') === 'true');
    const n = names[(i + d + names.length) % names.length];
    show(n); tabs[n].focus();
  });

  for (const [name, groups] of Object.entries(spec)) {
    const page = el('div');
    for (const [title, controls] of groups) {
      const sec = el('section', {}, el('h2', {}, title));
      for (const c of controls) {
        if (c.type === 'note') { sec.append(el('p', { class: 'note' }, c.text)); continue; }
        const b = BUILD[c.type](store, c);
        sec.append(b.node);
        syncs.push(() => { b.sync(); if (c.when) b.node.hidden = !c.when(store.state); });
      }
      page.append(sec);
    }
    addTab(name, page);
  }

  // Files
  const files = el('div');
  const save = async (key, f) => {
    if (f.size > MAX_MB * 1e6) return act.toast(`${f.name} is over ${MAX_MB} MB.`);
    const stored = await setAsset(key, f, f.name);
    if (!stored) act.toast('Added, but this browser could not save it for next time.');
  };
  const take = (key, f) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return act.toast('Choose an image file.');
    save(key, f);
  };
  const dropzone = (node, fn) => {
    node.addEventListener('dragover', (e) => { e.preventDefault(); node.classList.add('drag'); });
    node.addEventListener('dragleave', () => node.classList.remove('drag'));
    node.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); node.classList.remove('drag'); fn([...e.dataTransfer.files]); });
  };
  const slotSec = el('section', {}, el('h2', {}, 'Apply to the model'));
  for (const [key, slot] of Object.entries(SLOTS)) {
    const thumb = el('span', { class: 'thumb' }), sub = el('span', { class: 'sub' });
    const input = el('input', { type: 'file', accept: 'image/*', class: 'sr', onchange: () => { take(key, input.files[0]); input.value = ''; } });
    const rm = el('button', { type: 'button', class: 'x', 'aria-label': `Remove ${slot.label}`, onclick: () => removeAsset(key) }, '×');
    const node = el('div', { class: 'slot' }, el('label', {}, input, thumb, el('span', { class: 'txt' }, el('b', {}, slot.label), sub)), rm);
    dropzone(node, (f) => take(key, f[0]));
    slotSec.append(node);
    syncs.push(() => {
      const a = asset(key);
      sub.textContent = a ? a.name : slot.hint;
      thumb.style.backgroundImage = a ? `url("${a.url}")` : '';
      thumb.textContent = a ? '' : '+';
      rm.hidden = !a;
    });
  }

  files.append(act.ar.section, slotSec, el('p', { class: 'note' }, 'Files stay in this browser. Nothing is uploaded.'));
  addTab('AR & files', files);
  onAssets(() => sync());

  const units = choice(store, { path: 'units', label: 'Units', options: { mm: 'mm', cm: 'cm', in: 'in' } });
  syncs.push(units.sync);
  const load = el('input', { type: 'file', accept: '.json', class: 'sr', onchange: () => { if (load.files[0]) act.load(load.files[0]); load.value = ''; } });
  root.append(
    el('header', {}, el('h1', {}, 'Table Simulator'), units.node),
    bar, body,
    el('footer', {},
      el('button', { type: 'button', onclick: act.save }, 'Save project'),
      el('label', { class: 'btn' }, load, 'Open'),
      el('button', { type: 'button', onclick: act.snapshot }, 'Image'),
      el('button', { type: 'button', onclick: act.reset }, 'Reset')),
  );
  const sync = () => syncs.forEach((f) => f());
  sync(); show('Table');
  return { sync };
}
