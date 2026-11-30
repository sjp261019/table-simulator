import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { asset } from '../assets.js';
import { rng } from './util.js';

const textures = new Map(), models = new Map();
let notify = () => {}, fail = () => {};
export const onResource = (ready, error) => { notify = ready; fail = error; };

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Texture from an uploaded image, or null while absent/loading. */
export function userTexture(key) {
  const a = asset(key);
  const hit = textures.get(key);
  if (hit && hit.url !== a?.url) { hit.texture?.dispose(); textures.delete(key); }
  if (!a) return null;
  const cur = textures.get(key);
  if (cur) return cur.texture;
  const entry = { url: a.url, texture: null };
  textures.set(key, entry);
  new THREE.TextureLoader().load(a.url, (t) => {
    if (textures.get(key) !== entry) return t.dispose();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    entry.texture = t;
    notify(key);
  }, undefined, () => fail(a.name, key));
  return null;
}

/** A fresh copy of an uploaded model stretched to size, sitting on y = 0; null while absent/loading. */
export function userModel(key, size) {
  const a = asset(key);
  const hit = models.get(key);
  if (hit && hit.url !== a?.url) models.delete(key);
  if (!a) return null;
  let entry = models.get(key);
  if (!entry) {
    entry = { url: a.url, scene: null };
    models.set(key, entry);
    a.blob.arrayBuffer().then((b) => loader.parseAsync(b, '')).then((g) => {
      if (models.get(key) !== entry) return;
      entry.scene = g.scene;
      notify(key);
    }).catch(() => fail(a.name, key));
  }
  if (!entry.scene) return null;
  const inner = entry.scene.clone(true);
  inner.traverse((o) => { o.userData.shared = true; if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const turned = new THREE.Group();
  turned.add(inner);
  const g = new THREE.Group();
  g.add(turned);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  const d = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  turned.position.set(-c.x, -b.min.y, -c.z);
  g.scale.set(size[0] / (d.x || 1), size[1] / (d.y || 1), size[2] / (d.z || 1));
  const out = new THREE.Group();
  out.add(g);
  return out;
}

export const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
const cache = new Map();
export const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

/** Greyscale grain, tinted by the material colour. */
export const woodGrain = () => once('wood', () => canvasTexture(1024, 1024, (g, w, h) => {
  const r = rng(3);
  g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, h);
  // Stroke wrapped in both directions so the tile has no seam.
  const streak = (x, y, len, width, style) => {
    g.strokeStyle = style; g.lineWidth = width;
    for (const ox of [0, -w]) for (const oy of [0, -h]) {
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + len, y + oy + (len / w) * 2); g.stroke();
    }
  };
  for (let i = 0; i < 260; i++)
    streak(r() * w, r() * h, 300 + r() * 700, 3 + r() * 14, r() > 0.5 ? `rgba(60,35,18,${0.02 + r() * 0.06})` : `rgba(255,245,230,${0.02 + r() * 0.07})`);
  // Open oak pores: many short dark ticks along the grain.
  for (let i = 0; i < 9000; i++)
    streak(r() * w, r() * h, 8 + r() * 70, 0.5 + r() * 1.1, r() > 0.25 ? `rgba(35,18,8,${0.06 + r() * 0.2})` : `rgba(255,240,215,${0.05 + r() * 0.16})`);
}));

const speckle = (base, spots, n, size) => canvasTexture(512, 512, (g, w, h) => {
  const r = rng(11);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = spots[Math.floor(r() * spots.length)];
    g.globalAlpha = 0.2 + r() * 0.45;
    const s = size * (0.4 + r());
    g.fillRect(r() * w, r() * h, s, s);
  }
});
const GROUNDS = {
  grass: ['#5f7d3c', ['#46652c', '#7d9a4e', '#8c9a55', '#39562a', '#6c7a3e'], 16000, 3],
  desert: ['#c39a68', ['#ab8150', '#d8b585', '#9d7247', '#e2c69a'], 12000, 3],
  snow: ['#eaeff2', ['#d8e2e8', '#ffffff', '#cfdae2'], 7000, 5],
  gravel: ['#8a8780', ['#6f6c66', '#a5a29a', '#5b5953', '#b9b5ac'], 16000, 4],
  autumn: ['#8a6b35', ['#a8742f', '#6f5a2c', '#b5883f', '#7a4a22', '#927c3f'], 15000, 4],
  moss: ['#3f5f34', ['#2f4d29', '#55783f', '#688a45', '#283f24'], 15000, 5],
  sand: ['#dcc79a', ['#cbb282', '#ead9b3', '#c2a875'], 12000, 2],
  felt: ['#23483a', ['#1f4134', '#295242'], 14000, 2],
};
export const groundTexture = (kind) => once('g:' + kind, () => speckle(...(GROUNDS[kind] ?? GROUNDS.grass)));
/** Room floor, tiled once per metre or so. */
export const roomFloorTexture = (kind) => once('room:' + kind, () => kind === 'planks'
  ? canvasTexture(1024, 1024, (g, w, h) => {
    const r = rng(21), n = 8;
    for (let i = 0; i < n; i++) {
      const cut = r() * w;
      for (const [x, len] of [[cut - w, w], [cut, w]]) {
        const k = 130 + r() * 34;
        g.fillStyle = `rgb(${k + 34},${k},${k - 42})`;
        g.fillRect(x, (i * h) / n, len, h / n);
        for (let j = 0; j < 60; j++) {
          g.fillStyle = `rgba(70,40,15,${0.03 + r() * 0.08})`;
          g.fillRect(x + r() * len, ((i + r()) * h) / n, 60 + r() * 240, 1.5);
        }
        g.fillStyle = 'rgba(30,18,8,.6)';
        g.fillRect(x, (i * h) / n, 2, h / n);
      }
      g.fillStyle = 'rgba(30,18,8,.6)';
      g.fillRect(0, (i * h) / n, w, 2);
    }
  })
  : kind === 'carpet' ? speckle('#8f8a84', ['#817c76', '#9d9891', '#8a8378'], 30000, 3)
    : speckle('#a3a3a0', ['#989895', '#adadaa', '#9f9c97'], 9000, 8));

export const ballastTexture = () => once('ballast', () => speckle('#7d7770', ['#5f5a54', '#9a948c', '#4d4944', '#aaa49b'], 14000, 6));
