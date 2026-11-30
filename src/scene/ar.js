import * as THREE from 'three';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lapKeyframes, AR_FPS } from '../arMotion.js';
import { railTop } from '../fit.js';
import { floorY } from './table.js';

// Builds a life-size USDZ for iPhone AR Quick Look. Quick Look has no instancing, flat shading,
// see-through transmission, double-sided faces or texture transforms it handles reliably, so all
// of those are baked into plain geometry here.

/** Reverse faces if a double-sided mesh is wound inside-out. Measured from its lowest level, so an open underside does not matter. */
function faceOutward(g) {
  const p = g.attributes.position, c = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  g.computeBoundingBox();
  g.boundingBox.getCenter(c).setY(g.boundingBox.min.y);
  let volume = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i).sub(c); b.fromBufferAttribute(p, i + 1).sub(c); d.fromBufferAttribute(p, i + 2).sub(c);
    volume += a.dot(b.cross(d));
  }
  if (volume >= 0) return;
  for (const attr of Object.values(g.attributes)) {
    const { array, itemSize: n } = attr;
    for (let i = 0; i < attr.count; i += 3) for (let k = 0; k < n; k++) {
      const s = (i + 1) * n + k, t = (i + 2) * n + k, tmp = array[s];
      array[s] = array[t]; array[t] = tmp;
    }
  }
  for (let i = 0; i < g.attributes.normal.array.length; i++) g.attributes.normal.array[i] *= -1;
}

/** Plain, unindexed copy of a mesh's geometry in the given space. */
function bakeGeometry(mesh, matrix) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {};
  // Copy out of any interleaved or shared buffers
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const at = g.attributes[k];
    if (!at) continue;
    const out = new Float32Array(at.count * n);
    for (let i = 0; i < at.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = at.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(out, n));
  }
  g.clearGroups();
  if (!g.attributes.normal || mesh.material.flatShading) g.computeVertexNormals();
  g.applyMatrix4(matrix);
  if (mesh.material.side === THREE.DoubleSide) faceOutward(g);
  const map = mesh.material.map;
  if (map && g.attributes.uv) {
    const uv = g.attributes.uv, v = new THREE.Vector2();
    map.updateMatrix();
    for (let i = 0; i < uv.count; i++) { v.fromBufferAttribute(uv, i).applyMatrix3(map.matrix); uv.setXY(i, v.x, v.y); }
  } else {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  return g;
}

/** Copy of a texture with a colour multiplied in, since not every USD viewer applies texture tints. */
function tinted(texture, color) {
  const { image } = texture, c = document.createElement('canvas');
  const k = Math.min(1, 2048 / Math.max(image.width, image.height));
  c.width = image.width * k; c.height = image.height * k;
  const g = c.getContext('2d');
  g.drawImage(image, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = `#${color.getHexString()}`;
  g.fillRect(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = texture.wrapS; t.wrapT = texture.wrapT;
  return t;
}

function bakeMaterial(m, tint) {
  if (m.transmission > 0 || (m.isMeshPhysicalMaterial && m.transparent))
    return new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.1 });
  const out = m.clone();
  out.side = THREE.FrontSide;
  out.vertexColors = out.flatShading = false;
  out.bumpMap = null;
  if (tint) out.color.multiply(tint);
  if (out.map) { out.map = tinted(out.map, out.color); out.color.set('#ffffff'); }
  // Emission strength is folded into the colour or texture; too faint to see is left out.
  const glow = out.emissive.clone().multiplyScalar(Math.min(1, out.emissiveIntensity));
  out.emissiveIntensity = 1;
  if (out.emissiveMap && m.emissiveIntensity > 0.2) { out.emissiveMap = tinted(out.emissiveMap, glow); out.emissive.set('#ffffff'); }
  else if (out.emissiveMap) { out.emissiveMap = null; out.emissive.set('#000000'); }
  else out.emissive.copy(glow);
  return out;
}

/** Everything drawable under `source`, merged into one mesh per material, in `frame`'s space. */
function bake(source, frame) {
  source.updateWorldMatrix(true, true);
  const inv = frame.matrixWorld.clone().invert(), buckets = new Map();
  const add = (key, material, tint, g) => {
    if (!buckets.has(key)) buckets.set(key, { material: bakeMaterial(material, tint), parts: [] });
    buckets.get(key).parts.push(g);
  };
  source.traverseVisible((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material.isMeshStandardMaterial) return; // lights, particles and glow discs stay behind
    const base = inv.clone().multiply(o.matrixWorld);
    if (!o.isInstancedMesh) return add(o.material.uuid, o.material, null, bakeGeometry(o, base));
    const local = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, local);
      let key = o.material.uuid, tint = null;
      if (o.instanceColor) { // round the colours so each does not need its own material
        o.getColorAt(i, c);
        const s = c.getRGB({}, THREE.SRGBColorSpace), step = (x) => Math.round(x * 14) / 14;
        tint = new THREE.Color().setRGB(step(s.r), step(s.g), step(s.b), THREE.SRGBColorSpace);
        key += tint.getHexString();
      }
      add(key, o.material, tint, bakeGeometry(o, base.clone().multiply(local)));
    }
  });
  const out = new THREE.Group();
  for (const { material, parts } of buckets.values()) {
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    out.add(new THREE.Mesh(mergeVertices(merged, 1e-3), material));
    merged.dispose();
  }
  return out;
}

/** root: the mm-scaled group. Returns a USDZ Blob of the table at real size. */
export async function buildUsdz({ root, groups, train, path, config, distance }) {
  const scene = new THREE.Group();
  scene.name = 'TableSimulator';
  scene.scale.setScalar(0.001); // mm to metres
  for (const k of ['table', 'track', 'scenery']) scene.add(bake(groups[k], root));

  const clips = [];
  const y = floorY(config.table) + railTop(config.track);
  const lap = lapKeyframes(config, path, distance, y);
  const tracks = [];
  train.cars.forEach(({ g, bogies }, i) => {
    const turned = bogies.map((b) => b.rotation.y);
    bogies.forEach((b) => { b.rotation.y = 0; });
    const car = bake(g, g);
    bogies.forEach((b, j) => { b.rotation.y = turned[j]; });
    car.name = `Car${i}`;
    const { positions, quaternions } = lap.cars[i];
    car.position.fromArray(positions);
    car.quaternion.fromArray(quaternions);
    scene.add(car);
    tracks.push(new THREE.VectorKeyframeTrack(`Car${i}.position`, lap.times, positions), new THREE.QuaternionKeyframeTrack(`Car${i}.quaternion`, lap.times, quaternions));
  });
  if (config.run.playing) clips.push(new THREE.AnimationClip('lap', lap.duration, tracks));

  scene.traverse((o) => o.updateMatrix());
  scene.updateMatrixWorld(true);
  const data = await new USDZExporter().parseAsync(scene, { quickLookCompatible: true, maxTextureSize: 2048, animations: clips, animationFrameRate: AR_FPS });
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const k of ['map', 'emissiveMap']) o.material[k]?.dispose();
    o.material.dispose();
  });
  return new Blob([data], { type: 'model/vnd.usdz+zip' });
}
