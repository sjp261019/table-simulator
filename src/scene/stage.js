import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { roomFloorTexture } from './resources.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

const LIGHT = {
  day:      { sun: 2.6, color: '#fff4e2', env: 0.55, pos: [7, 13, 6],  dim: 1 },
  morning:  { sun: 2.2, color: '#ffd9a8', env: 0.42, pos: [-11, 7, 6], dim: 0.9 },
  overcast: { sun: 0.7, color: '#eef3f8', env: 0.8,  pos: [3, 14, 4],  dim: 0.85 },
  evening:  { sun: 1.5, color: '#ffb071', env: 0.22, pos: [12, 6, 5],  dim: 0.55 },
  night:    { sun: 0.18, color: '#9fb6e8', env: 0.05, pos: [-6, 12, 4], dim: 0.13 },
};
const UP = new THREE.Vector3(0, 1, 0);
export const MM = 0.01; // the model is in mm; the world is in decimetres

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label', '3D view of the table');
  renderer.domElement.tabIndex = 0;
  host.append(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.className = 'labels';
  host.append(labels.domElement);

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 0.4;
  controls.maxDistance = 90;
  controls.maxPolarAngle = Math.PI * 0.497;

  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(150, 64), new THREE.MeshStandardMaterial({ roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 1), new THREE.MeshStandardMaterial({ roughness: 1, bumpMap: roomFloorTexture('carpet'), bumpScale: 2 }));
  rug.position.y = -0.03; // the table's legs sink a little into the pile
  rug.receiveShadow = true;
  scene.add(rug);

  const root = new THREE.Group();
  root.scale.setScalar(MM);
  scene.add(root);

  function applyLight(cfg) {
    const l = LIGHT[cfg.scene.light] ?? LIGHT.day;
    const size = Math.max(cfg.table.length, cfg.table.width, cfg.table.height) * MM;
    sun.intensity = l.sun; sun.color.set(l.color);
    sun.position.set(...l.pos).applyAxisAngle(UP, THREE.MathUtils.degToRad(cfg.scene.sunAngle)).normalize().multiplyScalar(size * 2.2);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: size * 5 });
    sun.shadow.camera.updateProjectionMatrix();
    scene.environmentIntensity = l.env;
    renderer.toneMappingExposure = cfg.scene.brightness;
    const bg = new THREE.Color(cfg.scene.room).multiplyScalar(l.dim);
    scene.background = bg;
    scene.fog = new THREE.Fog(bg, size * 5, size * 13);
    const kind = ['planks', 'concrete', 'carpet'].includes(cfg.scene.floor) ? cfg.scene.floor : null;
    const map = kind ? roomFloorTexture(kind) : null;
    if (map) map.repeat.setScalar(kind === 'planks' ? 25 : 60);
    if (floor.material.map !== map) { floor.material.map = map; floor.material.needsUpdate = true; }
    if (map) floor.material.color.set('#ffffff'); else floor.material.color.set(cfg.scene.room).multiplyScalar(0.72);
    rug.visible = cfg.scene.rug;
    rug.material.color.set(cfg.scene.rugColor);
    rug.scale.set((cfg.table.length + 900) * MM, 1, (cfg.table.width + 700) * MM);
  }

  // Eased moves between preset views
  let move = null;
  function view(name, cfg, instant) {
    const { length: L, width: W, height: H, cavity } = cfg.table;
    const s = Math.max(L, W * 1.25) * MM, top = H * MM, target = new THREE.Vector3(0, top - cavity * MM * 0.6, 0);
    const fit = Math.max(1, 1.5 / camera.aspect);
    const dir = {
      corner: [0.9, 0.8, 1.3], top: [0, 1.75, 0.001], front: [0, 0.16, 1.9], end: [1.9, 0.16, 0],
      seated: [0.17, 0.86, 1.15], track: [0.3, 0.3, 0.56],
    }[name] ?? [0.85, 0.95, 1.25];
    const to = new THREE.Vector3(...dir).multiplyScalar(s * (name === 'track' ? 1 : fit)).add(target);
    if (name === 'corner') target.y -= top * 0.2;
    if (instant) { camera.position.copy(to); controls.target.copy(target); controls.update(); return; }
    move = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: to, t1: target };
  }
  controls.addEventListener('start', () => { move = null; });
  function stepView(dt) {
    if (!move) return;
    move.t = Math.min(1, move.t + dt / 0.8);
    const k = 1 - (1 - move.t) ** 3;
    camera.position.lerpVectors(move.p0, move.p1, k);
    controls.target.lerpVectors(move.t0, move.t1, k);
    if (move.t === 1) move = null;
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    labels.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  const render = () => { renderer.render(scene, camera); labels.render(scene, camera); };
  return { renderer, scene, camera, controls, root, applyLight, view, stepView, render, cancelMove: () => { move = null; } };
}
