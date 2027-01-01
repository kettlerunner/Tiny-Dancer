import { $, el, colors } from './ui.js';

// Three fixed acoustic axes keep the same point at the same place after a rescan.
export function soundMap(select) {
  const frame = $('map'),
    ctx = frame.getContext('2d');
  let songs = [],
    selected,
    points = [],
    az = 0,
    tilt = 0,
    zoom = 1,
    drag = null,
    swatches;
  const limit = (a) => Math.max(-1.55, Math.min(1.55, a));
  function swatch(t) {
    if (!t.vec) return '#a2ada9';
    switch ($('dimension').value) {
      case 'genre':
        return swatches.get(t.genre);
      case 'energy':
        return 'hsl(' + (155 - 155 * t.energy) + ' 80% 72%)';
      case 'bpm':
        return t.bpm ? 'hsl(' + (260 - Math.min(230, t.bpm)) + ' 78% 70%)' : '#a2ada9';
      default:
        return colors[t.sound] || '#a2ada9';
    }
  }
  function axes(t, i) {
    if (!t.vec) return [0.85 * Math.sin(i * 2.4), -0.86, 0.85 * Math.cos(i * 2.4)];
    const v = t.vec;
    return [(v[7] - 0.47) * 1.85, (v[9] - 0.55) * 1.65, (v[10] - 0.3) * 1.7 + (v[1] - v[4]) * 0.55];
  }
  function paint() {
    const w = frame.clientWidth,
      h = frame.clientHeight;
    if (!w || !h) return;
    const d = Math.min(devicePixelRatio, 2);
    frame.width = w * d;
    frame.height = h * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const scale = 0.415 * zoom;
    function project(x, y, z) {
      const X = x * Math.cos(az) + z * Math.sin(az),
        Z = -x * Math.sin(az) + z * Math.cos(az);
      const depth = Z * Math.cos(tilt) - y * Math.sin(tilt);
      const view = scale / (1 - depth * 0.18);
      return {
        x: w * 0.5 + w * view * X,
        y: h * 0.46 - h * view * (y * Math.cos(tilt) + Z * Math.sin(tilt)),
        depth,
      };
    }
    ctx.strokeStyle = '#f6e1bc18';
    for (let a = 0; a <= 5; a++) {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const p = project(
          Math.cos((i * Math.PI) / 40) * 0.86,
          (a - 2.5) * 0.27,
          Math.sin((i * Math.PI) / 40) * 0.86,
        );
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    points = songs.map((t, i) => ({ ...project(...axes(t, i)), t })).sort((a, b) => a.depth - b.depth);
    for (const { x, y, depth, t } of points) {
      const r = Math.max(
        2,
        Math.min(7, 145 / Math.sqrt(songs.length + 20)) + depth + Math.min(t.plays, 8) * 0.23,
      );
      ctx.fillStyle = swatch(t);
      ctx.strokeStyle = '#f7f5e096';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (t.id === selected || t.liked) {
        ctx.strokeStyle = t.id === selected ? '#fff' : '#e6b666';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(x, y, r + (t.id === selected ? 5 : 2.5), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  function update(tracks, seed) {
    songs = tracks;
    selected = seed;
    swatches = new Map(
      [...new Set(songs.map((t) => t.genre))]
        .sort()
        .map((g, i) => [g, 'hsl(' + ((i * 137) % 360) + ' 68% 70%)']),
    );
    const mode = $('dimension').value;
    const legend =
      mode === 'sound'
        ? Object.entries(colors)
        : mode === 'genre'
          ? [...swatches].slice(0, 12)
          : mode === 'energy'
            ? [
                ['Quiet', '#83edc4'],
                ['High energy', '#ff857d'],
              ]
            : [
                ['Slow', '#8195ec'],
                ['Fast', '#efb26b'],
              ];
    $('key').replaceChildren(
      ...legend.map(([s, c]) => {
        const item = el('span', s),
          dot = el('i', null, 'dot');
        dot.style.background = c;
        item.prepend(dot);
        return item;
      }),
    );
    $('mapHint').textContent = tracks.length
      ? (navigator.maxTouchPoints ? 'Drag to spin · Pinch to zoom · Tap a dot' : 'Drag to spin · Scroll to zoom · Pick a dot')
      : 'Add music in Library to map your sound';
    paint();
  }
  function hit(e) {
    const rect = frame.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    let best = 19,
      found;
    for (const pt of points) {
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d < best) {
        found = pt;
        best = d;
      }
    }
    return found?.t;
  }
  const fingers = new Map();
  let pinch;
  function distance() {
    const [a, b] = fingers.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  }
  frame.onpointerdown = (e) => {
    if (e.pointerType === 'touch') {
      fingers.set(e.pointerId, e);
      if (fingers.size === 2) {
        frame.setPointerCapture(e.pointerId);
        pinch = zoom / distance();
        drag = null;
        return;
      }
    }
    if (!e.isPrimary || e.button !== 0) return;
    frame.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, az, tilt, id: e.pointerId };
  };
  frame.onpointermove = (e) => {
    if (fingers.has(e.pointerId)) {
      fingers.set(e.pointerId, e);
      if (fingers.size >= 2) {
        zoom = Math.max(0.45, Math.min(4, pinch * distance()));
        paint();
        return;
      }
    }
    if (!drag) {
      const t = hit(e);
      frame.title = t ? t.title + ' · ' + t.artist : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    // The near face follows left/right. Keep the desk's independent vertical convention.
    az = drag.az + ((e.clientX - drag.x) * 4.3) / frame.clientWidth;
    tilt = limit(
      drag.tilt +
        ((e.pointerType === 'mouse' ? -1 : 1) * (e.clientY - drag.y) * 2.8) / frame.clientHeight,
    );
    paint();
  };
  frame.onpointerup = (e) => {
    fingers.delete(e.pointerId);
    if (drag?.id !== e.pointerId) return;
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) {
      const t = hit(e);
      if (t) select(t.id);
    }
    drag = null;
  };
  frame.onpointercancel = (e) => {
    fingers.delete(e.pointerId);
    drag = null;
  };
  frame.onwheel = (e) => {
    e.preventDefault();
    zoom = Math.max(0.45, Math.min(4, zoom * Math.exp(-e.deltaY * 0.001)));
    paint();
  };
  frame.onkeydown = (e) => {
    if (e.key === 'Home') {
      az = tilt = 0;
      zoom = 1;
      paint();
      return;
    }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    az += 0.2 * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft'));
    tilt = limit(tilt + 0.2 * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp')));
    paint();
  };
  $('dimension').onchange = () => update(songs, selected);
  new ResizeObserver(paint).observe(frame);
  return update;
}
