export const $ = (id) => document.getElementById(id);
export function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
export function button(label, onclick, cls) {
  const b = el('button', label, cls);
  b.onclick = onclick;
  return b;
}
const paths = {
  prev: 'M6 5v14M19 5 8 12l11 7z',
  next: 'M18 5v14M5 5l11 7-11 7z',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 5h3v14H7zM15 5h3v14h-3z',
  heart: 'M12 21 3.8 13C-2 6.2 6.6.3 12 7c5.4-6.7 14-.8 8.2 6z',
  list: 'M4 5h16M4 12h16M4 19h10',
  volume: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM17 9l5 6m0-6-5 6',
  shuffle: 'M3 6h3q2 0 4 3m4 6q2 3 4 3h3m-3-3 3 3-3 3M3 18h3c4 0 7-12 12-12h3m-3-3 3 3-3 3',
  repeat: 'M3 12V9a3 3 0 0 1 3-3h14l-3-3m0 6 3-3M21 12v3a3 3 0 0 1-3 3H4l3 3m0-6-3 3',
  tune: 'M3 6h6m5 0h7M3 17h10m5 0h3M14 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m4 11a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M18 6 6 18',
};
export function icon(node, name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', paths[name]);
  if (['next', 'prev', 'play', 'pause'].includes(name)) p.setAttribute('fill', 'currentColor');
  svg.append(p);
  node.replaceChildren(svg);
}
export function pressed(node, on) {
  node.setAttribute('aria-pressed', String(!!on));
}
export function option(select, label, value) {
  select.add(new Option(label, value));
}
export const fmt = (x) =>
  Math.floor((x || 0) / 60) + ':' + String(Math.floor((x || 0) % 60)).padStart(2, '0');
let timeout;
export function toast(text) {
  const box = $('toast');
  box.textContent = text;
  box.hidden = false;
  clearTimeout(timeout);
  timeout = setTimeout(() => (box.hidden = true), 3900);
}
export function ask(label, text) {
  const d = $('confirm');
  d.querySelector('h2').textContent = label;
  d.querySelector('p').textContent = text;
  d.returnValue = 'cancel';
  d.showModal();
  return new Promise((ok) => (d.onclose = () => ok(d.returnValue === 'ok')));
}
export const phone = window.TinyAndroid ? (await import('./mobile.js')).phone : null;
export async function api(path, body) {
  if (phone) return phone.api(path, body);
  const opts =
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'X-Local404': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        };
  const r = await fetch(path, opts),
    value = await r.json();
  if (!r.ok) throw new Error(value.error || 'Could not finish that request.');
  return value;
}
window.addEventListener('unhandledrejection', (e) => toast(e.reason?.message || 'Try that again.'));
const pending = new Map();
export function save(key, value) {
  // Keep writes for the same preference in order even if the disk is slow.
  const next = (pending.get(key) || Promise.resolve()).then(() => api('save', { key, value }));
  pending.set(
    key,
    next.catch((e) => toast(e.message)),
  );
  return next;
}
export const colors = {
  'Warm & open': '#edc079',
  'Lift & swing': '#86dfbb',
  'Bright & driving': '#fa886b',
  'Midrange grit': '#bd9eeb',
};
export function pulse(data, t) {
  // Silent soundcheck, generated numeric features only.
  data.fill(0);
  const boom = Math.exp(-6 * ((t * 2) % 1));
  for (let i = 1; i < 415; i++)
    data[i] = Math.max(
      0,
      (100 + 74 * boom + 22 * Math.sin(i * 0.57 + t * 5) + 19 * Math.cos(i * 0.097 - t * 3)) *
        (1 - i / 450),
    );
}
