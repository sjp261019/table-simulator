// User files live in IndexedDB on this device only; nothing is uploaded anywhere.
const DB = 'table-simulator';
const STORE = 'assets';
let dbPromise;
const open = () => (dbPromise ??= new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const persist = async (fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    fn(tx.objectStore(STORE));
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
};

export const SLOTS = {
  tableModel: { label: 'Table 3D model', hint: 'GLB, stretched to your table dimensions', accept: '.glb', kind: 'model' },
  wood: { label: 'Table wood or finish', hint: 'Straight-on photo of the surface', accept: 'image/*', kind: 'image' },
  ground: { label: 'Layout ground', hint: 'Photo or printed mat, seen from above', accept: 'image/*', kind: 'image' },
};

const known = (key) => key in SLOTS || key.startsWith('ref:');
const items = new Map(); // key -> { blob, name, url }
const listeners = new Set();
export const onAssets = (fn) => listeners.add(fn);
const emit = (key) => listeners.forEach((fn) => fn(key));
const put = (key, blob, name) => {
  const old = items.get(key);
  if (old) URL.revokeObjectURL(old.url);
  items.set(key, { blob, name, url: URL.createObjectURL(blob) });
};

export const asset = (key) => items.get(key);
export const references = () => [...items].filter(([k]) => k.startsWith('ref:')).map(([key, v]) => ({ key, ...v }));

export async function loadAssets() {
  const db = await open();
  await new Promise((res, rej) => {
    const c = db.transaction(STORE).objectStore(STORE).openCursor();
    c.onsuccess = () => {
      const cur = c.result;
      if (!cur) return res();
      if (known(cur.key)) put(cur.key, cur.value.blob, cur.value.name);
      cur.continue();
    };
    c.onerror = () => rej(c.error);
  });
  emit(null);
}

/** Adds the file for this visit even if it cannot be stored; returns whether it was stored. */
export async function setAsset(key, blob, name) {
  put(key, blob, name);
  emit(key);
  try { await persist((s) => s.put({ blob, name }, key)); return true; } catch { return false; }
}

export async function removeAsset(key) {
  const old = items.get(key);
  if (!old) return;
  URL.revokeObjectURL(old.url);
  items.delete(key);
  emit(key);
  try { await persist((s) => s.delete(key)); } catch { /* storage unavailable */ }
}

const toDataUrl = (blob) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});
export async function exportAssets() {
  const out = {};
  for (const [k, v] of items) out[k] = { name: v.name, data: await toDataUrl(v.blob) };
  return out;
}
/** Decodes first and swaps after, so a broken file leaves the current assets alone. */
export async function decodeAssets(data) {
  const out = [];
  for (const [k, v] of Object.entries(data ?? {})) {
    if (!known(k)) continue;
    if (typeof v?.data !== 'string' || !v.data.startsWith('data:')) throw new Error('bad asset');
    out.push([k, await (await fetch(v.data)).blob(), String(v.name ?? k)]);
  }
  return out;
}
export async function replaceAssets(list) {
  for (const k of [...items.keys()]) await removeAsset(k);
  for (const [k, blob, name] of list) await setAsset(k, blob, name);
}
