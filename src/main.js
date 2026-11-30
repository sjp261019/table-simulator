import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import './style.css';
import * as THREE from 'three';
import { mergeConfig, formatLength } from './config.js';
import { buildPath } from './path.js';
import { fitChecks } from './fit.js';
import { loadAssets, onAssets, exportAssets, decodeAssets, replaceAssets, removeAsset } from './assets.js';
import { createStage } from './scene/stage.js';
import { clear } from './scene/util.js';
import { onResource } from './scene/resources.js';
import { buildTable } from './scene/table.js';
import { buildTrack } from './scene/track.js';
import { buildTrain } from './scene/train.js';
import { buildScenery } from './scene/scenery.js';
import { buildDims } from './scene/dimensions.js';
import { createPanel } from './ui/panel.js';
import { createAr } from './ui/ar.js';
import { el } from './ui/controls.js';

const $ = (id) => document.getElementById(id);
const KEY = 'table-simulator/config-2';

// ---- State ----
let saved = null;
try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* first visit or blocked storage */ }
const store = {
  state: mergeConfig(saved),
  get: (p) => p.split('.').reduce((o, k) => o[k], store.state),
  set(p, v) {
    const keys = p.split('.'), last = keys.pop();
    const o = keys.reduce((a, k) => a[k], store.state);
    if (o[last] === v) return;
    o[last] = v;
    changed(keys[0] ?? last);
  },
};
if (!saved && matchMedia('(prefers-reduced-motion: reduce)').matches) store.state.run.playing = false;

let saveTimer;
const dirty = new Set();
function changed(section) {
  dirty.add(section);
  if (!['view', 'units'].includes(section)) ar.invalidate();
  panel?.sync();
  syncTransport();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(store.state)); } catch { /* storage blocked */ } }, 250);
}

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3500);
}

// ---- Stage ----
let stage = null, panel = null;
try { stage = createStage($('viewport')); } catch {
  $('viewport').append(el('p', { class: 'nogl' }, 'This browser could not start WebGL, so the 3D view is unavailable. Turn on hardware acceleration or try another browser.'));
}

const groups = {};
let path = buildPath(store.state), glass = null, train = null, scenery = null, distance = 0, ride = false;
if (stage) for (const k of ['table', 'track', 'train', 'scenery', 'dims']) { groups[k] = new THREE.Group(); stage.root.add(groups[k]); }

const NEEDS = {
  table: ['table', 'track', 'train', 'scenery', 'dims'], track: ['track', 'train', 'scenery'],
  train: ['track', 'train', 'scenery'], scene: ['table', 'train', 'scenery'], units: ['dims'], view: ['dims'], run: [],
  all: ['table', 'track', 'train', 'scenery', 'dims'],
};
function rebuild() {
  const c = store.state, todo = new Set([...dirty].flatMap((d) => NEEDS[d] ?? []));
  const was = [...dirty];
  dirty.clear();
  if (was.some((d) => ['table', 'track', 'all'].includes(d))) {
    const at = distance / path.length;
    path = buildPath(c);
    distance = at * path.length; // keep the train's place on the loop
  }
  if (was.some((d) => !['run', 'view'].includes(d))) renderFit();
  for (const k of todo) if (k !== 'dims') clear(groups[k]);
  if (todo.has('table')) glass = buildTable(groups.table, c);
  if (todo.has('track')) buildTrack(groups.track, c, path);
  if (todo.has('scenery')) scenery = buildScenery(groups.scenery, c, path);
  if (todo.has('train')) train = buildTrain(groups.train, c);
  if (todo.has('dims')) buildDims(groups.dims, c);
  if (todo.has('table') || todo.has('scenery')) stage.applyLight(c);
}

// ---- Fit check ----
const fitHead = el('button', { type: 'button', class: 'fit-head', onclick: () => {
  const open = $('fit').classList.toggle('open');
  fitHead.setAttribute('aria-expanded', open);
} });
const fitList = el('dl');
$('fit').append(fitHead, fitList);
if (innerWidth > 900) $('fit').classList.add('open');
fitHead.setAttribute('aria-expanded', $('fit').classList.contains('open'));
function renderFit() {
  const rows = fitChecks(store.state, path, (mm) => formatLength(mm, store.state.units));
  const bad = rows.filter((r) => r.status === 'bad').length, warn = rows.filter((r) => r.status === 'warn').length;
  $('fit').dataset.status = bad ? 'bad' : warn ? 'warn' : 'ok';
  fitHead.textContent = bad ? `${bad} ${bad > 1 ? 'problems' : 'problem'}` : warn ? `Fits, ${warn} tight` : 'Everything fits';
  fitList.replaceChildren(...rows.map((r) => el('div', { class: r.status },
    el('dt', {}, r.label), el('dd', {}, r.value), r.note ? el('p', {}, r.note) : null)));
}

// ---- Views and transport ----
const viewButtons = {};
const setView = (name) => {
  ride = name === 'ride';
  if (stage) {
    stage.controls.enabled = !ride;
    stage.camera.near = ride ? 0.005 : 0.02;
    stage.camera.updateProjectionMatrix();
    if (ride) stage.cancelMove(); else stage.view(name, store.state);
  }
  for (const k in viewButtons) viewButtons[k].setAttribute('aria-pressed', k === name);
};
for (const [k, l] of Object.entries({ corner: 'Corner', seated: 'Seated', top: 'Top', front: 'Side', end: 'End', track: 'Close', ride: 'Ride' })) {
  viewButtons[k] = el('button', { type: 'button', onclick: () => setView(k) }, l);
  $('views').append(viewButtons[k]);
}
const dimsBtn = el('button', { type: 'button', class: 'sep', onclick: () => store.set('view.dims', !store.state.view.dims) }, 'Dimensions');
$('views').append(dimsBtn);
// Presets are a starting point; once the user orbits, none is active.
stage?.controls.addEventListener('start', () => { for (const k in viewButtons) viewButtons[k].setAttribute('aria-pressed', false); });

const play = el('button', { type: 'button', class: 'play', onclick: () => store.set('run.playing', !store.state.run.playing) });
const shapes = Object.entries({ oval: 'Semi-oval', circle: 'Circle' }).map(([k, l]) =>
  [k, el('button', { type: 'button', onclick: () => store.set('track.shape', k) }, l)]);
const lift = el('input', { type: 'range', min: 0, max: 1, step: 0.01, id: 'lift', oninput: () => store.set('run.lift', +lift.value) });
$('transport').append(play, el('div', { class: 'shapes', role: 'group', 'aria-label': 'Track shape' }, ...shapes.map(([, b]) => b)), el('label', { htmlFor: 'lift', class: 'lift' }, 'Lift glass'), lift);
function syncTransport() {
  const { run, view } = store.state;
  play.textContent = run.playing ? 'Pause' : 'Run';
  for (const [k, b] of shapes) b.setAttribute('aria-pressed', store.state.track.shape === k);
  dimsBtn.setAttribute('aria-pressed', view.dims);
  lift.value = run.lift;
  lift.style.setProperty('--fill', `${run.lift * 100}%`);
}

// ---- Actions ----
const download = (blob, name) => {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
const replaceState = (next) => { store.state = next; changed('all'); };
const ar = createAr({
  toast,
  async build() {
    if (!stage) throw new Error('no WebGL');
    const { buildUsdz } = await import('./scene/ar.js'); // only loaded when wanted
    if (dirty.size) rebuild();
    return buildUsdz({ root: stage.root, groups, train, path, config: store.state, distance });
  },
});
if (ar.supported) $('views').prepend(el('button', { type: 'button', class: 'go', onclick: ar.view }, 'AR'));
panel = createPanel($('panel'), store, {
  toast, ar,
  async save() {
    download(new Blob([JSON.stringify({ app: 'table-simulator', version: 1, config: store.state, assets: await exportAssets() })], { type: 'application/json' }), 'table-project.json');
  },
  async load(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'table-simulator') throw new Error('wrong file');
      const list = await decodeAssets(data.assets);
      replaceState(mergeConfig(data.config));
      await replaceAssets(list);
      toast('Project opened.');
    } catch { toast('That file is not a valid table project.'); }
  },
  snapshot() {
    if (!stage) return;
    stage.render(); // the drawing buffer is only readable right after a render
    stage.renderer.domElement.toBlob((b) => b && download(b, 'table.png'));
  },
  reset() {
    if (!confirm('Reset every setting to the defaults? Your files are kept.')) return;
    replaceState(mergeConfig(null));
    setView('corner');
  },
});
onResource(() => { dirty.add('all'); ar.invalidate(); }, (name, key) => { removeAsset(key); toast(`${name} could not be read, so it was not added.`); });
onAssets(() => { dirty.add('all'); ar.invalidate(); });
loadAssets().catch(() => toast('Saved files are unavailable in this browser.'));
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || /^(INPUT|SELECT|BUTTON|TEXTAREA|LABEL)$/.test(e.target.tagName)) return;
  e.preventDefault();
  store.set('run.playing', !store.state.run.playing);
});

// ---- Loop ----
syncTransport();
renderFit();
if (stage) {
  dirty.add('all');
  rebuild();
  stage.view('corner', store.state, true);
  viewButtons.corner.setAttribute('aria-pressed', true);
  distance = path.length * 0.2;

  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  let velocity = 0, lifted = 0, last = performance.now();
  stage.renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (dirty.size) rebuild();
    const { run, table } = store.state;
    const want = run.playing ? run.speed : 0;
    velocity += (want - velocity) * Math.min(1, dt * 2.5); // trains do not start instantly
    const ds = velocity * dt;
    distance = (((distance + ds) % path.length) + path.length) % path.length;
    train.update(path, distance, ds);
    scenery.update(dt);
    lifted += (run.lift - lifted) * Math.min(1, dt * 8);
    glass.position.y = table.height - table.glass + lifted * Math.max(250, table.height * 0.6);

    if (ride) {
      const { g, v } = train.lead;
      g.updateWorldMatrix(true, false);
      stage.camera.position.copy(g.localToWorld(eye.set(-v.length * 0.75, v.height * 1.75, 0)));
      // Never let the camera poke through the glass
      const limit = (table.height - table.glass - 2) * 0.01;
      if (stage.camera.position.y > limit) stage.camera.position.y = limit;
      stage.camera.lookAt(g.localToWorld(look.set(v.length * 1.6, v.height * 0.4, 0)));
    } else {
      stage.stepView(dt);
      stage.controls.update();
    }
    stage.render();
  });
  // Handy from the console, and for automated checks.
  if (import.meta.env.DEV) window.__sim = { store, stage, setView, get path() { return path; }, get distance() { return distance; } };
}
