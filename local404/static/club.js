import { $, el, button, icon, option, fmt, api, pressed, colors, pulse, toast, save, phone } from './ui.js';
import { makeEnsemble, makeLetterPlay, audience } from './stage.js';
import { soundMap } from './map.js';
import { studio } from './studio.js';

const boot = await api('boot'),
  prefs = boot.prefs;
const defaults = {
  club: 'Tiny Dancer',
  palette: 'pine',
  scene: 'auto',
  motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
const state = { ...defaults, volume: 0.65, queue: [], ...prefs.player };
// Keep custom venues and existing dance memories through the app rename.
if (state.club === 'Local 404') state.club = defaults.club;
phone?.setup();
const audio = phone?.audio || $('audio'),
  stage = $('stage'),
  bins = new Uint8Array(1024);
let songs = [],
  current = null,
  index = new Map(),
  ctx,
  ear,
  tab = 'library',
  limit = 60,
  seed,
  previous = [],
  started = false,
  listen = 0;
let sample = false,
  sampleTime = 0,
  updated = -1,
  busy,
  last = 0,
  scanTimer,
  first = true,
  reducedAt = 0;
const store = () => save('player', state);
const memory = prefs.stage || {};
const storage = {
  getItem: (key) => memory[key],
  setItem(k, v) {
    memory[k] = v;
    save('stage', memory);
  },
  removeItem(k) {
    delete memory[k];
    save('stage', memory);
  },
};
let studioUI;
const band = makeEnsemble(stage, Math.random, makeLetterPlay($('marquee'), stage), {
  storage,
  cheer: (i, style, id, energy, tempo) => studioUI?.cheer(id, style, tempo, energy),
});
const enable = audience(stage, band, () => !audio.paused || sample);
const original = band.cast.map((a) => ({ name: a.name, drive: a.drive }));
for (const node of document.querySelectorAll('[data-icon]')) icon(node, node.dataset.icon);
function names() {
  band.cast.forEach((a, i) => Object.assign(a, (state.people || original)[i]));
}
function reset() {
  const override = current?.id && state.settingsBySong?.[current.id];
  $('songScene').disabled = !current?.id;
  $('songScene').value = override || '';
  $('songName').textContent = current?.id ? current.title : 'Choose a song first';
  if (current) Object.assign(current, { scene: override || state.scene, seconds: current.duration });
  band.reset(current);
  names();
  band.render();
}
function paint(time) {
  if ((!audio.paused || sample) && !document.hidden && (!phone || tab === 'player')) {
    const ms = time - last;
    if (!last || ms >= 1000 / 30 - 1) {
      const dt = last ? Math.min(0.09, ms / 1000) : 1 / 30;
      last = time;
      if (sample) {
        sampleTime += dt;
        pulse(bins, sampleTime);
      } else if (phone) phone.spectrum(bins);
      else ear.getByteFrequencyData(bins);
      band.step(
        bins,
        ctx?.sampleRate || phone?.rate || 48000,
        dt,
        current,
        false,
        false,
        sample ? sampleTime : audio.currentTime,
      );
      stage.dataset.scene = band.mode;
      stage.dataset.cue = band.cue || '';
    }
    if (!state.motion || time - reducedAt >= 1200) {
      band.present((time - last) * 0.001);
      reducedAt = time;
    }
  }
  if (tab === 'moves') studioUI.frame(time, state.motion);
  requestAnimationFrame(paint);
}
function look() {
  $('club').textContent = state.club;
  document.documentElement.dataset.palette = state.palette;
  document.documentElement.classList.toggle('reduced', state.motion);
  $('venue').value = state.club;
  $('scene').value = state.scene;
  $('palette').value = state.palette;
  $('motion').checked = state.motion;
  audio.volume = state.volume;
  $('volume').value = state.volume;
  $('cast').replaceChildren();
  names();
  band.cast.forEach((a, i) => {
    const item = el('div', null, 'row'),
      label = el('label', original[i].name),
      name = el('input'),
      drive = el('input');
    name.value = a.name;
    name.maxLength = 16;
    name.onchange = () => {
      state.people ??= structuredClone(original);
      a.name = state.people[i].name = name.value = name.value.trim() || original[i].name;
      store();
      studioUI?.names();
    };
    label.append(name);
    Object.assign(drive, { type: 'range', min: 0.1, max: 1, step: 0.01, value: a.drive });
    drive.setAttribute('aria-label', original[i].name + ' energy');
    drive.oninput = () => {
      state.people ??= structuredClone(original);
      a.drive = state.people[i].drive = +drive.value;
      store();
    };
    item.append(label, drive);
    $('cast').append(item);
  });
  studioUI?.names();
  controls();
}
$('palette').onchange = (e) => {
  state.palette = e.target.value;
  look();
  store();
};
$('scene').onchange = (e) => {
  state.scene = e.target.value;
  if (!state.settingsBySong?.[current?.id]) reset();
  store();
};
$('songScene').onchange = (e) => {
  if (!current?.id) return;
  state.settingsBySong ??= {};
  if (e.target.value) state.settingsBySong[current.id] = e.target.value;
  else delete state.settingsBySong[current.id];
  reset();
  store();
};
$('motion').onchange = (e) => {
  state.motion = e.target.checked;
  look();
  store();
};
$('venue').onchange = (e) => {
  state.club = e.target.value.trim() || defaults.club;
  look();
  store();
};
$('defaults').onclick = () => {
  Object.assign(state, defaults);
  delete state.people;
  delete state.settingsBySong;
  look();
  reset();
  store();
};
function view(next) {
  tab = next;
  for (const node of document.querySelectorAll('.scroll>section')) node.hidden = node.id !== tab;
  for (const link of document.querySelectorAll('nav button')) {
    link.classList.toggle('chosen', link.dataset.tab === tab);
    if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  phone?.panel(next);
  if (tab === 'discover') discover(true);
  if (tab === 'queue') queue();
  if (tab === 'moves') studioUI.open();
  document.querySelector('.scroll').scrollTop = 0;
  if (!phone && matchMedia('(max-width:760px)').matches) document.querySelector('nav').scrollIntoView();
}
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => view(b.dataset.tab)));
$('settings').onclick = () => view(tab === 'custom' ? 'library' : 'custom');
$('queueButton').onclick = () => view(tab === 'queue' ? 'library' : 'queue');
function controls() {
  const playing = !audio.paused || sample;
  document.body.classList.toggle('playing', playing);
  icon($('play'), playing ? 'pause' : 'play');
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  $('status').textContent = sample
    ? 'Silent rehearsal'
    : !current
      ? 'Soundcheck'
      : playing
        ? 'Playing'
        : started
          ? 'Paused'
          : 'Ready';
  enable(playing);
  for (const key of ['shuffle', 'repeat']) pressed($(key), state[key]);
  pressed($('love'), current?.liked);
  for (const id of ['love', 'seek', 'previous', 'next']) $(id).disabled = !current?.id;
  $('queueButton').title = 'Play queue · ' + state.queue.length;
  phone?.update(current, playing, icon);
}
function choose(t, play = false, resume = 0, native = false) {
  if (!t) return;
  if (current?.id && current.id !== t.id) previous.push(current.id);
  sample = false;
  started = false;
  listen = 0;
  if (!native) audio.pause();
  current = t;
  state.id = t.id;
  state.position = resume;
  audio.src = 'audio/' + t.id;
  if (phone) phone.select(t.id, resume);
  else if (resume > 0 && resume < t.duration - 1) audio.currentTime = resume;
  if (play && phone) view('player');
  $('artist').textContent = t.artist;
  $('title').textContent = t.title;
  $('duration').textContent = fmt(t.duration);
  $('seek').max = t.duration;
  $('seek').value = resume;
  $('elapsed').textContent = fmt(resume);
  $('cover').src = $('record').firstElementChild.src = 'art/' + t.id;
  reset();
  controls();
  store();
  list();
  if (tab === 'moves') studioUI.open();
  if (tab === 'discover') discover(true);
  if (play) start();
}
async function start() {
  if (!current?.id) {
    if (songs.length) {
      choose(songs[0], true);
      return;
    }
    sample = true;
    current = { title: 'Soundcheck', genre: 'groove', bpm: 120 };
    reset();
    controls();
    return;
  }
  if (phone) return audio.play();
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    ear = ctx.createAnalyser();
    ear.fftSize = 2048;
    ear.smoothingTimeConstant = 0.38;
    ctx.createMediaElementSource(audio).connect(ear).connect(ctx.destination);
  }
  try {
    await ctx.resume();
    await audio.play();
  } catch (error) {
    if (error.name !== 'AbortError') toast('Cannot play this file. Try another track or rescan.');
  }
}
function toggle() {
  if (sample) {
    sample = false;
    controls();
  } else if (audio.paused) start();
  else audio.pause();
}
$('try').onclick = () => {
  if (phone) view('player');
  toggle();
};
$('play').onclick = toggle;
audio.onplay = () => {
  started = true;
  controls();
};
audio.onpause = () => {
  state.position = audio.currentTime;
  store();
  controls();
};
audio.onseeked = () => {
  last = 0;
  reset();
};
audio.ontimeupdate = () => {
  $('elapsed').textContent = fmt(audio.currentTime);
  $('seek').value = audio.currentTime;
  state.position = audio.currentTime;
  if (
    !audio.paused &&
    !listen &&
    current?.id &&
    audio.currentTime >= Math.min(current.duration / 2, 25)
  ) {
    listen = 1;
    current.plays++;
    api('rate', { id: current.id, action: 'play' });
  }
};
audio.onerror = () => {
  if (audio.hasAttribute('src')) toast('This file is missing or unsupported by your audio engine.');
};
function advance(end = false) {
  if (!songs.length) return;
  let t;
  if (end && state.repeat) t = current;
  while (!t && state.queue.length) t = index.get(state.queue.shift());
  if (!t && state.shuffle) {
    const pool = songs.filter((s) => s !== current && !s.passed);
    t = pool[Math.floor(Math.random() * pool.length)];
  }
  if (!t) t = songs[songs.indexOf(current) + 1] || (!end ? songs[0] : null);
  if (t) choose(t, true);
  else {
    state.position = 0;
    store();
    controls();
  }
  if (tab === 'queue') queue();
}
audio.onended = () => advance(true);
$('next').onclick = () => advance();
$('previous').onclick = () => {
  if (audio.currentTime > 4) audio.currentTime = 0;
  else {
    const t = index.get(previous.pop()) || songs[songs.indexOf(current) - 1] || songs.at(-1);
    choose(t, true);
    previous.pop();
  }
};
$('seek').oninput = (e) => (audio.currentTime = +e.target.value);
$('volume').oninput = (e) => {
  audio.muted = false;
  audio.volume = state.volume = +e.target.value;
  icon($('mute'), 'volume');
  store();
};
$('mute').onclick = () => {
  audio.muted = !audio.muted;
  icon($('mute'), audio.muted ? 'mute' : 'volume');
};
for (const k of ['repeat', 'shuffle'])
  $(k).onclick = () => {
    state[k] = !state[k];
    controls();
    store();
  };
document.onkeydown = (e) => {
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    toggle();
  }
};
async function rate(t, action) {
  await api('rate', { id: t.id, action });
  if (action === 'pass' || action === 'like') t.passed = 0;
  if (action !== 'undo') t.liked = action === 'like' ? 1 : 0;
  t.passed = action === 'pass' ? 1 : 0;
  controls();
  list();
  if (tab === 'discover') discover();
}
$('love').onclick = () => current?.id && rate(current, current.liked ? 'unlike' : 'like');
function enqueue(t) {
  state.queue.push(t.id);
  store();
  controls();
  toast('Queued · ' + t.title);
  if (tab === 'discover') discover();
}
function songRow(t, reason = '', remove = null) {
  const row = el('div', null, 'song' + (t.id === current?.id ? ' live' : ''));
  const main = button('', () => choose(t, true), 'track');
  const img = el('img');
  img.alt = '';
  img.loading = 'lazy';
  img.src = 'art/' + t.id;
  const info = el('span', null, 'info');
  info.append(el('b', (t.liked ? '♥ ' : '') + t.title), el('small', t.artist + ' · ' + t.album));
  const meta = el('span', null, 'kind'),
    dot = el('i', null, 'dot');
  dot.style.background = colors[t.sound] || '#afab99';
  meta.append(
    dot,
    reason || [t.sound || t.genre, t.bpm ? '~' + t.bpm + ' BPM' : ''].filter(Boolean).join(' · '),
  );
  info.append(meta);
  main.append(img, info);
  main.title = 'Play ' + t.title;
  row.append(main, el('time', fmt(t.duration)));
  function action(name, title, fn) {
    const b = button('', fn);
    icon(b, name);
    b.title = title;
    b.setAttribute('aria-label', title + ' · ' + t.title);
    row.append(b);
  }
  if (tab !== 'queue') action('plus', 'Add to queue', () => enqueue(t));
  if (remove) action('close', tab === 'queue' ? 'Remove from queue' : 'Dismiss pick', remove);
  if (t.passed && tab === 'library') row.append(button('Restore', () => rate(t, 'undo')));
  return row;
}
function list() {
  const q = $('find').value.trim().toLowerCase(),
    f = $('filter').value;
  const visible = songs.filter(
    (t) =>
      [t.artist, t.title, t.album, t.genre, t.sound].join(' ').toLowerCase().includes(q) &&
      (!f ||
        (f === 'liked' && t.liked) ||
        (f === 'passed' && t.passed) ||
        f === 'genre:' + t.genre ||
        f === 'sound:' + t.sound),
  );
  $('tracks').replaceChildren(...visible.slice(0, limit).map((t) => songRow(t)));
  $('empty').hidden = !!songs.length || busy;
  $('more').hidden = visible.length <= limit;
  $('stats').textContent =
    (q || f ? visible.length + ' of ' : '') +
    songs.length +
    ' tracks · ' +
    new Set(songs.map((t) => t.artist)).size +
    ' artists' +
    (busy ? ' · Indexing…' : '');
  if (!visible.length && songs.length) $('tracks').append(el('p', 'No matches. Try a different filter.'));
}
$('find').oninput = $('filter').onchange = () => {
  limit = 60;
  list();
};
$('more').onclick = () => {
  limit += 60;
  list();
};
function queue() {
  $('upnext').replaceChildren(
    ...state.queue.map((id, i) =>
      !index.has(id)
        ? el('p', 'Checking availability…')
        : songRow(index.get(id), '', () => {
            state.queue.splice(i, 1);
            store();
            controls();
            queue();
          }),
    ),
  );
  $('clear').disabled = !state.queue.length;
  if (!state.queue.length) $('upnext').append(el('p', 'Use + beside a track to add it here.'));
}
$('clear').onclick = () => {
  state.queue = [];
  store();
  queue();
  controls();
};
let wild = false,
  undo,
  serial = 0;
const map = soundMap((id) => {
  seed = id;
  discover();
});
async function discover(fresh = false) {
  const request = ++serial;
  if (fresh || !index.has(seed)) seed = current?.id || songs[0]?.id;
  $('seed').replaceChildren();
  songs.forEach((t) => option($('seed'), t.title + ' · ' + t.artist, t.id));
  $('seed').value = seed || '';
  $('playSeed').disabled = !seed;
  map(songs, seed);
  const picks = await api('picks', { seed, exclude: state.queue, surprise: wild });
  if (request !== serial) return;
  $('choices').replaceChildren();
  for (const p of picks) {
    const t = index.get(p.id);
    if (t)
      $('choices').append(
        songRow(t, p.why, async () => {
          undo = t.id;
          await rate(t, 'pass');
          $('undo').hidden = false;
          toast('Removed from picks. Still in your library.');
        }),
      );
  }
  if (!picks.length)
    $('choices').append(
      el('p', 'No more eligible picks. Add music or restore dismissed tracks in Library.'),
    );
}
$('undo').onclick = () => {
  if (index.has(undo)) rate(index.get(undo), 'undo');
  $('undo').hidden = true;
};
$('seed').onchange = (e) => {
  seed = +e.target.value;
  discover();
};
$('playSeed').onclick = () => choose(index.get(seed), true);
$('wild').onclick = () => {
  wild = !wild;
  $('wild').textContent = wild ? 'Show similar' : 'Surprise me';
  discover();
};

async function refresh() {
  clearTimeout(scanTimer);
  const result = await api('songs');
  const status = result.status;
  busy = status.busy;
  updated = status.revision;
  songs = result.songs.map((t) => (current?.id === t.id ? Object.assign(current, t) : t));
  index = new Map(songs.map((t) => [t.id, t]));
  if (!busy) state.queue = state.queue.filter((id) => index.has(id));
  const f = $('filter'),
    old = f.value;
  f.replaceChildren();
  option(f, 'All tracks', '');
  option(f, 'Liked', 'liked');
  option(f, 'Dismissed', 'passed');
  for (const field of ['sound', 'genre']) {
    const group = el('optgroup');
    group.label = field === 'sound' ? 'By sound' : 'By genre';
    for (const name of [...new Set(songs.map((t) => t[field]).filter(Boolean))].sort())
      group.append(new Option(name, field + ':' + name));
    f.append(group);
  }
  f.value = old;
  if (f.selectedIndex < 0) f.selectedIndex = 0;
  if (!busy && current?.id && !index.has(current.id)) {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    current = null;
    state.id = null;
    $('title').textContent = 'Meet the band';
    $('artist').textContent = state.club;
    $('cover').src = $('record').firstElementChild.src = 'sleeve.svg';
    reset();
    controls();
  }
  if (!current?.id && songs.length)
    choose(index.get(state.id) || songs[0], false, first && index.has(state.id) ? state.position : 0);
  else list();
  first = false;
  if (tab === 'discover') discover();
  if (tab === 'queue' && !busy) queue();
  $('add').disabled = $('rescan').disabled = !!busy;
  if (phone) $('folders').disabled = !!busy;
  if (busy) scanTimer = setTimeout(poll, 900);
  else if (status.error || status.skipped || status.missing)
    toast(status.error || status.skipped + ' skipped · ' + status.missing + ' unavailable locations');
}
async function poll() {
  const status = await api('status');
  if (!status.busy || updated !== status.revision) await refresh();
  else scanTimer = setTimeout(poll, 1000);
}
$('add').onclick = $('firstAdd').onclick = async (event) => {
  if (!boot.picker) {
    toast('Start Tiny Dancer with a music folder on the command line.');
    return;
  }
  await api(phone && event.currentTarget.id !== 'add' ? 'folder' : 'open', {});
  await refresh();
};
$('rescan').onclick = async () => {
  await api('scan', {});
  await refresh();
};
if (phone) $('folders').onclick = $('firstAdd').onclick;
studioUI = studio(boot, band, () => current, view);
if (phone) view('player');
look();
reset();
await refresh();
phone?.connect((id, seconds, queueIds) => {
  if (!index.has(id)) return false;
  if (queueIds) state.queue = queueIds;
  choose(index.get(id), false, seconds, true);
  if (tab === 'queue') queue();
  return true;
});
requestAnimationFrame(paint);
