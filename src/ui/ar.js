import { el } from './controls.js';

/** True on iPhone and iPad Safari, where a link can open the camera with a model in it. */
export const arSupported = () => document.createElement('a').relList?.supports?.('ar') ?? false;

/** build() resolves to a USDZ Blob. Returns the panel section, an opener, and invalidate(). */
export function createAr({ build, toast }) {
  let cached = null, version = 0, pending = null;
  const supported = arSupported();
  const status = el('p', { class: 'note', role: 'status' });
  const invalidate = () => {
    version++;
    if (cached) { const old = cached; cached = null; setTimeout(() => URL.revokeObjectURL(old), 60000); }
  };
  const buttons = [];
  const busy = (on) => buttons.forEach((b) => { b.disabled = on; });

  async function model() {
    if (cached) return cached;
    if (pending) return pending;
    pending = (async () => {
      busy(true);
      status.textContent = 'Preparing the model…';
      await new Promise((r) => setTimeout(r, 50)); // let the message paint first
      try {
        for (;;) {
          const started = version, blob = await build();
          if (started !== version) continue; // settings changed meanwhile
          cached = URL.createObjectURL(blob);
          status.textContent = `Model ready, ${(blob.size / 1e6).toFixed(0)} MB.`;
          return cached;
        }
      } finally { busy(false); pending = null; }
    })();
    return pending;
  }
  const run = (fn) => async () => {
    try { fn(await model()); } catch (e) {
      console.error(e);
      status.textContent = '';
      toast('The AR model could not be made. Try fewer trees.');
    }
  };
  // Safari needs an image inside the link to treat it as AR. The fragment locks the table to real size.
  const view = run((url) => {
    const a = el('a', { rel: 'ar', href: `${url}#allowsContentScaling=0`, download: 'table.usdz' }, el('img', { alt: '' }));
    a.click();
  });
  const download = run((url) => el('a', { href: url, download: 'table.usdz' }).click());

  const open = el('button', { type: 'button', class: 'primary', onclick: view }, 'View in your room');
  const save = el('button', { type: 'button', class: supported ? '' : 'primary', onclick: download }, 'Download for iPhone');
  buttons.push(open, save);
  const section = el('section', { class: 'ar' }, el('h2', {}, 'View in your room'));
  if (supported) section.append(
    el('p', { class: 'note' }, 'Opens your camera with the table at real size and the train running. Point at the floor and move the phone slowly until the table appears.'),
    el('div', { class: 'ar-actions' }, open), status);
  else section.append(
    el('p', { class: 'note' }, 'Open this page in Safari on your iPhone to place the table in your room, at real size, through the camera. Or download the model, AirDrop it to your iPhone and open it there.'),
    el('div', { class: 'ar-actions' }, save), status);
  return { section, view, supported, invalidate };
}
