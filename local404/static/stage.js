// Local 404 · original canvas performance, MIT. See docs/CHOREOGRAPHY.md.
function makeSoloEar() {
  let score = 0,
    roll = 0,
    rest = 0,
    prior = 0,
    age = 0,
    at = -1,
    pitch = 0,
    motion = 0,
    activity = 0,
    fill = 0,
    kind = '',
    held = 0;
  const { min, max, round, abs, exp } = Math;
  let center = 0,
    sticks = 0,
    lastStick = -1,
    weight = 0,
    bottom = 0,
    treble = 0,
    impact = -1,
    candidate = 0,
    guitarAfter = 0;
  function listen(x, rate, dt) {
    age += dt;
    const bin = rate / (x.length * 2),
      hi = min(x.length - 2, round(7400 / bin));
    let body = 0,
      notes = 0,
      top = 0,
      where = 0,
      total = 0,
      air = 0,
      broad = 0,
      low = 0;
    for (let i = 2; i < hi; i++) {
      const v = x[i],
        hz = i * bin;
      if (hz < 180) low = max(low, v);
      if (hz >= 195 && hz < 1250) {
        body += v;
        notes++;
        if (v > top) {
          top = v;
          where = i;
        }
      }
      if (hz > 2400) {
        air += v;
        if (v > 135) broad++;
      }
      total += v;
    }
    const n = max(1, hi - round(2400 / bin)),
      mean = total / (hi - 2);
    air /= n;
    // Look for a moving, sustained midrange peak with several related overtones.
    let partials = 0,
      contrast = 0;
    if (where > 3 && top > 147 && top > mean + 38) {
      for (let h = 1; h <= 6 && where * h + 4 < hi; h++) {
        const i = where * h,
          peak = max(x[i - 1], x[i], x[i + 1]),
          side = 0.5 * (x[i - 4] + x[i + 4]);
        if (peak > max(112, top - 78) && peak - side > 23) {
          partials++;
          contrast += peak - side;
        }
      }
    }
    // A kick with a sharp top, or a snare rising over a bass bed. Require repeated
    // attacks with space between them. A held chord or a loud bass note is insufficient.
    const end = min(hi, max(3, round(165 / bin)));
    let kick = 0;
    for (let i = 2; i < end; i++) kick += x[i];
    kick /= end - 2;
    const thump = kick - bottom,
      snap = air - treble;
    const strike =
      age > dt &&
      age - impact > 0.205 &&
      ((kick > 153 && air > 69 && kick - air > 25 && thump > 9 && snap > 1.5) ||
        (snap > 11 && air > 79 && kick > 142 && top - mean > 27));
    bottom = kick;
    treble = air;
    weight *= exp(-dt / 2.85);
    if (strike) {
      impact = age;
      weight = min(5, weight + 1);
    }
    const tonal = partials >= 3 && contrast > 103 && top >= low - 25;
    if (tonal) {
      if (pitch && abs(where - pitch) > 1) motion = 1;
      pitch = where;
    }
    motion *= exp(-dt * 0.8);
    const strength = 0.62 * mean + 0.25 * air + 0.13 * low;
    const jump = strength - prior;
    prior = strength;
    const onset = jump > 16 && strength > 68 && broad / n > 0.17 && age - at > 0.084;
    if (onset) {
      activity = min(8, activity + 1);
      at = age;
      fill = 1;
    }
    fill *= exp(-dt * 9);
    activity *= exp(-dt * 1.12);
    score += ((tonal ? 1 : 0) - score) * (1 - exp(-dt * 2.65));
    roll += ((broad / n > 0.14 && air > 90 ? 1 : 0) - roll) * (1 - exp(-dt * 2.6));
    // A drum break can be all skin and very little cymbal. Listen for a
    // cluster of separate low impacts with sharp, unpitched middle transients.
    // The gap and leaky count reject a lone kick and a normal backbeat.
    body /= max(1, notes);
    const snapHead = body - center;
    center = body;
    const skin =
      age > dt &&
      age - lastStick > 0.115 &&
      score < 0.22 &&
      kick > 113 &&
      kick - body > 27 &&
      body > 44 &&
      body < 136 &&
      top < 194 &&
      snapHead > 13 &&
      (thump > 7 || snap > 5) &&
      (thump > 2 || snap > 12);
    sticks *= exp(-dt * 0.93);
    if (skin) {
      sticks = min(5, sticks + 1);
      lastStick = age;
    }
    const burst = sticks > 2.86 && score < 0.22;
    const drums = (activity > 2.75 && roll > 0.2 && score < 0.24) || burst;
    const guitar = score > 0.57 && motion > 0.2 && activity < 3.1;
    candidate = guitar ? min(0.65, candidate + dt) : max(0, candidate - dt * 1.5);
    const next = drums ? 'drums' : candidate >= 0.35 && age >= guitarAfter ? 'solo' : '';
    if (kind) {
      held += dt;
      const keep = kind === 'solo' ? score > 0.385 && motion > 0.095 : activity > 1.85 && roll > 0.09;
      rest = keep ? 0 : rest + dt;
      // Hold a lead through a breath, then leave a clean gap before another entrance.
      const lead = kind === 'solo';
      if ((lead ? held > 8 && rest > 4.2 : held > 5 && rest > 2.15) || (strength < 14 && rest > 1.48)) {
        if (lead) guitarAfter = age + 5;
        kind = '';
        rest = 0;
        held = 0;
        candidate = 0;
      }
    } else if (next && age > 1.1) {
      kind = next;
      held = 0;
      rest = 0;
    }
    return {
      kind,
      fill,
      held,
      weight,
      strike: strike || (skin && burst),
      rollCue: drums,
      leadTone: score > 0.39 && motion > 0.1,
    };
  }
  return listen;
}

// Lightweight estimates. No pretrained weights or private recording features.
function afternoonFor(t) {
  if (!t) return false;
  if (t.scene && t.scene !== 'auto') return t.scene === 'park';
  return (
    /piano|nocturne|pianist|comptine|ludovico einaudi|yann tiersen/i.test(
      [t.title, t.artist, t.genre].join(' '),
    ) &&
    !/rock|metal|punk/i.test(t.genre || '') &&
    (t.energy ?? 0) < 0.65
  );
}
function makeVoiceEar(keys = false) {
  let tail = 0,
    level = 0,
    last = 0;
  return (data, rate, dt) => {
    const bin = (f) => Math.max(1, Math.min(data.length - 1, Math.round((f * 2 * data.length) / rate)));
    const mean = (a, b) => {
      let x = 0;
      for (let k = bin(a); k < bin(b); k++) x += data[k];
      return x / Math.max(1, bin(b) - bin(a));
    };
    const middle = mean(220, 2200),
      treble = mean(3500, 7200),
      low = mean(60, 180);
    let peaks = 0;
    for (let k = bin(250); k < bin(2900); k++)
      if (data[k] > middle + 15 && data[k] >= data[k - 1] && data[k] > data[k + 1]) peaks++;
    const rise = middle - last;
    last = middle;
    tail = Math.max(tail * Math.exp(-dt * 2), rise > 7 ? 1 : 0);
    const score = keys
      ? peaks >= 6 && middle > 88 && middle > treble + 26 && tail > 0.1
      : peaks >= 3 && middle > 95 && middle > treble + 19 && middle > low - 53;
    level += (Number(score) - level) * (1 - Math.exp(-dt * 6));
    return level;
  };
}

export function makeEnsemble(canvas, random = Math.random, letters = null, options = {}) {
  const feedbackID = () => (options.storage ? 'local404' : '');
  const localStorage = options.storage,
    sessionStorage = options.storage,
    memoryOn = !!options.storage;
  let rehearsal = null,
    rehearsalAt = 0,
    deadpan = false,
    shrug = 0,
    punchIn = 0;
  function cueShow(dt, now) {
    const spans = track?.sections;
    if (!spans?.length || !Number.isFinite(now) || park || hipHop) return;
    const next = spans.find(([, end]) => now < end);
    const ahead = next ? next[0] - now : Infinity;
    if (ahead > 0 && ahead < 1.15 && active) {
      breath = max(breath, 0.64 * (1 - ahead / 1.15));
      focus = deadpan ? 3 : 1;
    }
    if (!deadpan) return;
    const back = active && ahead <= 0 && energy > 0.12;
    shrug = approach(shrug, active && ahead > 0 ? 1 : 0, dt, back ? 18 : 6);
    punchIn = approach(punchIn, back ? 1 : 0, dt, back ? 16 : 4);
    if (back && scene?.act === 'solo') {
      lamp = max(lamp, 0.91 * punchIn);
      drive = max(drive, 0.88 * punchIn);
      kit.beam = max(kit.beam, 0.6 * punchIn);
      joy = max(joy, 0.66 * punchIn);
    } else if (shrug > 0.15) lamp *= 1 - 0.7 * shrug;
  }
  function perform(steps, who = -1) {
    rehearsal = steps?.length ? { steps, who } : null;
    rehearsalAt = phase / TAU;
    for (const a of cast) a.routine = null;
  }
  function recipeAt(i) {
    if (!rehearsal || !(rehearsal.who === -1 || rehearsal.who === i)) return;
    const ids = rehearsal.steps;
    return ids[Math.floor(Math.max(0, phase / TAU - rehearsalAt) / 4) % ids.length];
  }
  let listen = makeSoloEar(),
    phrase = {};
  const ctx = canvas.getContext('2d'),
    TAU = 2 * Math.PI,
    ground = 44,
    count = 100;
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const mix = (x, y, t) => x + (y - x) * t;
  const approach = (a, b, dt, k) => mix(a, b, 1 - Math.exp(-dt * k));
  function smooth(v) {
    v = clamp(v);
    return v * v * (3 - 2 * v);
  }
  const { sin, cos, abs, max, min } = Math;
  const bars = new Float32Array(count),
    raw = new Float32Array(count);
  const depthRows = 6,
    trail = new Float32Array(count * depthRows);
  let trailTop = 0;
  const power = [0, 0, 0],
    levels = [0, 0, 0];
  const homes = [100, 161, 236, 298, 361];
  // Different responses to the same passage: reserve, enthusiasm, affinity, stamina.
  const cast = [
    { role: 'bob', size: 0.97, drive: 0.6, warmth: 0.91, endurance: 0.67 },
    { role: 'quiff', size: 1.08, drive: 0.83, warmth: 0.74, endurance: 0.87 },
    { role: 'skirt', size: 0.99, drive: 0.78, warmth: 0.85, endurance: 0.74 },
    { role: 'curls', size: 1.04, drive: 0.96, warmth: 0.64, endurance: 0.96 },
    { role: 'cap', size: 0.86, drive: 0.86, warmth: 0.28, endurance: 0.94 },
  ];
  let elapsed,
    phase,
    tempo,
    pulse,
    beatAt,
    confidence,
    lastAttack,
    threshold,
    energy,
    flux,
    quiet,
    mode,
    wish,
    hold,
    hard,
    soft,
    track,
    rockBias,
    slowBias,
    visible,
    prank,
    curious,
    intervals,
    active;
  let bins = [],
    binKey = '';
  const pairs = [
    { a: 0, b: 1, cx: 132 },
    { a: 2, b: 3, cx: 269 },
  ];
  // Keep social memory on this stage alone. A change of record clears the choreography.
  const identities = [
    ['Bea', 'clap', 0.87],
    ['Sol', 'glide', 0.18],
    ['June', 'turn', 0.69],
    ['Otis', 'solo', 0.93],
    ['Spark', 'hat', 0.77],
  ];
  const pulseWindow = (v, a, b, r = 0.25) => smooth((v - a) / r) * smooth((b - v) / r);
  let scene = null,
    spot = -1,
    choice = null,
    nextAct = 0,
    lastLead = -1,
    caperCount = 0;
  // Everything here lives inside this instance of the player. Pick a
  // different opener on replay even when a single track repeats in place.
  const takes = new Map();
  let hipHop = false,
    opening = 0,
    breeze = 0,
    firstLead = -1;
  // Learn combinations, never audio. The feature weights are per character and style.
  // No identifiers, play history or new network calls. Tab memory follows the player.
  const moves = {
    flamenco: [3, 0, 2],
    salsa: [2, 1, 2],
    reggae: [1, 2, 1],
    swing: [2, 3, 1],
    blues: [1, 3, 0],
    disco: [0, 4, 2],
    street: [2, 2, 1],
    rock: [3, 4, 0],
    groove: [0, 1, 0],
  };
  function danceStyle(t) {
    const clean = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const g = clean(t?.genre),
      ar = clean(t?.artist),
      title = clean(t?.title);
    if (hipHop) return 'street';
    if (
      /\b(flamenco|spanish guitar|guitarra espanola)\b/.test(g + ' ' + title) ||
      /^(paco de lucia|ottmar liebert|jesse cook|rodrigo y gabriela)$/.test(ar)
    )
      return 'flamenco';
    if (
      /\b(salsa|son cubano|mambo|guajira|rumba|cumbia)\b/.test(g) ||
      /^(celia cruz|compay segundo|buena vista social club)$/.test(ar)
    )
      return 'salsa';
    if (/\b(reggae|ska|dub|rocksteady)\b/.test(g) || /^bob marley\b/.test(ar)) return 'reggae';
    if (/\b(swing|jazz|bebop|big band)\b/.test(g)) return 'swing';
    if (/\bblues\b/.test(g)) return 'blues';
    if (/\b(house|disco|edm|funk|techno|dance|electronica)\b/.test(g)) return 'disco';
    return rockBias ? 'rock' : 'groove';
  }
  let lesson = 'groove',
    boat = false,
    book = {},
    learnKey = '',
    vault = null;
  function lessons() {
    const key = typeof feedbackID === 'function' && feedbackID();
    const name = key ? key + '.dance.1' : '',
      where = name ? (memoryOn ? 'desk' : 'tab') : '';
    if (learnKey === name && vault === where) return;
    book = {};
    learnKey = name;
    vault = where;
    if (!name) return;
    try {
      const raw = (where === 'desk' ? localStorage : sessionStorage).getItem(name);
      if (!raw || raw.length > 18000) return;
      for (const [k, row] of Object.entries(JSON.parse(raw))) {
        if (
          /^[0-4]:[a-z]+$/.test(k) &&
          Object.hasOwn(moves, k.slice(2)) &&
          Array.isArray(row) &&
          row.length === 60 &&
          row.every((n) => Number.isInteger(n) && n >= 0 && n <= 12)
        )
          book[k] = row;
      }
    } catch {}
  }
  function clearLearning() {
    forgetCues();
    beginArc(track);
    try {
      if (learnKey) {
        localStorage.removeItem(learnKey);
        sessionStorage.removeItem(learnKey);
      }
    } catch {}
    book = {};
    learnKey = '';
    vault = null;
    beginPhrase(true);
  }
  const compose = (feet, hands, swing) => feet + 4 * hands + 20 * swing;
  const unpack = (n) => [n % 4, Math.floor(n / 4) % 5, Math.floor(n / 20)];
  function weights(i) {
    return (book[i + ':' + lesson] ??= Array(60).fill(0));
  }
  function improvise(i, bar) {
    const actor = cast[i],
      scores = weights(i);
    const any = (n) => Math.min(n - 1, Math.floor(random() * n));
    let recipe,
      source = 'try';
    // Echo a peer's successful move occasionally. Keep their own timing.
    if (actor.lesson != null) {
      recipe = actor.lesson;
      actor.lesson = null;
      source = 'echo';
    } else {
      const total = scores.reduce((a, n) => a + n, 0);
      // Vary less where cheers agree. Leave room for discoveries even after a winning streak.
      const agreement = total ? max(...scores) / (total + 2) : 0;
      const recall = clamp(
        0.33 + 0.47 * agreement + 0.062 * actor.ease - 0.13 * pocket.error,
        0.26,
        0.84,
      );
      if (total && random() < recall) {
        let draw = random() * total;
        recipe = scores.findIndex((n) => (draw -= n) < 0);
        source = 'encore';
      } else {
        const seed =
          total && random() < 0.6 ? unpack(scores.indexOf(max(...scores))) : [...moves[lesson]];
        const part = any(3);
        seed[part] = (seed[part] + 1 + any([3, 4, 2][part])) % [4, 5, 3][part];
        // Decide whether to keep the footwork, timing or arm style that won the listener over.
        if (total) {
          const column = (part + 1 + (i % 2)) % 3;
          const preference = Array([4, 5, 3][column]).fill(0);
          scores.forEach((n, id) => {
            if (n) preference[unpack(id)[column]] += n;
          });
          if (random() < 0.45 + 0.36 * agreement) seed[column] = preference.indexOf(max(...preference));
        }
        if (pocket.lead > 0.58 && part !== 2 && i !== 1) seed[2] = 0;
        if (random() < 0.35) seed[1] = (seed[1] + i + 1) % 5;
        recipe = compose(...seed);
        if (recipe === actor.routine?.id) recipe = (recipe + 4) % 60;
      }
    }
    const request = recipeAt(i) ?? options.pick?.(i, lesson, energy, tempo);
    if (Number.isInteger(request) && request >= 0 && request < 60) {
      recipe = request;
      source = 'studio';
    }
    const [feet, hands, timing] = unpack(recipe);
    actor.routine = {
      id: recipe,
      feet,
      hands,
      timing,
      source,
      start: bar,
      span: 8,
      teacher: source === 'echo' ? actor.imitation : null,
    };
    actor.imitation = null;
  }
  function applaud(i) {
    const actor = cast[i],
      r = actor.routine;
    if (!r || !actor.showing || park || r.cheered) return;
    r.cheered = true;
    options.cheer?.(i, lesson, r.id, energy, tempo);
    const row = weights(i);
    row[r.id] = min(12, row[r.id] + 1);
    const j = actor.friend >= 0 ? actor.friend : invite(i);
    const student = cast[j];
    if (student && student !== actor) {
      student.lesson = r.id;
      student.imitation = i;
      bond(i, j, 0.16);
    }
    if (r.source === 'echo' && r.teacher != null) {
      bond(i, r.teacher, 0.34);
      cast[r.teacher].teacherWins++;
    }
    if (learnKey)
      try {
        (vault === 'desk' ? localStorage : sessionStorage).setItem(learnKey, JSON.stringify(book));
      } catch {}
  }
  function variation(a, i, f, t, run, blend) {
    a.showing = false;
    const picked = recipeAt(i);
    if (picked !== undefined && a.routine?.id !== picked) improvise(i, Math.floor(phase / TAU));
    const r = a.routine;
    if (!r || park || !active || scene?.i === i || (prank && i === 4) || a.rest) return null;
    const u = phase / TAU - r.start,
      w =
        (picked !== undefined ? 1 : pulseWindow(u, 0, r.span, 0.65) * f) *
        (1 - t) *
        (1 - run) *
        (1 - blend) *
        (1 - a.watch);
    if (w < 0.01) return null;
    a.showing = w > 0.33;
    // Sol anticipates every second backbeat and has to catch up.
    const p =
      phase +
      (r.timing === 1 ? Math.PI : r.timing === 2 ? 0.56 * sin(phase) : 0) +
      (i === 1 ? 0.91 * cos(phase * 0.25) : 0.08 * i);
    const rock = sin(p * 0.5),
      hit = (1 - cos(p)) * 0.5;
    const dx = rock * [1.9, 2.4, 1.2, 0.8][r.feet],
      down = hit * [0.9, 1.65, 1.4, 0.42][r.feet];
    return { w, p, rock, hit, dx, down, r };
  }
  function boatRide() {
    if (!boat || visible < 0.02) return;
    const u = (elapsed % 41) / 41;
    const swell = (x) => 39 + 2.65 * sin(x * 0.063 - elapsed * 1.54) + 1.08 * cos(x * 0.104 + elapsed);
    ctx.save();
    for (let j = 0; j < 2; j++) {
      ctx.globalAlpha = (0.43 - j * 0.21) * visible;
      ctx.strokeStyle = j ? '#f2db98' : '#abdcca';
      for (let x = 4; x < 446; x += 3)
        line(x, swell(x + j * 13) + j * 3, x + 3, swell(x + 3 + j * 13) + j * 3, 0.68);
    }
    const x = -15 + 480 * u;
    ctx.globalAlpha = visible;
    ctx.translate(x, swell(x));
    ctx.rotate(Math.atan2(swell(x + 4) - swell(x - 4), 8));
    function fold(c, ...v) {
      ctx.beginPath();
      ctx.moveTo(v[0], v[1]);
      for (let k = 2; k < v.length; k += 2) ctx.lineTo(v[k], v[k + 1]);
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.fill();
    }
    fold('#ffefc4', -9, -3, 1, -11, 7, -2);
    fold('#bd995c', 1, -11, 1, -2, 7, -2);
    fold('#efbc67', -11, -6, 7, 0, -6, 0);
    fold('#fff3cb', 11, -6, 6, 0, -5, 0);
    ctx.restore();
  }

  function newTake(t) {
    hipHop = false;
    opening = 0;
    breeze = 0;
    firstLead = -1;
    if (!t) {
      takes.clear();
      return;
    }
    const artist = String(t.artist || t.album_artist || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    hipHop =
      /\b(?:hip[\s\u2010-\u2015-]*hop|rap|boom[\s-]*bap|breakdance)\b/i.test(t.genre || '') ||
      [
        'rundmc',
        'beastieboys',
        'atribecalledquest',
        'delasoul',
        'publicenemy',
        'missyelliott',
        'outkast',
      ].includes(artist);
    const key = t.file ?? t.id ?? t;
    const memory = takes.get(key),
      options = park ? 3 : 5;
    const left = memory?.left.length ? memory.left : Array.from({ length: options }, (_, i) => i);
    const choices = left.filter((k) => k !== memory?.last);
    const n = choices[Math.floor(random() * choices.length)];
    opening = n;
    takes.delete(key);
    takes.set(key, { last: n, left: left.filter((k) => k !== n) });
    if (takes.size > 128) takes.delete(takes.keys().next().value);
    firstLead = [4, 2, 0, 3, 1][n];
    breeze = (random() - 0.5) * 13;
  }
  const verses = ['lock', 'oops', 'wave', 'run', 'freeze'];
  function streetAct(i, asked) {
    // One person leads, the others mark time. Return to the pocket between turns.
    const act = verses[i];
    scene = { i, act, at: i === 4 ? 3 : i ^ 1, asked, length: 8, u: 0, street: true, anchor: cast[i].x };
    lastLead = i;
    cast[i].turns++;
    cast[i].rest = 0;
    cast[i].tired *= 0.6;
  }
  function streetBeat(dt, onBeat, rate) {
    if (scene) {
      scene.u += dt * clamp(rate / 60, 1.05, 2.5);
      if (scene.u >= scene.length) {
        scene = null;
        nextAct = elapsed + 2.6 + random() * 4.2;
      }
    }
    if (!scene && onBeat && (choice || elapsed >= nextAct)) {
      let i = choice?.i ?? firstLead;
      if (i < 0) {
        const scores = cast.map(
          (a, j) =>
            random() + a.spark * 0.22 - a.turns * 0.51 - (a.rest ? 0.8 : 0) - (j === lastLead ? 3 : 0),
        );
        i = scores.indexOf(max(...scores));
      }
      streetAct(i, !!choice);
      choice = null;
      firstLead = -1;
    }
    if (!scene) return;
    const lead = scene.i,
      w = pulseWindow(scene.u, 0, 8, 0.64);
    for (const [i, a] of cast.entries()) {
      if (i === lead) {
        a.take = w;
        a.expression = scene.act;
      } else {
        a.watch = w * 0.74;
        a.expression = 'answering';
      }
    }
  }
  // Poses use local stage coordinates. The shared phase comes from the live EQ.
  // Small timing offsets vary the bounce. One dancer can never find the one.
  function streetPose(d) {
    const { a, i, t, turn } = d,
      clown = i === 1;
    if (park || !visible || t > 0.02 || (!hipHop && (!clown || mode === 'slow' || soft > 0.08 || scene)))
      return null;
    const b = phase / TAU,
      delay = clown ? 0.71 + 0.16 * sin(b * 0.81) : i * 0.022;
    const beat = b - delay,
      half = sin(beat * Math.PI),
      hit = 0.5 + 0.5 * cos(beat * TAU);
    const lead = scene?.street && scene.i === i;
    const u = lead ? scene.u : 0;
    const show = lead ? pulseWindow(u, 0, 8, 0.62) : 0;
    const theme = lead ? scene.act : ['lock', 'wave', 'run', 'lock', 'run'][opening];
    const intro = hipHop && !scene && !a.turns ? pulseWindow(b, 0.1, 5.5, 0.6) : 0;
    // A brief, accidental encore during an ordinary groove. Leave duets alone.
    const go = hipHop ? 1 : pulseWindow((b + opening * 4) % 28, 9, 15, 0.68);
    if (!go) return null;
    const cut = prank ? 1 - pulseWindow(prank.t, 0, 6.6, 0.32) : 1;
    const weight = visible * go * cut * (a.rest && !lead ? 0.55 : 1);
    if (weight < 0.001) return null;
    const bend = hit * (1.92 + 1.25 * a.spark) + 0.47 * pulse;
    const sway = sin(beat * Math.PI - 0.75),
      near = cos(Math.PI * beat);
    const power = max(show, 0.73 * intro);
    const body = {
      weight,
      hip: sway * 1.8,
      down: bend,
      lean: 1.9 * sway,
      nod: 0.06 + 0.31 * hit,
      drop: 0,
      angle: 0,
      tip: 0,
      feet: [],
      arms: [],
    };
    const bar = (beat + 8) % 8;
    const stop = hipHop && !lead ? pulseWindow(bar, 4.93, 7.63, 0.36) : 0;
    const freeze = lead && theme === 'freeze' ? excursion(u, 1.69, 3.04, 5.48, 6.93) : 0;
    const rock = theme === 'run' ? power : 0;
    const pop = theme === 'lock' ? power : 0;
    const ripple = theme === 'wave' ? power : 0;
    const wrong = clown ? max(0.78, show) : 0;
    const stumble = clown
      ? lead
        ? pulseWindow(u, 2.3, 4.86, 0.72)
        : pulseWindow(bar, 3.7, 5.63, 0.57)
      : 0;
    const finish = clown
      ? lead
        ? pulseWindow(u, 5.38, 7.76, 0.36)
        : pulseWindow(bar, 6.09, 7.9, 0.3)
      : 0;
    const pointed = pop * smooth((sin(beat * Math.PI * 2 - 0.9) + 0.32) * 2.1);
    const twist = clown ? sin(beat * 2.36) : 0;
    body.hip += -rock * turn * 1.22 + wrong * twist * 1.17 + stumble * 1.83;
    body.lean += rock * turn * 2.7 + 2.75 * pointed * near + wrong * twist * 1.5 - stumble * 6.7;
    body.down += rock * (1 - hit) * 1.25 + wrong * (1 - hit) * 0.8 + 2.4 * stumble;
    body.drop = 0.85 * hit + stumble * 1.82;
    body.nod += wrong * twist * 0.39 - 0.5 * finish;
    if (stop && !clown) {
      body.hip = mix(body.hip, -turn * 1.95, stop);
      body.lean = mix(body.lean, turn * 3.4, stop);
      body.down = mix(body.down, 2.78 + 0.28 * hit, stop);
      body.nod = mix(body.nod, -0.17, stop);
    }
    if (freeze) {
      // Pip folds through a crouch, plants a palm, then kicks up into a side freeze.
      const base = smooth(freeze / 0.55),
        up = smooth((freeze - 0.38) / 0.62);
      body.hip = mix(body.hip, 1.4 * turn, base) - 3.13 * turn * up;
      body.down = mix(body.down, 8.6, base) - 14.31 * up;
      body.lean = mix(body.lean, 2.4 * turn, base) + 2.83 * turn * up;
      body.drop = mix(body.drop, 4.4, base) + 13.48 * up;
      body.nod = mix(body.nod, -1.33, up);
      body.angle = up;
      body.tip = base;
    }
    for (const side of [-1, 1]) {
      const swing = side * half,
        step = max(0, swing);
      let x = side * 7.18,
        y = -0.8 - step * 2.74;
      let k = side * (4.67 + bend * 0.91) + turn * 1.26,
        h = -8 + hit * 2.12;
      const running = max(0, side * near);
      x = mix(x, turn * (side * half * 6.4 - 1.6), rock);
      y = mix(y, -0.9 - running * 8.27, rock);
      k = mix(k, turn * (1.84 + 6.25 * running + side * half * 3.19), rock);
      h = mix(h, -7.6 - 7.85 * running, rock);
      if (stop && !clown) {
        x = mix(x, side * 8.28, stop);
        y = mix(y, -0.8, stop);
      }
      if (clown) {
        const trip = stumble * (side < 0 ? 1 : 0);
        if (side > 0) {
          // Sol catches his weight on the trailing foot with the knee turned in.
          x = mix(x, 5.2, stumble);
          y = mix(y, -0.8, stumble);
          k = mix(k, -1, stumble);
          h = mix(h, -5.7, stumble);
        }
        x = mix(x, side * 2.84 + 3.92 * twist, wrong * (1 - stumble));
        x = mix(x, -8.35 + 2.3 * sin(beat * TAU), trip);
        y = mix(y, -4.18, trip);
        k = mix(k, -4.95, trip);
        h = mix(h, -8.5, trip);
        x = mix(x, side * 8.48, finish);
        y = mix(y, -0.8, finish);
      }
      if (freeze) {
        const up = body.angle,
          plant = body.tip;
        x = mix(x, turn * (1 + 5 * side), plant);
        y = mix(y, -0.8, plant);
        k = mix(k, turn * (2.98 + side * 5.62), plant);
        h = mix(h, -6, plant);
        x = mix(x, (side > 0 ? 1.02 : -16.22) * turn, up);
        y = mix(y, side > 0 ? -35.74 : -17.84, up);
        k = mix(k, (side > 0 ? -3.95 : -9.08) * turn, up);
        h = mix(h, side > 0 ? -28.04 : -23.93, up);
      }

      // Elbow and hand positions relative to the shoulder line.
      let ex = side * (5.6 + hit),
        ey = 4.1 + 1.5 * swing,
        wx = side * (2.2 + 2.3 * swing),
        wy = 6.4 + 2.5 * swing;
      function set(w, a, b, c, d) {
        ex = mix(ex, a, w);
        ey = mix(ey, b, w);
        wx = mix(wx, c, w);
        wy = mix(wy, d, w);
      }
      const reach = side === turn;
      if (!clown) {
        set(stop, side * 6.67, 3.2, -side * 2.67, 1.27);
        const pump = side * near;
        set(rock, side * 6.4, 1.26 + 3.36 * pump, side * 9.7, 1.3 + 7.67 * pump);
        const high = side * near > 0;
        set(pop, side * 7.22, 1.7, side * 8.63, -3.97);
        set(pointed, side * 7, -1.25, side * (high ? 12.8 : 3.54), high ? -4.58 : 3.92);
        const wave = (where) => -6.42 * max(0, cos((beat * 0.75 - where) * Math.PI)) ** 3;
        set(ripple, side * 7.01, wave(side * 0.4), side * 12.52, wave(side * 0.77));
        if (freeze) {
          if (reach) set(body.tip, turn * 4.68, -4.16, turn * 8.86, -7.08);
          else set(body.tip, -turn * 4.15, 4.37, -turn * 5.22, 9.22);
        }
      } else {
        // Sol copies the wrong elbow, tips, windmills, then commits to finger guns.
        set(wrong, side * 6.8, 1.24 + side * 2.1, side * 7.1, side > 0 ? 8 : -6);
        const spin = TAU * (beat * 0.87) + side * 1.4;
        set(stumble, side * 6.8, 2 * sin(spin), side * (7.4 + 4.9 * cos(spin)), 6.83 * sin(spin));
        set(finish, side * 6.48, -2.25, side * 10.33, -7);
      }
      body.arms.push([ex, ey, wx, wy]);
      body.feet.push([k, h, x, y]);
    }
    return body;
  }

  // A bright, high, sustained harmonic line is expressive only inside a vocal
  // phrase. Broad cymbal attacks and bass volume are poor cues for a held note.
  function liftedLine(x, rate) {
    const bin = rate / (x.length * 2);
    let best = 0,
      lift = 0;
    for (let k = Math.ceil(135 / bin); k * 6 + 5 < x.length && k * bin < 910; k++) {
      if (x[k] < 134 || x[k - 1] > x[k] || x[k + 1] > x[k]) continue;
      const offset = clamp(
        (0.5 * (x[k + 1] - x[k - 1])) / max(1, 2 * x[k] - x[k - 1] - x[k + 1]),
        -0.5,
        0.5,
      );
      const root = k + offset;
      let evidence = 0,
        partials = 0;
      for (let h = 1; h <= 5; h++) {
        const j = Math.round(h * root),
          d = min(5, Math.floor(root * 0.42));
        const crest = max(x[j - 1], x[j], x[j + 1]);
        const contrast = crest - 0.5 * (x[j - d] + x[j + d]);
        if (crest > 109 && contrast > 14) partials++;
        evidence += (clamp(contrast / 42) * clamp((crest - 93) / 70)) / (1 + 0.19 * h);
      }
      const score = evidence + 0.42 * clamp((x[k] - 128) / 55);
      if (partials >= 3 && score > best) {
        best = score;
        lift = clamp((root * bin - 292) / 155) * clamp((score - 1.05) / 0.94);
      }
    }
    return lift;
  }
  function crescendo(v, data, rate, dt) {
    const full = active && v.level > 0.65 && v.signal > 0.54 && energy > 0.41 && levels[1] > 0.35;
    // Build over a phrase rather than lighting every syllable.
    v.strength = clamp(v.strength + dt * (full ? 1 : -0.54), 0, 4);
    v.stage = approach(
      v.stage,
      active ? clamp(0.15 * v.breath + 0.27 * v.anthem + 0.58 * smooth(v.strength / 3)) : 0,
      dt,
      1.25,
    );
    const strong =
      v.fade > 0.82 &&
      v.on &&
      v.level > (v.anthem ? 0.74 : 0.82) &&
      v.signal > 0.66 &&
      energy > 0.22 &&
      active;
    const high = strong ? liftedLine(data, rate) : 0;
    v.rise = approach(v.rise, high, dt, high > v.rise ? 5 : 2.6);
    v.held = clamp(v.held + dt * (strong && v.rise > 0.54 ? 1 : -1), 0, 1.28);
    if (!v.big && v.held > (v.anthem ? 0.39 : 0.57) && v.restTime <= 0) {
      v.big = true;
      v.reachAge = 0;
    }
    if (v.big) {
      v.reachAge += dt;
      if (!v.on || (v.reachAge > (v.anthem ? 2.24 : 1.48) && (v.held < 0.13 || v.reachAge > 5.6))) {
        v.big = false;
        v.restTime = v.anthem ? 5.85 : 7.4;
        v.held = 0;
      }
    }
    v.restTime = max(0, v.restTime - dt);
    v.swell = clamp(v.swell + dt * (v.big ? 1.63 : -0.97));
    v.belt = approach(v.belt, smooth(v.swell) * (0.51 + 0.49 * v.stage), dt, 4.25);
  }

  // One confirmed entrance per performance. Voice confidence shapes the delivery,
  // never her place on stage. Only the track/replay reset clears the lead.
  let vocal;
  // Match the backbeat, then decide how much of the last phrase is worth repeating.
  // Two predictors compete on held-forward beats. Fast follows a new rhythm,
  // slow holds the established pattern. No training on the beat being predicted.
  let pocket, bonds, exchange, nextExchange, lockedUntil;
  function beginPhrase(clear) {
    pocket = {
      quick: new Float32Array(4).fill(0.32),
      patient: new Float32Array(8).fill(0.32),
      seen: new Uint16Array(8),
      trust: 0.5,
      error: 0,
      previous: -1,
      power: 0,
      anticipate: 0,
      lead: 0,
    };
    exchange = null;
    nextExchange = 12 + 2 * opening;
    lockedUntil = 0;
    if (clear || !bonds)
      bonds = cast.map((_, i) => cast.map((_, j) => (i === j ? 0 : abs(i - j) === 1 ? 0.42 : 0.17)));
    for (const [i, a] of cast.entries()) {
      a.delight = 0.12;
      a.ease = 0.36;
      a.attention = 0;
      a.feeling = 'listening';
      a.heart = 0;
      a.expressionLift = 0;
      a.friend = -1;
      a.imitation = null;
      a.cue = 0;
      a.lastResponse = -1;
      a.attitude = 0;
      if (clear || !a.encounters) {
        a.encounters = 0;
        a.teacherWins = 0;
      }
    }
  }
  function noticeBeat(dt, beat, onBeat) {
    const q = pocket;
    if (onBeat) {
      const j = q.previous;
      if (j >= 0) {
        const x = q.power,
          slow = q.patient[j],
          fast = q.quick[j % 4];
        q.error = approach(q.error, abs(x - mix(slow, fast, q.trust)), 1, 0.12);
        if (q.seen[j])
          q.trust = clamp(
            q.trust * 0.984 + 0.008 + 0.48 * ((x - slow) ** 2 - (x - fast) ** 2),
            0.08,
            0.92,
          );
        q.quick[j % 4] = mix(fast, x, 0.56);
        q.patient[j] = mix(slow, x, q.seen[j] ? 0.16 : 0.54);
        q.seen[j] = min(500, q.seen[j] + 1);
      }
      q.previous = beat % 8;
      q.power = 0;
      const next = (beat + 1) % 8;
      q.lead =
        mix(q.patient[next], q.quick[next % 4], q.trust) *
        min(1, (q.seen[next] + q.seen[(next + 4) % 8]) / 4);
    }
    const f = phase / TAU - beat;
    q.power = max(q.power, clamp(0.54 * pulse + 0.31 * kit.accent + 0.15 * levels[0]));
    q.anticipate = approach(q.anticipate, q.lead * smooth((f - 0.44) / 0.5), dt, 18);
  }
  function bond(i, j, amount) {
    if (i === j || !cast[j]) return;
    const w = bonds[i][j];
    bonds[j][i] = bonds[i][j] = clamp(w + amount * (1 - w));
  }
  function invite(i, free) {
    let who = -1,
      top = -1;
    for (let j = 0; j < 5; j++) {
      if (i === j || (free && !free(j))) continue;
      const score =
        bonds[i][j] + cast[j].ease * 0.18 + 0.46 * random() - 0.13 * (cast[i].lastResponse === j);
      if (score > top) {
        who = j;
        top = score;
      }
    }
    return who;
  }
  function handsFree(i) {
    return !(
      cast[i].rest ||
      pairs[i >> 1]?.closeness > 0.16 ||
      (i === 0 && kit.fade) ||
      (i === 2 && vocal.fade) ||
      (i === 3 && scene?.act === 'solo') ||
      (i === 4 && (prank || keys.fade || letters?.away))
    );
  }
  function cheerAlong(i) {
    const a = cast[i];
    a.delight = 1;
    a.ease = clamp(a.ease + 0.35);
    if (a.friend >= 0) {
      bond(i, a.friend, 0.22);
      cast[a.friend].delight = max(0.71, cast[a.friend].delight);
    }
    if (exchange && (exchange.from === i || exchange.to === i)) exchange.cheered = true;
    if (visit && (i === 1 || i === visit.partner)) {
      visit.cheered = true;
      if (visit.answered) bond(1, visit.partner, 0.1);
      cast[i === 1 ? visit.partner : 1].delight = 1;
    }
  }
  function relate(dt, beat, onBeat) {
    for (const [i, a] of cast.entries()) {
      const peer = a.friend < 0 ? 0 : cast[a.friend].delight;
      a.delight = approach(
        a.delight,
        clamp(
          0.12 +
            0.39 * a.spark +
            0.18 * a.take +
            0.16 * peer -
            0.28 * a.tired +
            0.13 * tension +
            0.19 * joy +
            0.11 * cueFor(i),
        ),
        dt,
        0.41,
      );
      a.ease = approach(
        a.ease,
        clamp(a.courage * 0.6 + a.warmth * 0.2 + a.delight * 0.32 - 0.26 * a.flinch),
        dt,
        0.35,
      );
      const attitude = a.rest
        ? 'recovering'
        : a.flinch > 0.2
          ? 'startled'
          : a.cheer > 0.2
            ? 'proud'
            : cueFor(i) > 0.36
              ? 'expectant'
              : joy > 0.61
                ? 'elated'
                : a.friend >= 0
                  ? 'playful'
                  : a.ease < 0.42
                    ? 'bashful'
                    : a.delight > 0.5
                      ? 'elated'
                      : a.watch > 0.3
                        ? 'curious'
                        : 'in time';
      if (attitude !== a.feeling && (!a.heart || a.cheer > 0.2 || a.flinch > 0.4)) {
        a.feeling = attitude;
        a.heart = 1.42;
      }
      a.heart = max(0, a.heart - dt);
      const expression =
        {
          expectant: -0.31,
          recovering: -0.49,
          startled: -0.18,
          proud: 0.85,
          playful: 0.33,
          bashful: -0.55,
          elated: 0.52,
          curious: 0.19,
        }[a.feeling] || 0;
      a.expressionLift = approach(a.expressionLift, expression, dt, 3.2);
      a.attitude = approach(
        a.attitude,
        (a.ease - 0.49) * 1.65 + a.delight * 0.7 - (a.rest ? 0.41 : 0),
        dt,
        2.8,
      );
      a.cue = approach(a.cue, pocket.anticipate * [0.91, 0.57, 0.84, 1, 0.79][i], dt, 20);
    }
    const ready =
      !lowKey &&
      !visit &&
      !prank &&
      !hipHop &&
      !boat &&
      mode !== 'slow' &&
      (!vigil || vigil.stand === 1) &&
      (!scene || (scene.byEar && scene.u > 4));
    if (!exchange && ready && onBeat && beat >= nextExchange && beat % 4 === 0) {
      // Friends trade a four-beat invitation, an answer and a shared finish.
      const options = cast.map((a, i) =>
        handsFree(i) ? a.delight + 0.3 * a.ease + random() * 0.57 : -1,
      );
      const from = options.indexOf(max(...options));
      const to = invite(from, (j) => handsFree(j) && abs(j - from) <= 2);
      if (options[from] >= 0 && to >= 0) {
        exchange = { from, to, start: beat, amplitude: 0, finishing: false };
        cast[from].friend = to;
        cast[to].friend = from;
        cast[from].lastResponse = to;
      }
      nextExchange = beat + 20 + 4 * ((opening + beat / 4) % 3);
    }
    if (!exchange) return;
    const e = exchange,
      u = phase / TAU - e.start;
    if (!ready || !handsFree(e.from) || !handsFree(e.to) || u > 7.65) e.finishing = true;
    e.amplitude = clamp(e.amplitude + dt * (e.finishing ? -4 : 3));
    if (!e.answered && u > 3.4 && !e.finishing) {
      e.answered = true;
      bond(e.from, e.to, 0.085);
      const a = cast[e.to],
        b = cast[e.from];
      a.ease = clamp(a.ease + 0.15);
      b.delight = clamp(b.delight + 0.32);
      a.delight = max(a.delight, 0.64);
    }
    if (e.finishing && e.amplitude === 0) {
      cast[e.from].friend = cast[e.to].friend = -1;
      exchange = null;
    }
  }
  function exchangePose(i) {
    const e = exchange;
    if (!e || cast[i].friend < 0) return null;
    const side = Math.sign(cast[i].friend - i),
      u = phase / TAU - e.start;
    const v = i === e.from ? u : u - 2;
    const join = pulseWindow(u, 4, 7.8, 0.62);
    const weight = smooth(e.amplitude);
    const wave = weight * max(join, pulseWindow(v, 0.18, 2.45, 0.44));
    const flourish = sin((v - 0.12) * Math.PI) * wave;
    return { side, weight, wave, flourish, join };
  }

  // Low stage seen a few degrees from above. Project rear marks slightly smaller
  // and closer together. Partners share a mark when their hands meet.
  function mark(d) {
    const { i, t, accent: z } = d;
    const still = 1 - listeningPose(i),
      lead = max(z.kit || 0, z.mic || 0, z.piano || 0);
    const depth =
      [-1.78, 0.35, 1.6, -0.3, -1.18][i] +
      0.48 * sin(phase / 16 + i * 1.2) * (1 - lead) +
      1.44 * z.solo +
      0.7 * d.a.take * (1 - lead);
    const lane = mix(depth, i < 2 ? -0.35 : 0.45, t) * still * (1 - d.run);
    d.y += lane;
    d.zoom = 1 + lane * 0.024;
    if (i === 4 && d.run) d.zoom += 0.07 * d.run;
    d.x += (d.x - 225) * lane * 0.011 * (1 - lead) * (1 - t);
    if (i === 2 && z.mic) d.y -= 0.48 * z.mic;
    if (d.duet) d.x += d.duet.weight * d.duet.side * (3.2 + 2.5 * d.duet.join);
  }
  // View from the rail. The row borrows the stage clock and signal, never its
  // random stream, hit targets or transport. Depth runs from the EQ to the pit.
  let houseLevel = 0,
    roar = 0,
    kickBack = 0,
    echoBack = 0;
  // seat, depth, gesture (open, horns, fist, point, clap), lag, enthusiasm
  const fans = [
    [21, 0, 2, 0.84, 0.38],
    [65, 0, 3, 0.43, 0.22],
    [117, 0, 0, 0.12, 0.54],
    [177, 0, 2, 0.65, 0.08],
    [212, 0, 3, 0.26, 0.38],
    [258, 0, 0, 0.27, 0.17],
    [314, 0, 2, 0.73, 0.15],
    [378, 0, 0, 0.52, 0.48],
    [429, 0, 3, 0.29, 0.27],
    [40, 1, 0, 0.95, 0.98],
    [56, 1, 3, 0.17, 0.38],
    [136, 1, 1, 0.35, 0.89],
    [196, 1, 4, 0.18, 0.67],
    [270, 1, 0, 0.88, 0.79],
    [333, 1, 2, 0.08, 0.91],
    [397, 1, 1, 0.63, 0.84],
    [414, 1, 0, 1.08, 0.48],
  ].map(([x, near, gesture, lag, keen], i) => ({
    x,
    near,
    gesture,
    lag,
    keen,
    offset: i * 2.399,
    side: i % 3 === 1 ? -1 : 1,
    rise: 0,
  }));
  // The cast can remember where a lift happened, never the audio or a lyric.
  // Take a snapshot at curtain-up. Tonight's choices only inform the next performance.
  const scorebook = new Map();
  let concertKey = '',
    deskSave = false,
    page = '',
    seen = [],
    notes = [],
    priorTime = -1;
  let breath = 0,
    joy = 0,
    tension = 0,
    hero = -1,
    focus = -1,
    arrival = -9,
    sparkTime = 0;
  let quick = 0,
    bed = 0,
    coverage = 0,
    rising = 0,
    refractory = 0,
    release = 0,
    burst = -1;
  function forgetCues() {
    const scope = typeof feedbackID === 'function' && feedbackID();
    if (scope)
      try {
        localStorage.removeItem(scope + '.stage-lifts.1');
      } catch {}
    detachCues();
  }
  function detachCues() {
    scorebook.clear();
    concertKey = page = '';
    notes = [];
    seen = [];
    deskSave = false;
    clearArc();
  }
  function clearArc() {
    priorTime = -1;
    coverage = quick = bed = rising = breath = joy = tension = refractory = release = 0;
    burst = focus = hero = -1;
    arrival = -9;
  }
  function beginArc(t) {
    clearArc();
    page = '';
    seen = [];
    notes = [];
    if (!t || t.file || !Number.isSafeInteger(t.id) || t.id < 0 || typeof feedbackID !== 'function')
      return;
    const scope = feedbackID();
    if (!scope) return;
    const key = scope + '.stage-lifts.1',
      save = typeof memoryOn !== 'undefined' && memoryOn;
    if (key !== concertKey || save !== deskSave) {
      scorebook.clear();
      concertKey = key;
      deskSave = save;
      if (save)
        try {
          const text = localStorage.getItem(key);
          if (text && text.length <= 65000) {
            const rows = JSON.parse(text);
            if (Array.isArray(rows))
              for (const row of rows.slice(-80)) {
                if (
                  !Array.isArray(row) ||
                  typeof row[0] !== 'string' ||
                  !/^\d{1,9}-\d{1,8}$/.test(row[0])
                )
                  continue;
                if (
                  Array.isArray(row[1]) &&
                  row[1].length <= 20 &&
                  row[1].every(
                    (v) =>
                      Array.isArray(v) &&
                      v.length === 4 &&
                      v.every(Number.isSafeInteger) &&
                      v[0] > 0 &&
                      v[0] < 864000 &&
                      [0, 1, 2, 3, 4].includes(v[1]) &&
                      v[2] >= 1 &&
                      v[2] <= 100 &&
                      v[3] >= 1 &&
                      v[3] <= 6,
                  )
                )
                  scorebook.set(row[0], row[1]);
              }
          }
        } catch {}
    }
    page = t.id + '-' + Math.round((t.seconds || 0) * 10);
    seen = scorebook.get(page) || [];
    notes = seen.slice();
  }
  function rememberLift(at, who, strength) {
    if (!page || at < 3 || at >= 86400) return;
    const moment = Math.round(at * 10),
      power = Math.round(100 * clamp(strength));
    const idx = notes.findIndex((v) => abs(v[0] - moment) < 44);
    if (idx >= 0) {
      const old = notes[idx];
      // A seek within this pass cannot vote twice, nor displace a stable marker.
      if (!seen.includes(old) || abs(old[0] - moment) > 17 || old[1] !== who || old[3] >= 6) return;
      const n = old[3] + 1;
      notes[idx] = [
        Math.round(old[0] + (moment - old[0]) / n),
        who,
        Math.round(old[2] + (power - old[2]) / n),
        n,
      ];
    } else {
      notes.push([moment, who, power, 1]);
      if (notes.length > 20) {
        const value = (v) => v[2] + v[3] * 7;
        notes.splice(
          notes.reduce((j, v, k) => (value(v) < value(notes[j]) ? k : j), 0),
          1,
        );
      }
    }
    scorebook.delete(page);
    scorebook.set(page, notes);
    if (scorebook.size > 80) scorebook.delete(scorebook.keys().next().value);
    if (deskSave && memoryOn && feedbackID() + '.stage-lifts.1' === concertKey)
      try {
        localStorage.setItem(concertKey, JSON.stringify([...scorebook]));
      } catch {}
  }
  function feelSong(dt, now) {
    if (!Number.isFinite(now) || now < 0 || park || boat || interlude || (vigil && !vigil.up)) return;
    if (page && typeof memoryOn !== 'undefined' && deskSave !== memoryOn) beginArc(track);
    if (priorTime >= 0 && (now < priorTime - 0.04 || now - priorTime > 0.36)) clearArc();
    if (now === priorTime) return;
    priorTime = now;
    const audible = active && quiet < 0.08;
    const air = 0.54 * energy + 0.46 * levels[2];
    if (!coverage) quick = bed = air;
    quick = approach(quick, air, dt, 5.5);
    bed = approach(bed, air, dt, 0.32);
    coverage += dt;
    const lift = smooth((quick - bed - 0.028) / 0.069);
    const large = vocal.swell * vocal.fade,
      axe = lamp * drive,
      drum = kit.beam * kit.fade;
    const crest = max(large, axe, drum, lift);
    const lead = large > 0.55 ? 2 : axe > 0.54 ? 3 : drum > 0.53 ? 0 : 1;
    const room = audible ? (1 - easeBack) * smooth((energy - 0.27) / 0.32) : 0;
    // Require a held change, not a single transient. Cool down across a phrase.
    const strong = room > 0.42 && crest > 0.56 && coverage > 3;
    if (strong) {
      if (!rising) {
        burst = lead;
        sparkTime = now;
      }
      rising += dt;
      if (!refractory && rising > 0.32) {
        hero = lead === 1 ? burst : lead;
        arrival = sparkTime;
        rememberLift(arrival, hero, 0.38 + 0.41 * crest + 0.21 * room);
        refractory = 1;
        release = 0;
      }
    } else rising = 0;
    if (refractory) {
      release = crest < 0.32 ? release + dt : 0;
      if (now - arrival > 7.5 && release > 0.5) refractory = 0;
    }
    const cue =
      room > 0.13 && coverage > 0.42 && seen.find((v) => v[0] / 10 > now - 0.18 && v[0] / 10 < now + 3.1);
    const until = cue ? cue[0] / 10 - now : 9;
    const trust = cue ? ((0.58 + 0.07 * cue[3]) * cue[2]) / 100 : 0;
    const arc = trust * smooth((3.1 - until) / 2.7);
    focus = cue ? cue[1] : -1;
    breath = approach(breath, arc, dt, arc > breath ? 6 : 3.6);
    // Even a remembered chorus needs evidence in today's sound before anyone cheers.
    const push = room * (0.26 + 0.4 * crest + 0.34 * smooth((quick - bed + 0.015) / 0.085));
    tension = approach(tension, max(push * 0.78, arc), dt, push > tension ? 1.15 : 0.69);
    const bloom = now - arrival < 2.2 ? room * (0.68 + 0.32 * crest) : 0;
    joy = approach(joy, bloom, dt, bloom > joy ? 5.4 : 0.52);
    if (!audible && quiet > 0.45) {
      breath = joy = tension = 0;
      focus = -1;
    }
  }
  function cueFor(i) {
    return breath * (i === focus ? 1 : 0.53 + 0.11 * cos(i * 2.3));
  }

  // One flame, attached to a front-row fist. Its own stream keeps incidental
  // audience choices from changing the band's improvised moves.
  let wick = null,
    lanternSeed = 1,
    lightAfter = 0;
  const aisle = () => (lanternSeed = (Math.imul(1664525, lanternSeed) + 1013904223) >>> 0) / 4294967296;
  function resetAisle() {
    lanternSeed = (opening * 148375 + cast[4].offset * 4294967295) >>> 0;
    wick = null;
    lightAfter = 9 + aisle() * 11;
  }
  function tendFlame(dt, playing) {
    if (!playing || interlude || (vigil && vigil.stand < 0.96) || easeBack > 0.72) {
      wick = null;
      return;
    }
    if (wick) {
      wick.t += dt;
      if (wick.t >= wick.end) {
        wick = null;
        lightAfter = 21 + aisle() * 24;
      }
      return;
    }
    lightAfter -= dt;
    if (lightAfter > 0 || houseLevel < 0.47 || roar < 0.36) return;
    const seats = fans.filter((f) => f.near && f.gesture !== 4 && cast.every((a) => abs(a.x - f.x) > 26));
    if (!seats.length) {
      lightAfter = 1;
      return;
    }
    wick = {
      fan: seats[Math.floor(aisle() * seats.length)],
      t: 0,
      end: 5.6 + 2.9 * aisle(),
      phase: aisle() * TAU,
    };
  }
  function littleFlame(x, y, s, f, fade, wind) {
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.translate(x, y);
    ctx.scale(s, s);
    const t = wick.t,
      swish = sin(t * 9 + f.offset) * 0.47 + sin(t * 15) * 0.31 - wind * 0.83;
    const size = 5.6 + 0.6 * sin(t * 12) + 0.39 * sin(t * 17.5) + 0.5 * echoBack;
    halo(0, -8.9, 13, 14, 'rgba(255,177,74,.42)');
    halo(0, -8.3, 5, 6, 'rgba(255,145,42,.5)');
    ctx.fillStyle = '#151911';
    ctx.fillRect(-1.32, -6.8, 2.65, 4.4);
    ctx.strokeStyle = '#d5a461';
    line(-1.1, -6.46, 1.11, -6.46, 0.82);
    ctx.translate(0, -6.8);
    ctx.fillStyle = '#ffac41';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-3, -1.1, -0.6, -3, swish, -size);
    ctx.bezierCurveTo(0.74 + swish, -3.15, 3, -1, 0, 0);
    ctx.fill();
    ctx.fillStyle = '#fff4bd';
    oval(0, -1.57, 0.88, 1.57, swish * 0.21);
    ctx.restore();
  }

  function clearHouse() {
    wick = null;
    houseLevel = roar = kickBack = echoBack = 0;
    for (const f of fans) f.rise = 0;
  }
  function crowdStep(dt, corner) {
    if (corner || park || boat) {
      if (houseLevel) clearHouse();
      return;
    }
    const music = active && quiet < 0.16;
    tendFlame(dt, music);
    const floor = vigil ? smooth(vigil.stand) : 1;
    const body = smooth((energy - 0.16) / 0.55);
    const cheer = clamp(
      0.57 * body + 0.17 * hard + 0.15 * lamp + 0.19 * vocal.swell + 0.15 * confidence + 0.13 * heat,
    );
    const target = music ? floor * cheer : 0;
    roar = approach(roar, target, dt, target > roar ? 2.1 : 1.55);
    houseLevel = visible * floor * smooth((roar - 0.05) / 0.35) * (1 - 0.88 * easeBack);
    const hit = music ? max(pulse, kit.accent * 0.82, vocal.accent * 0.74) : 0;
    kickBack = approach(kickBack, hit, dt, hit > kickBack ? 24 : 6.3);
    echoBack = approach(echoBack, kickBack, dt, 6.5);
    // Different groups stand up for a phrase, with a ripple of late joiners.
    for (const f of fans) {
      const b = phase - f.lag;
      const phraseWave = sin(b / (f.near ? 9 : 6) + f.offset + opening * 1.07);
      const surge =
        0.5 * phraseWave + 0.25 * sin(b / 3.8 + f.offset * 3) + 0.25 * sin(b / 17 + f.x * 0.019);
      const foretaste = breath * smooth((1.14 - f.lag) * 1.27);
      const want =
        smooth((roar + 0.42 * f.keen + 0.53 * surge - 0.53 + 0.29 * foretaste + 0.18 * joy) / 0.72) *
        floor *
        (1 - easeBack);
      f.rise = approach(f.rise, want, dt, want > f.rise ? 3.9 : 2.6);
    }
  }
  function apron(people) {
    if (houseLevel < 0.012) return;
    ctx.save();
    ctx.globalAlpha = houseLevel;
    // A shallow bevel and a pool of spill under the current lead. The back
    // edge sits behind the boots, the front edge catches the stage lighting.
    const pool = crew ? 0.48 : lamp;
    if (garageSet && kit.fade) {
      const x = people[0].x,
        glow = kit.fade * (0.68 + 0.32 * echoBack);
      halo(x, 27, 33, 32, 'rgba(255,205,123,' + 0.41 * glow + ')');
      halo(x, 45, 30, 4, 'rgba(255,191,106,' + 0.46 * glow + ')');
    }
    halo(people[3].x, 45.8, 48, 4.6, 'rgba(156,230,233,' + (0.05 + 0.19 * pool) + ')');
    halo(people[2].x, 46.1, 42, 4.3, 'rgba(255,214,140,' + (0.07 + 0.15 * (1 - pool) * vocal.fade) + ')');
    const edge = ctx.createLinearGradient(0, 0, 450, 0);
    edge.addColorStop(0, '#dcc49400');
    edge.addColorStop(0.22, '#edc48249');
    edge.addColorStop(0.49, '#ffe8bb72');
    edge.addColorStop(0.77, '#9bc5b15c');
    edge.addColorStop(1, '#9bc5b100');
    ctx.strokeStyle = edge;
    line(0, 48.2, 450, 48.2, 0.69);
    const lip = ctx.createLinearGradient(0, 48.5, 0, 54);
    lip.addColorStop(0, '#03130fa8');
    lip.addColorStop(1, '#07171100');
    ctx.fillStyle = lip;
    ctx.fillRect(0, 48.5, 450, 5.5);
    ctx.restore();
  }
  function fanArm(x, y, wx, wy, scale, side, angle, gesture, ink, edge) {
    // The lower arm tapers to the wrist. Fingers pivot with the palm.
    const dx = wx - x,
      dy = wy - y,
      inv = scale / max(1, Math.hypot(dx, dy));
    const nx = -dy * inv,
      ny = dx * inv;
    ctx.fillStyle = ctx.strokeStyle = ink;
    poly(
      x - 2.76 * nx,
      y - 2.76 * ny,
      wx - 1.44 * nx,
      wy - 1.44 * ny,
      wx + 1.44 * nx,
      wy + 1.44 * ny,
      x + 2.76 * nx,
      y + 2.76 * ny,
    );
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(angle);
    ctx.scale(scale * side, scale);
    if (gesture === 4) {
      // Palms seen edge-on, heels low and fingertips meeting first.
      oval(0, -1.45, 1.42, 2.5, 0.03);
      line(0.44, -2.3, 0.15, -6.1, 1.84);
      line(-0.65, -0.73, -1.61, -3.7, 1.16);
    } else {
      poly(-1.43, 0.49, -2.23, -2, -1.97, -3.74, 1.97, -3.68, 2.21, -1.76, 1.42, 0.46);
      const closed = gesture === 2;
      for (let j = 0; j < 4; j++) {
        const finger = j - 1.5,
          extended = !closed && (gesture === 0 || j === 0 || (gesture === 1 && j === 3));
        const spread = gesture === 0 ? 0.98 : 0.68;
        const length = j === 0 ? 7.49 : j === 1 ? 7.92 : j === 2 ? 7.31 : 6.42;
        line(
          finger * 1.03,
          -2.76,
          finger * (extended ? 1.04 + spread : 1.08),
          extended ? -length : -4.08 + 0.19 * abs(finger),
          extended ? 1.17 : 1.39,
        );
      }
      if (gesture === 0) line(-1.44, -1.12, -3.87, -3.62, 1.34);
      else line(-1.49, -1.64, -2.29, -3.02, 1.7);
    }
    if (edge) {
      ctx.strokeStyle = edge;
      line(-1.28, -0.13, -1.91, -1.94, 0.48);
      if (gesture === 1) line(-1.47, 0.88, 1.47, 0.88, 0.82);
    }
    ctx.restore();
  }
  function frontRow(people) {
    if (houseLevel < 0.012) return;
    ctx.save();
    const nearInk = '#020e0c',
      farInk = '#0c221f';
    for (let layer = 0; layer < 2; layer++) {
      const ink = layer ? nearInk : farInk;
      ctx.globalAlpha = houseLevel * (layer ? 0.92 : 0.63);
      ctx.fillStyle = ink;
      // Only the tops of heads are visible. Offset the rows in depth.
      for (let j = 0; j < (layer ? 29 : 42); j++) {
        const w = j * 2.399 + layer * 2.16,
          lean = sin(j * 8.83 + layer * 7.13);
        const x =
          (j + 0.35) * (layer ? 15.7 : 10.83) + sin(w * 3) * 2.4 + sin(phase / 6 + w) * (layer ? 2 : 1);
        const r = (layer ? 5.46 : 3.52) + sin(w) * 0.82 + lean * 0.65;
        const dip = 0.55 * (1 + cos(phase - 0.2 * sin(w))) * roar + 0.88 * echoBack;
        const y = (layer ? 55.6 : 54.58) + 1.68 * cos(w * 2.3) + 1.67 * sin(w * 0.42) + 1.33 * lean - dip;
        oval(x, y, r * (0.93 + 0.14 * lean), r, 0.16 * sin(w));
        if (layer && y < 55) {
          oval(x - lean, y + r * 0.65, r * 1.67, r * 0.67, 0.09 * lean);
          if (j % 6 === 2) oval(x + lean * r * 0.59, y - r * 0.78, 1.83, 1.67);
        }
      }
      for (const f of fans) {
        if (f.near !== layer) continue;
        const light = wick?.fan === f ? smooth(wick.t / 0.91) * smooth((wick.end - wick.t) / 0.92) : 0;
        if (f.rise < 0.024 && !light) continue;
        const b = phase - f.lag,
          lag = f.lag * 0.83;
        const reaction = layer ? mix(kickBack, echoBack, lag) : echoBack;
        const sway = sin(b / (f.gesture === 0 ? 4 : 6) + f.offset);
        const pump = (0.5 + 0.5 * cos(b)) * roar;
        const lift = f.rise;
        const s = layer ? 1.02 + 0.12 * sin(f.offset) : 0.73;
        const x = f.x + 1.9 * sway;
        const wind = light ? sin(wick.t * 2.17 + wick.phase) : 0;
        const wx = mix(x + (f.gesture === 0 ? 6.3 : 2.46) * sway + f.side * 2.1, f.x + 5.7 * wind, light);
        // Performers walk through these gaps. Dip under a passing silhouette
        // instead of masking an instrument or a meeting of hands.
        let space = 1;
        for (const d of people) {
          const reach = d.accent.kit || d.accent.piano ? 19 : 12;
          space = min(space, smooth((abs(d.x - wx) - reach) / 14));
        }
        const punch = f.gesture === 2 && garageSet;
        const height =
          (layer ? 15.3 : 12.35) + (f.gesture === 2 ? 4.4 : 2.1) * pump + (punch ? 8 : 4) * reaction;
        const wy = mix(
          (layer ? 61.8 : 59.44) - lift * (height + 4) * (0.27 + 0.73 * space),
          56 - space * (17.9 + 0.83 * wind + echoBack * 1.4),
          light,
        );
        if (wy - 8.6 * s > 54) continue;
        const edge = layer ? (x > 265 ? '#a5d0bb85' : '#f5d3928c') : null;
        if (f.gesture === 4) {
          const together = smooth((cos(b - 0.29) + 0.11) / 0.98);
          const split = 7.7 - 5.43 * together;
          for (const sign of [-1, 1]) {
            fanArm(x + sign * 8, 59, x + sign * split, wy, s, sign, -sign * 0.19, 4, ink, edge);
          }
        } else {
          fanArm(
            x,
            60,
            wx,
            wy,
            s,
            f.side,
            (0.33 * sway + f.side * 0.1) * (1 - light),
            light > 0.28 ? 2 : f.gesture,
            ink,
            edge,
          );
          if (light > 0.24) littleFlame(wx, wy, s, f, space * smooth((light - 0.24) / 0.68), wind);
        }
      }
    }
    ctx.restore();
  }

  function boards() {
    const g = ctx.createLinearGradient(0, 39, 0, 54);
    g.addColorStop(0, '#f7d99f00');
    g.addColorStop(0.27, '#f7d99f11');
    g.addColorStop(0.35, '#90a4830b');
    g.addColorStop(1, '#091d1700');
    ctx.fillStyle = g;
    ctx.fillRect(0, 39, 450, 15);
    // Soft reflected light pools, strongest in the apron.
    halo(224, 45, 178, 8.6, 'rgba(250,206,134,.115)');
    for (const x of [106, 347]) halo(x, 43.1, 60, 4.6, 'rgba(247,215,157,.103)');
  }
  function castShadow(d) {
    if (listeningPose(d.i) > 0.12) return;
    const dx = (d.x - 207) * 0.046,
      sy = d.y + 0.36;
    const strength = 0.18 + 0.12 * visible;
    ctx.save();
    ctx.translate(d.x, sy);
    ctx.transform(1, 0, dx * 0.18, 1, 0, 0);
    const shadow = ctx.createLinearGradient(0, 0, 0, 6.8);
    shadow.addColorStop(0, 'rgba(0,12,9,' + strength + ')');
    shadow.addColorStop(1, 'rgba(0,12,9,0)');
    ctx.fillStyle = shadow;
    poly(-6.3, 0, -4.4, 0, -1, 2.5, 3.65, 0, 7, 0, 1.47, 2.6, 5.1, 5.1, 1.7, 6.66, -2.3, 5.86, -4.6, 3.6);
    ctx.restore();
  }
  function edgeLight(x, y, angle, i) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.lineWidth = 0.68;
    ctx.strokeStyle = i === 2 ? '#ffe2a77a' : '#f5d2965f';
    const r = i === 3 ? 3.73 : i === 0 ? 3.02 : 2.73;
    ctx.beginPath();
    ctx.ellipse(0, i === 3 ? -1.7 : i === 1 ? -1.1 : 0, r, i === 1 ? 3 : 3.4, 0, 3.41, 4.86);
    ctx.stroke();
    ctx.restore();
  }

  function newVoice() {
    return {
      infer: makeVoiceEar(),
      level: 0,
      signal: 0,
      attack: 0,
      on: false,
      fade: 0,
      breath: 0,
      rise: 0,
      held: 0,
      big: false,
      reachAge: 0,
      restTime: 0,
      swell: 0,
      groove: 0,
      accent: 0,
      cued: false,
      anthem: false,
      stage: 0,
      strength: 0,
      belt: 0,
      line: 0,
      after: 0,
      beam: 0,
    };
  }
  function leadVocal(data, rate, dt) {
    const v = vocal;
    const listenNow = v.on || !vigil || vigil.up;
    v.signal = listenNow ? v.infer(data, rate, dt) : 0;
    v.level = approach(v.level, v.signal, dt, v.signal > v.level ? 5.8 : 3.5);
    v.breath = approach(v.breath, clamp((v.level - 0.23) * 1.7), dt, 3.2);
    if (!v.on) {
      v.attack = clamp(v.attack + (v.level > 0.815 ? dt : -dt * 1.5), 0, 1.38);
      if (active && listenNow && ((v.cued && elapsed > 1.5) || v.attack >= (v.anthem ? 0.75 : 1.31)))
        v.on = true;
    }
    if (!v.on) return;
    // Finish the spin or release her partner before walking up to the stand.
    if (v.fade || (!(scene?.i === 2 || scene?.act === 'dip') && pairs[1].closeness <= 0.12)) {
      v.fade = clamp(v.fade + dt * 1.28);
    }
    const drive = active
      ? clamp(0.09 + 0.78 * energy + 0.24 * levels[0] + 0.15 * hard + 0.11 * confidence - 0.13 * soft)
      : 0;
    v.groove = approach(v.groove, drive, dt, drive > v.groove ? 3.7 : 2.45);
    v.accent = approach(v.accent, active ? max(pulse, kit.accent * 0.78) : 0, dt, 14);
    crescendo(v, data, rate, dt);
  }
  // The stand stays fixed. Transfer weight over one planted foot and tap the
  // other beside it. Alternate a two-beat step with an occasional longer sway.
  function micDance(peak) {
    const g = vocal.groove,
      space = 1 - peak;
    const phrase = 0.5 + 0.5 * cos(phase / 8 + opening);
    const step = cos(phase * 0.5);
    const sway =
      mix(step, sin(phase * 0.25), 0.68 * smooth((phrase - 0.52) / 0.46)) * (1 - 0.4 * easeBack);
    const accent = vocal.accent * space * (1 - 0.55 * easeBack);
    const dip = g * (0.5 + 0.5 * cos(phase - 0.27)) * space + 0.28 * accent;
    const stride = g * space * (0.86 + 0.14 * (1 - vocal.breath));
    const shift = sway * stride;
    const sweep = g * (0.5 + 0.5 * sin(phase * 0.25 + 0.55)) * (0.62 + 0.38 * phrase);
    return { g, shift, dip, accent, sweep, stride, sway };
  }

  // Own the guitar for a song, but earn the light phrase by phrase.
  let introLead = false,
    fullTilt = false,
    bluesLead = false,
    bluesRoom = false,
    garageSet = false,
    featuredRiff = false,
    lamp = 0,
    claim = 0,
    front = false,
    drive = 0,
    voiceFloor = 0;
  function riffHit() {
    if (bluesLead && power[1] > 0.32 && power[2] > 0.09 && quiet === 0) return true;
    return power[1] > 0.42 && (power[0] > 0.36 || power[2] > 0.25);
  }
  function followLead(dt, corner) {
    const playing =
      active &&
      !corner &&
      scene?.act === 'solo' &&
      scene.byEar &&
      (!vigil || vigil.up) &&
      !park &&
      !hipHop;
    // Vocal confidence stays distinct from June being at the stand.
    voiceFloor = approach(voiceFloor, vocal.level, dt, 2.2);
    const air = phrase.kind === 'solo' && playing;
    const force = smooth((energy - 0.26) / 0.43);
    const punch = clamp(0.74 * force + 0.26 * hard);
    const belt = vocal.big || vocal.swell > 0.14;
    const voice = vocal.on && (belt || voiceFloor > (front ? 0.8 : 0.665));
    // The featured riff comes back under the tail of the spoken line. Use the
    // full band's return or a clear opening, without waiting for the voice
    // estimate (a rolling window) to settle. A sustained belt takes priority.
    const bandHit = power[0] > 0.92 && power[1] > 0.68 && power[2] > 0.43;
    const strike = featuredRiff && air && !belt && riffHit() && (!voice || bandHit);
    drive = approach(drive, playing ? punch : 0, dt, 3.8);
    if (strike) drive = max(drive, 0.82);
    if (fullTilt && air && energy > 0.24 && !belt) drive = max(drive, 0.91);
    const lift = air && quiet === 0 && energy > 0.21 && !voice && (featuredRiff || phrase.leadTone);
    // A confirmed, forceful lead has already passed the moving-pitch detector.
    // Quieter or ambiguous entries still have to earn the light.
    const sure = lift && !featuredRiff && scene.u < 0.22 && energy > 0.55;
    if (sure) scene.fastLead = true;
    // Two and a half seconds of speech can ride over a featured guitar.
    // Soften it under the voice, then crossfade if the line keeps going.
    const underVoice = front ? (featuredRiff ? 0.45 : 0.78) : 1.36;
    const release = !playing ? 3.2 : voice ? underVoice : 0.24;
    claim = clamp(claim + dt * (lift ? 1 : -release), 0, 1.26);
    if (strike || sure || (!front && claim >= (featuredRiff ? 0.5 : 0.85))) {
      front = true;
      claim = 1.26;
    }
    if (front && (claim < 0.105 || vocal.big || (!playing && quiet > 0.35))) front = false;
    if (vocal.big) claim = 0;
    const share = featuredRiff && voice && !strike ? 0.8 : 1;
    const level = front ? (0.65 + 0.35 * drive) * share : 0;
    // Snap to a soft-edged pool on the first strong frame, then ease to full.
    if (strike || sure) lamp = max(lamp, 0.64);
    lamp = approach(lamp, level, dt, level > lamp ? 5.5 : vocal.big || !playing ? 5.2 : 2.5);

    if (lamp < 0.001) lamp = 0;
  }
  function kitLight(d, level) {
    if (level < 0.005) return;
    // A warm shaft from stage left catches the brass and lands just behind the kick.
    const x = d.x + 1,
      y = d.y,
      hit = kit.accent;
    ctx.save();
    ctx.globalAlpha *= level;
    // Catch both cymbals at the edge of Bea's warm pool.
    halo(x - 12, y - 20, 17, 9, 'rgba(255,201,131,.25)');
    halo(x + 13, y - 19, 17, 9, 'rgba(255,217,157,.24)');
    halo(x, 23, 42, 33, 'rgba(255,174,98,.25)');
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, 0, 0.38, 1, 0, 0);
    const ray = ctx.createLinearGradient(-26, 0, 26, 0);
    ray.addColorStop(0, '#fda25b00');
    ray.addColorStop(0.27, '#ffc68142');
    ray.addColorStop(0.54, '#fff9d49b');
    ray.addColorStop(0.78, '#ffdb9c40');
    ray.addColorStop(1, '#ffb06500');
    ctx.fillStyle = ray;
    ctx.globalAlpha *= 0.34;
    for (const top of [4, 7, 10]) poly(-top, -y - 1, top, -y - 1, 26, 0, -26, 0);
    ctx.restore();
    halo(x, 22, 30, 30, 'rgba(255,236,193,.49)');
    halo(x + kit.side * 11, y - 20, 15, 7, 'rgba(255,236,164,' + (0.15 + 0.22 * hit) + ')');
    halo(x, y, 33, 6, 'rgba(255,202,129,.61)');
    ctx.fillStyle = 'rgba(255,237,192,.22)';
    oval(x, y, 18, 1.8);
    ctx.restore();
  }
  // Rig from stage right. Keep the soft edge off June and the base at Otis's feet.
  function leadLight(d, light) {
    if (light < 0.005) return;
    const x = d.x - 1.7,
      y = d.y,
      width = 20 + 4 * drive,
      hot = light * drive;
    ctx.save();
    ctx.globalAlpha *= light * 0.87;
    halo(x, 22, 39, 34, 'rgba(115,202,207,.30)');
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, 0, -0.39, 1, 0, 0);
    const ray = ctx.createLinearGradient(-width, 0, width, 0);
    ray.addColorStop(0, '#9feeff00');
    ray.addColorStop(0.23, '#acefff35');
    ray.addColorStop(0.52, '#fff8db70');
    ray.addColorStop(0.82, '#9be8ff2e');
    ray.addColorStop(1, '#92e9ff00');
    ctx.fillStyle = ray;
    ctx.globalAlpha *= 0.34;
    for (const spread of [4, 6.5, 9]) {
      ctx.beginPath();
      ctx.moveTo(-spread, -y - 2);
      ctx.lineTo(spread, -y - 2);
      ctx.lineTo(width, 0);
      ctx.lineTo(-width, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    halo(x - 3, 23, 31, 32, 'rgba(186,247,255,' + (0.32 + 0.16 * hot) + ')');
    halo(x - 9, 19, 16, 15, 'rgba(255,229,162,' + 0.21 * hot + ')');
    halo(x, y, 35, 6.2, 'rgba(154,231,244,.62)');
    ctx.fillStyle = 'rgba(222,254,245,.21)';
    oval(x, y, 19.5, 2.04);
    ctx.restore();
  }
  // The same angle drives the neck, the hand sliding up the frets and the pick.
  function riffPose(u, w) {
    const bar = u * TAU,
      accent = 0.5 + 0.5 * cos(bar),
      dig = max(0, sin(bar * 0.25 + 0.65)) ** 3;
    const reach = max(0, cos(bar * 0.125 + opening * 0.83)) ** 4;
    const bite = clamp(kit.accent * (garageSet ? 0.64 : 0.33) + pulse * 0.52 + 0.32 * accent);
    if (fullTilt && w > 0) {
      // A loaded front foot and a full upstroke on the answer. Both hands
      // reference the very same neck angle during the wind-up.
      const lift = smooth((cos(bar * 0.25 + 0.2) - 0.28) / 0.69);
      const dip = smooth((sin(bar * 0.5 - 0.35) + 0.2) / 1.2) * (1 - lift);
      return {
        angle: mix(-0.42, -0.37 - 0.75 * lift + 0.22 * dip - 0.18 * bite, w),
        reach: lift,
        dig: dip,
        bite,
        slide: 10.2 - 2.75 * lift + 1.7 * sin(bar * 0.5),
        pick: mix(2.7 * sin(2 * bar + 0.25), 3.12 * kit.side, kit.accent),
      };
    }
    if (bluesRoom && w > 0) {
      // Pull up on a bend, hang there, then let the neck settle. The fretting
      // hand follows the same bend and releases into a tiny vibrato.
      const arc = 0.5 + 0.5 * sin(bar * 0.125 - 0.86),
        bend = smooth((arc - 0.24) / 0.64);
      const shake = bend * sin(bar * 2.75);
      return {
        angle: mix(
          -0.41 - 0.17 * cos(bar * 0.5),
          -0.36 - 0.68 * bend - 0.034 * shake + 0.14 * dig - 0.08 * bite,
          w,
        ),
        reach: bend,
        dig: dig * (1 - bend),
        bite: bite * 0.74,
        slide: 11.4 - 3.7 * bend + 0.34 * shake,
        pick: sin(bar + 0.24) * (2.45 - 1.63 * bend) + 0.9 * bite,
      };
    }
    const angle = mix(
      -0.41 - 0.17 * cos(bar * 0.5),
      -0.43 - 0.53 * reach + 0.24 * dig - 0.12 * sin(bar * 0.5) - 0.12 * bite,
      w,
    );
    return {
      angle,
      reach,
      dig,
      bite,
      slide: 9.7 + 1.32 * sin(bar * 0.5) + 0.53 * sin(bar * 1.5) - 1.52 * reach,
      pick: sin(bar * 2 + 0.25) * 2.28 + 0.51 * sin(bar) + (garageSet ? kit.side * kit.accent * 1.37 : 0),
    };
  }

  // June can keep the microphone for the song. The light follows a sung
  // phrase, including low notes, and coasts over breaths between syllables.
  function followVoice(dt, corner) {
    const v = vocal;
    if (corner || park || crew || !v.on) {
      v.line = v.after = v.beam = 0;
      return;
    }
    const singing = active && quiet === 0 && v.fade > 0.68 && v.level > 0.81 && v.signal > 0.69;
    const peak = active && v.big;
    v.line = clamp(v.line + dt * (singing ? 1 : -1.45), 0, 0.58);
    if (peak || (singing && v.line >= 0.31)) v.after = 1.24;
    else v.after = max(0, v.after - dt);
    const lit = active && (peak || v.after > 0);
    v.beam = approach(v.beam, lit ? 1 : 0, dt, lit ? (peak ? 9 : 5.1) : 3.55);
    if (v.beam < 0.001) v.beam = 0;
  }
  // A deliberate crossfade, including when guitar and percussion overlap.
  // A sustained belt has priority. A short syllable cannot steal the rig.
  function lights(people) {
    const singing = max(vocal.beam, smooth(vocal.swell));
    const peak = singing * smooth(vocal.swell);
    const drums =
      max(kit.beam, kit.push * 0.42, kit.feature * 0.77) * (people[0].accent.kit || 0) * (1 - peak);
    const lead = lamp * (1 - 0.8 * easeBack) * (people[3].accent.solo || 0) * (1 - peak);
    const guitar = lead * (1 - drums);
    const mic = people[2].accent.mic || 0;
    const voice = mic * singing * (1 - drums) * (1 - lead);
    return { drums, guitar, voice };
  }
  function limelight(d, share) {
    const light = share;
    if (!light) return;
    const bloom = smooth(vocal.swell);
    const x = d.x + 3,
      drift = sin(elapsed * 0.63) * 1.15;
    const belt = vocal.belt * light,
      stage = vocal.stage * light;
    // A pearl centre, a faint lavender edge and a small pool at the stand.
    // Focus follows the voice envelope. The beam never flashes on drum hits.
    const lens = x - 2 + 0.84 * drift,
      width = 17 + 7 * bloom;
    ctx.save();
    ctx.globalAlpha *= light;
    halo(lens - 3, 20, 33 + 7 * bloom, 31, 'rgba(218,192,255,.27)');
    ctx.save();
    ctx.translate(lens, ground);
    ctx.transform(1, 0, 0.13, 1, 0, 0);
    const edge = ctx.createLinearGradient(-width, 0, width, 0);
    edge.addColorStop(0, '#c9aefa00');
    edge.addColorStop(0.28, '#eddaff49');
    edge.addColorStop(0.5, '#fffae9a0');
    edge.addColorStop(0.79, '#fff4e234');
    edge.addColorStop(1, '#f6e1ff00');
    ctx.fillStyle = edge;
    ctx.globalAlpha *= 0.3;
    for (const a of [3, 5.6, 8.1]) poly(-a, -ground - 1, a, -ground - 1, width, 0, -width, 0);
    ctx.restore();
    halo(x, ground, 26 + 5 * bloom, 5, 'rgba(255,246,224,.45)');
    ctx.restore();
    if (stage > 0.01) {
      halo(x - 2, 23, 36 + 5 * belt, 32, 'rgba(255,210,124,' + 0.18 * stage + ')');
      // Short edge of cool reflected light behind the raised arm.
      halo(x - 15, 15, 15, 20, 'rgba(165,231,218,' + 0.22 * belt + ')');
      halo(x, ground + 2, 42, 5, 'rgba(250,193,97,' + 0.28 * belt + ')');
    }
    ctx.save();
    ctx.globalAlpha *= light;
    // Light enters from the upper left and softens as it reaches the floor.
    const cone = ctx.createLinearGradient(x - 25, 0, x + 13, 0);
    cone.addColorStop(0, 'rgba(252,226,163,0)');
    cone.addColorStop(0.5, 'rgba(255,234,184,.22)');
    cone.addColorStop(1, 'rgba(255,221,145,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(x - 17 + drift, -1);
    ctx.lineTo(x - 5 + drift + bloom * 3, -1);
    ctx.lineTo(x + 20 + 4 * bloom, ground);
    ctx.lineTo(x - 20 - 4 * bloom, ground);
    ctx.closePath();
    ctx.fill();
    halo(x, 24, 27 + 10 * bloom, 32, 'rgba(255,225,158,' + (0.34 + 0.18 * bloom) + ')');
    if (bloom) {
      halo(x - 3, 9, 20, 22, 'rgba(255,239,193,' + 0.24 * bloom + ')');
      halo(x, ground, 36, 6, 'rgba(255,224,164,' + 0.42 * bloom + ')');
    }
    halo(x, ground, 29, 5.2, 'rgba(255,219,137,.56)');
    ctx.fillStyle = 'rgba(255,232,173,.16)';
    oval(x, ground, 18.8, 2.05);
    ctx.restore();
  }
  function microphone(m) {
    const { x, y, gripX, gripY, opacity } = m;
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.strokeStyle = '#071a16';
    ctx.fillStyle = '#071a16';
    // A weighted base and pivot hold their ground while she tips the stand.
    oval(12.8, -0.54, 4.32, 0.92);
    line(12.8, -0.93, gripX, gripY, 1.32);
    ctx.strokeStyle = '#d0ae6b';
    line(13.14, -1.1, gripX + 0.39, gripY, 0.39);
    ctx.strokeStyle = '#0c201b';
    ctx.beginPath();
    ctx.moveTo(gripX + 1, gripY);
    ctx.bezierCurveTo(19, -21, 10.8, -6, 16.6, -0.74);
    ctx.quadraticCurveTo(18, 0.22, 21, -0.16);
    ctx.lineWidth = 0.56;
    ctx.stroke();
    line(gripX + 1, gripY + 0.4, x, y, 2.18);
    ctx.strokeStyle = '#d6b570';
    line(gripX + 0.35, gripY - 0.27, x, y - 0.5, 0.8);
    ctx.fillStyle = '#091b16';
    oval(x, y, 2.23, 1.99, 0.26);
    ctx.fillStyle = '#f6d898';
    oval(x - 0.08, y - 0.12, 1.66, 1.33, 0.3);
    ctx.strokeStyle = '#97754b';
    line(x + 0.4, y - 1.05, x - 0.12, y + 0.97, 0.44);
    ctx.restore();
  }

  // Bea can accompany Otis without taking his lead or ending another dancer's turn.
  // Roll the dice at a musical entrance, never once per animation frame.
  let kit;
  // Spark waits for two independent cues. Timbre on its own also hears quiet piano.
  let keys,
    interlude = false;
  function freshKeys() {
    return {
      read: makeVoiceEar(true),
      confidence: 0,
      force: 0,
      ready: 0,
      on: false,
      age: 0,
      away: 0,
      rest: 0,
      fade: 0,
      beat: 0,
      hit: 0,
      hand: 1,
    };
  }
  function hearKeys(data, rate, dt) {
    const k = keys;
    if (park || boat || hipHop) return;
    if (interlude) {
      // Keep the bench through breaths. No activity before the sound starts.
      if (active) {
        k.on = true;
        k.beat += (dt * tempo) / 60;
        if (phrase.strike || lastAttack === elapsed) {
          k.hand = -k.hand;
          k.hit = 1;
        }
      } else if (quiet > 2.5) k.on = false;
      k.hit *= Math.exp(-dt * 7);
      k.fade = clamp(k.fade + dt * (k.on ? 1.31 : -0.81));
      return;
    }
    const heard = k.read(data, rate, dt);
    k.confidence = approach(k.confidence, heard, dt, 0.94);
    const drive =
      energy > 0.575 &&
      levels[0] > 0.54 &&
      levels[2] > 0.29 &&
      (phrase.weight > 1.4 || flux > 0.021 || (confidence > 0.55 && tempo >= 102));
    k.force = approach(k.force, drive ? 1 : 0, dt, 0.77);
    const clear = k.confidence > 0.827 && k.force > 0.54;
    k.ready = clamp(k.ready + dt * (clear ? 1 : -0.74), 0, 5);
    k.rest = max(0, k.rest - dt);
    if (k.on) {
      k.age += dt;
      k.away = k.confidence > 0.52 && k.force > 0.24 ? 0 : k.away + dt;
      if ((k.age > 17 && k.away > 9) || quiet > 2.5 || (vigil && !vigil.up)) {
        k.on = false;
        k.rest = 12;
        k.ready = 0;
      }
    } else if (
      !k.rest &&
      active &&
      k.ready >= 3.7 &&
      !prank &&
      !letters?.away &&
      visit?.partner !== 4 &&
      scene?.i !== 4 &&
      !choice &&
      (!vigil || vigil.stand === 1)
    ) {
      k.on = true;
      k.away = k.age = 0;
      k.beat = 0;
    }
    k.fade = clamp(k.fade + dt * (k.on ? 0.71 : -0.53));
    if (active) k.beat += (dt * tempo) / 60;
    if (phrase.strike || (lastAttack === elapsed && active)) {
      k.hit = 1;
      k.hand = -k.hand;
    } else k.hit *= Math.exp(-dt * 10);
  }
  function rockGrand(alpha, cycle, touch) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const ink = '#051512',
      wood = '#182a22',
      brass = '#c49a59';
    ctx.fillStyle = '#071b1580';
    oval(26, 0.55, 23, 1.05);
    // Three tapering legs and brass castors, pedal lyre, and a thin open lid.
    for (const [x, y] of [
      [18, -1.9],
      [43, -1.45],
      [11, -0.25],
    ]) {
      ctx.fillStyle = ink;
      poly(x - 1.9, -13, x + 1.5, -13, x + 0.67, y, x - 0.64, y);
      ctx.fillStyle = brass;
      oval(x, y, 0.94, 0.67);
    }
    ctx.strokeStyle = ink;
    line(21, -12, 21, -4, 1.16);
    line(22, -5, 29, -12, 0.85);
    ctx.strokeStyle = brass;
    line(19, -3.2, 22, -3.2, 0.83);
    ctx.fillStyle = ink;
    poly(9, -17, 13, -18.2, 15, -21.8, 47, -21.8, 45, -16, 33, -13.2, 10, -13.4);
    ctx.fillStyle = wood;
    poly(15, -21.8, 19, -24, 48, -23.4, 47, -21.8);
    ctx.strokeStyle = brass;
    line(15, -21.8, 46, -21.8, 0.61);
    ctx.strokeStyle = ink;
    line(24, -23, 26, -31, 0.98);
    ctx.fillStyle = ink;
    poly(13, -37, 17, -37.5, 49, -24, 46, -22.6);
    ctx.strokeStyle = '#f6d288';
    line(16, -37.4, 48, -24, 0.72);
    ctx.fillStyle = '#f9dda0';
    poly(7.3, -18.1, 11, -19.45, 19, -19.45, 16, -17.2, 7.3, -17.2);
    ctx.strokeStyle = ink;
    for (let j = 0; j < 7; j++) if (j !== 2) line(10.3 + j * 1.28, -19.1, 9.78 + j * 1.28, -18.33, 0.71);
    ctx.strokeStyle = '#e9c579';
    line(7.7, -16.3, 16, -16.3, 0.57);
    // A reflected glint, no flashing or flying notes.
    ctx.fillStyle = 'rgba(255,216,136,' + (0.27 + 0.22 * touch) + ')';
    oval(25 + 5 * sin(cycle * 0.25), -20.65, 6, 0.31);
    ctx.restore();
  }

  function newKit() {
    return {
      playing: false,
      fade: 0,
      age: 0,
      gap: 0,
      ready: 0,
      retry: 0,
      beat: 0,
      accent: 0,
      again: 0,
      side: 1,
      passedLight: false,
      beam: 0,
      ring: 0,
      push: 0,
      fillAge: 0,
      interval: 1,
      chain: 0,
      feature: 0,
      turn: 0,
      breakTime: 0,
    };
  }
  function accompany(dt) {
    const k = kit;
    const breakaway = phrase.kind === 'drums' || phrase.rollCue;
    // Save the left light for a break, not the probability of having a kit.
    // Capture the detector before featured guitar takes the scene slot.
    const heavy = phrase.weight >= 2.52;
    const enough = phrase.weight >= 1.68;
    const free =
      active &&
      !boat &&
      (!vigil || vigil.stand === 1) &&
      !pairs[0].linked &&
      pairs[0].closeness < 0.13 &&
      (breakaway || mode !== 'slow' || heavy) &&
      !(scene?.i === 0 && scene.act !== 'drums');
    // A drummer who sat out a lighter section gets a fresh chance on the drop.
    if (heavy && k.passedLight) {
      k.retry = 0;
      k.passedLight = false;
    }
    k.retry = max(0, k.retry - dt);
    k.again = max(0, k.again - dt);
    k.ready = enough ? k.ready + dt : 0;
    if (garageSet && !k.playing && free && quiet === 0 && (phrase.strike || riffHit())) {
      k.playing = true;
      k.age = k.gap = k.again = 0;
      k.fade = max(k.fade, 0.64);
    }
    if (k.playing) {
      k.age += dt;
      k.gap = breakaway || phrase.weight > 1.48 ? 0 : k.gap + dt;
      if ((!garageSet && k.age >= 9 && k.gap >= 3.8) || (vigil && !vigil.up) || quiet > 1.05) {
        k.playing = false;
        k.again = 5;
        k.ready = 0;
      }
    } else if (free && !k.again && (breakaway || (!k.retry && (heavy || k.ready > 1.65)))) {
      // A clear drum break always gets the kit. A strong backbeat usually does.
      if (breakaway || random() < (heavy ? 0.94 : 0.34)) {
        k.playing = true;
        k.age = k.gap = 0;
      }
      k.passedLight = !heavy && !breakaway;
      k.retry = 9;
    }
    // A quick series of strokes opens up the arms and reaches the crash.
    // Let the kit stay in the light between hits, leaving room for the lead.
    if (fullTilt) {
      k.interval += dt;
      k.turn = max(0, k.turn - dt);
      k.breakTime = max(0, k.breakTime - dt);
      k.fillAge = max(0, k.fillAge - dt);
      if (phrase.strike && k.playing && active) {
        k.chain = k.interval < 0.52 ? k.chain + 1 : 1;
        k.interval = 0;
        if (k.chain >= 3) k.fillAge = 1.3;
        // Give Bea one clear answer to a quick fill or a heavy string of
        // downbeats. Another turn needs both a rest and fresh impact evidence.
        if (!k.breakTime && !vocal.big && (k.chain >= 3 || phrase.weight >= 3.2)) {
          k.turn = 2.15;
          k.breakTime = 7.1;
        }
      }
      const answer = k.turn > 0 && k.playing && active && !vocal.big;
      k.feature = approach(k.feature, answer ? 1 : 0, dt, answer ? 7 : 3);
      const effort = k.fillAge > 0 ? 1 : clamp((phrase.weight - 1) / 2) * 0.65 + 0.3 * energy;
      k.push = approach(k.push, k.playing && active ? effort : 0, dt, effort > k.push ? 5 : 2.5);
    }
    k.beat += (dt * danceRate) / 60;
    if (phrase.strike) {
      k.side = -k.side;
      k.accent = 1;
    } else k.accent *= Math.exp(-dt * 10);
    k.fade = clamp(k.fade + dt * (k.playing ? 1.22 : -0.86));
    // Refresh from new attacks only. The seat can outlast the solo.
    if (phrase.rollCue && active && !hipHop && quiet === 0) k.ring = 2.25;
    else k.ring = max(0, k.ring - dt);
    const lit = active && k.playing && !hipHop && (!vigil || vigil.up) && k.ring > 0;
    k.beam = approach(k.beam, lit ? 1 : 0, dt, lit ? 9 : 3);
    if (k.beam < 0.001) k.beam = 0;
  }

  function startCast(clear) {
    scene = choice = null;
    nextAct = 6 + random() * 3;
    spot = -1;
    if (clear) {
      lastLead = -1;
      caperCount = 0;
    }
    cast.forEach((a, i) => {
      const [name, gesture, courage] = identities[i];
      Object.assign(a, {
        name,
        gesture,
        courage: clear ? courage : (a.courage ?? courage),
        cheer: 0,
        fans: clear ? 0 : a.fans || 0,
        turns: 0,
        take: 0,
        watch: 0,
        wait: 0,
        expression: 'waiting',
      });
    });
  }
  function cheer(i) {
    const a = cast[i];
    if (!active || !a) return false;
    a.cheer = 1;
    if (a.wait > 0) return true;
    a.wait = 1.12;
    applaud(i);
    cheerAlong(i);
    a.fans = min(5, a.fans + 1);
    a.courage = clamp(a.courage + (0.33 + (1 - a.courage) * 0.12));
    // One request at most, so taps never become a queue of delayed tricks.
    if (!park && (!vigil || vigil.stand === 1) && !(i === 4 && keys.fade))
      choice = { i, expires: elapsed + 7 };
    return true;
  }
  function nearest(x) {
    const people = park ? seats.map((x, i) => ({ x, i })) : positions();
    return people.reduce((a, b) => (abs(a.x - x) < abs(b.x - x) ? a : b)).i;
  }
  function startAct(i, asked) {
    const a = cast[i],
      slow = mode === 'slow',
      at = i === 4 ? 3 : i ^ 1;
    let act = slow ? (i === 4 ? 'heart' : 'dip') : a.gesture;
    if (act === 'hat' && caperCount % 2 === 1) {
      curious = 1;
      if (asked) requestedUntil = elapsed + 2;
      caperCount++;
      return;
    }
    if (act === 'hat') caperCount++;
    const length = { clap: 6, glide: 7, turn: 6, solo: 8, hat: 9, dip: 5, heart: 7 }[act];
    scene = {
      i,
      act,
      at,
      asked,
      length,
      u: 0,
      shy: i === 1 && a.courage < 0.7,
      answer: false,
      to: slow && i === 4 ? pairs[(a.turns + 1) % 2] : null,
    };
    lastLead = i;
    a.turns++;
    a.rest = 0;
    a.tired *= 0.6;
  }
  function direct(dt, onBeat, rate) {
    for (const a of cast) {
      a.wait = max(0, a.wait - dt);
      a.cheer = max(0, a.cheer - dt * 1.24);
      a.take = 0;
      a.watch = 0;
      a.expression = a.mood;
    }
    if (choice && elapsed > choice.expires) choice = null;
    if (prank || (vigil && vigil.stand < 1 && !scene)) {
      nextAct = elapsed + 2.5;
      return;
    }
    if (crew) {
      house(dt, onBeat, rate);
      return;
    }
    if (hipHop) {
      streetBeat(dt, onBeat, rate);
      return;
    }
    // Let the current trick finish. Let Otis carry on if a lead emerges mid-gesture.
    if (phrase.kind && !scene && pairs.every((p) => p.closeness < 0.12) && !choice) {
      const i = phrase.kind === 'solo' ? 3 : 0;
      scene = { act: phrase.kind, i, at: i ^ 1, u: 0, length: 3, byEar: true, answer: false };
      cast[i].rest = 0;
      lastLead = i;
    }
    const carry =
      scene?.act === 'solo' &&
      scene.byEar &&
      vocal.anthem &&
      vocal.on &&
      active &&
      energy > 0.37 &&
      (!vigil || vigil.up) &&
      elapsed - scene.lastRiff < 11;
    if (
      scene &&
      (scene.act === 'solo' || scene.act === 'drums') &&
      (phrase.kind === scene.act || carry)
    ) {
      if (phrase.kind === scene.act) scene.lastRiff = elapsed;
      scene.byEar = true;
      scene.length = max(scene.length, scene.u + 2.36);
    }
    if (scene) {
      const s = scene;
      s.u += dt * clamp(rate / 60, 1.24, 2.32);
      const performer = cast[s.i],
        friend = cast[s.at];
      if (!s.answer && s.u > 2.35) {
        s.answer = true;
        performer.courage = clamp(performer.courage + 0.06);
        friend.courage = clamp(friend.courage + 0.028);
        bond(s.i, s.at, 0.055);
      }
      if (s.u >= s.length) {
        nextAct = elapsed + 5.2 + random() * 6.5;
        scene = null;
      }
    }
    if (!scene && onBeat && !visit) {
      const paired = mode === 'slow' && pairs.every((p) => p.closeness > 0.94);
      const free = pairs.every((p) => p.closeness < 0.1) && mode !== 'slow' && (!lowKey || choice);
      if ((free || paired) && (choice || elapsed >= nextAct)) {
        let leader = choice?.i;
        if (leader === undefined) {
          // A strong bass drop favors Otis. Treble favors the clap. Give quiet Sol a turn too.
          const [bass, mids, high] = levels;
          const pull = [
            high * 0.84,
            0.18 + cast[1].courage * 0.25,
            mids * 0.51,
            bass * 0.47 + hard * 0.43,
            soft * 0.63 + 0.09,
          ];
          const scores = cast.map(
            (a, i) =>
              random() * 0.68 +
              pull[i] +
              a.spark * 0.22 +
              a.courage * 0.12 -
              (i === lastLead ? 1.5 : 0) -
              a.turns * 0.24 -
              (a.rest ? 0.56 : 0),
          );
          leader = firstLead < 0 ? scores.indexOf(max(...scores)) : firstLead;
          firstLead = -1;
        }
        if (
          (leader === 4 && (letters?.away || keys.fade || vocal.swell > 0.27)) ||
          (leader === 2 && vocal.on)
        )
          leader = 1;
        startAct(leader, !!choice);
        choice = null;
      }
    }
    if (!scene) return;
    const { i, act, u, length, at } = scene;
    const weight = pulseWindow(u, 0, length, 0.52);
    const leader = cast[i];
    leader.take = weight;
    leader.expression = act;
    for (const [j, a] of cast.entries())
      if (j !== i) {
        a.watch = weight * (j === at ? 1 : 0.54) * (scene.byEar ? 1 - 0.78 * smooth((u - 3) / 4) : 1);
        a.expression = 'watching';
      }
    if (act === 'hat' && u > 2.15 && u < 6.8) cast[3].expression = 'showing off';
    if (act === 'clap')
      cast.forEach((a, j) => {
        if (j && u > 0.68 * j) a.expression = 'answering';
      });
  }
  // Pose choreography expressed in beats, including wind-up, response and release.
  function accentFor(i) {
    const z = {
      clap: 0,
      kick: 0,
      glide: 0,
      spin: 0,
      solo: 0,
      tilt: 0,
      throwing: 0,
      dip: 0,
      bow: 0,
      reach: 0,
      clapPhase: 0,
      shy: 0,
      show: 0,
      turning: 0,
    };
    if (!scene) return z;
    const { act, u, i: lead, at, length, shy } = scene;
    const solo = i === lead;
    if (act === 'clap') {
      const b = u - i * 0.65;
      z.clap = pulseWindow(b, 0, 3.1, 0.4);
      z.clapPhase = b;
      z.kick = max(0, sin(b * Math.PI)) ** 2 * z.clap;
    } else if (act === 'glide' && solo) {
      z.shy = shy ? pulseWindow(u, 0, 1.75, 0.46) : 0;
      z.glide = pulseWindow(u, shy ? 1.35 : 0.1, 6.1, 0.7);
      z.bow = pulseWindow(u, 6, 7, 0.42);
    } else if (act === 'turn' && solo) {
      z.spin = pulseWindow(u, 0.38, 4.64, 0.74);
      z.turning = smooth((u - 0.42) / 4.16) * TAU * 2;
      z.bow = pulseWindow(u, 4.7, 6, 0.46);
    } else if (act === 'solo' && solo) {
      z.solo =
        (scene.byEar
          ? (featuredRiff || scene.fastLead ? 1 : smooth(u / 1.28)) * smooth((length - u) / 2.15)
          : pulseWindow(u, 0, 7, 0.95)) *
        smooth(vigil?.stand ?? 1) *
        (1 - smooth((quiet - 0.84) / 0.86));
      z.kick = z.solo * max(0, -cos(u * Math.PI)) ** 6;
      if (!scene.byEar) z.bow = pulseWindow(u, 7, 8, 0.43);
    } else if (act === 'hat') {
      if (i === 4) {
        z.throwing = pulseWindow(u, 0.36, 2.02, 0.38) + pulseWindow(u, 5.85, 7.52, 0.38);
        z.bow = pulseWindow(u, 7.6, 9, 0.59);
        z.shy = pulseWindow(u, 2.72, 5.26, 0.55);
      }
      if (i === 3) {
        z.throwing = pulseWindow(u, 1.66, 3.24, 0.48) + pulseWindow(u, 4.56, 6.09, 0.45);
        z.show = pulseWindow(u, 3.12, 4.79, 0.51);
      }
    } else if (act === 'dip' && (solo || i === at)) {
      z.dip = pulseWindow(u, 0.36, 4.52, 1.46);
    } else if (act === 'heart' && solo) {
      z.reach = pulseWindow(u, 0.05, 2.5, 0.63);
      z.bow = pulseWindow(u, 5.3, 6.9, 0.63);
    }
    if (
      !solo &&
      !scene.byEar &&
      act !== 'clap' &&
      act !== 'heart' &&
      act !== 'dip' &&
      !(act === 'hat' && i === 3)
    ) {
      z.clapPhase = u - length + 2.85 - abs(lead - i) * 0.13;
      z.clap = pulseWindow(z.clapPhase, 0, 2.36, 0.39) * (i === at ? 1 : 0.78);
    }
    return z;
  }
  // This audience listens first. No album positions or timers tied to a recording.
  let vigil = null;
  function concert(t) {
    const artist = String(t?.artist || t?.album_artist || t?.albumArtist || '').trim();
    if (!/^pink[\s_-]+floyd(?:$|\s+(?:feat\.?|ft\.?|with|&)\s)/i.test(artist)) return null;
    return {
      up: false,
      drive: 0,
      release: 0,
      stand: 0,
      time: 0,
      holder: 0,
      hand: 0,
      next: 1.1,
      litUntil: 0,
      low: 0,
      air: 0,
      hits: 0,
      last: -10,
      clock: 0,
    };
  }
  function listenForLift(dt) {
    const v = vigil;
    v.clock += dt;
    // Compare short attacks to the local bed. Sustained organ chords, crowd noise
    // or one big guitar accent should not be able to start the dance on their own.
    const kick = power[0] - v.low,
      edge = power[2] - v.air;
    v.low = approach(v.low, power[0], dt, 4.6);
    v.air = approach(v.air, power[2], dt, 5.2);
    v.hits *= Math.exp(-dt / 2.05);
    if (
      active &&
      v.clock - v.last > 0.27 &&
      (lastAttack === elapsed || (kick > 0.082 && edge > 0.03) || (edge > 0.095 && power[0] > 0.4))
    ) {
      v.hits += 1;
      v.last = v.clock;
    }
    const full = energy > 0.52 && v.low > 0.57 && v.air > 0.226;
    const rhythm = v.hits > 2.42 || (confidence > 0.54 && v.hits > 1.82);
    const rising =
      active && rhythm && (full || (energy > 0.34 && v.low > 0.42 && v.air > 0.21 && confidence > 0.62));
    v.drive = clamp(v.drive + dt * (rising ? 1 : -0.67), 0, 2.3);
    const sustaining =
      active &&
      energy > 0.34 &&
      v.air > 0.12 &&
      (v.hits > 0.78 || confidence > 0.48 || (full && flux > 0.011));
    v.release = clamp(v.release + dt * (sustaining ? -2.4 : 1), 0, 6);
    if (!v.up && v.drive >= 1.78) {
      v.up = true;
      v.release = 0;
      nextAct = elapsed + 3.2;
      choice = null;
    } else if (v.up && v.release >= 5.2) {
      v.up = false;
      v.drive = 0;
      v.next = v.time + 2.8;
      v.litUntil = 0;
    }
    // Stagger the five weight shifts and extinguish the flame before standing.
    v.stand = clamp(v.stand + dt * (v.up ? 0.56 : -0.46));
    if (active) v.time += dt;
    if (!v.up && v.stand === 0 && v.time >= v.next) {
      if (v.litUntil) v.holder = (v.holder + 1 + Math.floor(random() * 4)) % 5;
      if (vocal.on && v.holder === 2) v.holder = 3;
      v.litUntil = v.time + 7.8 + random() * 4.8;
      v.next = v.litUntil + 4.8 + random() * 7;
    }
    const raised = !v.up && v.time < v.litUntil && active;
    v.hand = clamp(v.hand + dt * (raised ? 1.04 : v.up ? -2.9 : -1.05));
    if (v.stand === 0 && !v.up) {
      scene = prank = choice = null;
      soft = hard = 0;
      mode = wish = 'groove';
      hold = 0;
      for (const pair of pairs) {
        pair.linked = false;
        pair.closeness = 0;
      }
      for (const a of cast) {
        a.wait = max(0, a.wait - dt);
        a.cheer = max(0, a.cheer - dt * 1.24);
        a.take = a.watch = a.accent = a.flinch = 0;
        a.showing = false;
        a.routine = null;
        a.mood = a.expression = a === cast[2] && vocal.on ? 'singing' : 'listening';
      }
      return true;
    }
    return false;
  }
  function listeningPose(i) {
    if (!vigil || vigil.stand === 1 || (i === 2 && vocal.on)) return 0;
    return 1 - smooth((vigil.stand - [0.26, 0.19, 0.13, 0.065, 0.02][i]) / 0.71);
  }
  function flame(x, y, strength, time) {
    if (strength <= 0) return;
    const flicker = sin(time * 8.4) + 0.52 * sin(time * 17.1 + 0.9) + 0.2 * sin(time * 24.4);
    const tip = 0.6 * sin(time * 5.4) + 0.27 * flicker;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= strength;
    halo(0, -2.5, 15 + 0.7 * flicker, 14, 'rgba(255,167,55,.5)');
    halo(0, -2.5, 7, 8, 'rgba(255,178,64,.65)');
    ctx.fillStyle = '#ffac43';
    ctx.beginPath();
    ctx.moveTo(0, -0.36);
    ctx.bezierCurveTo(-2.85, -0.8, -0.6, -3.9, tip, -5.88 - 0.52 * flicker);
    ctx.bezierCurveTo(1.4 + tip, -3.64, 2.8, -1.36, 0, -0.36);
    ctx.fill();
    ctx.fillStyle = '#fff1b1';
    oval(0.04, -1.93, 0.81, 1.54, 0.12 * tip);
    ctx.fillStyle = '#fffbe0';
    oval(0.1, -1.8, 0.42, 0.9);
    ctx.restore();
  }

  function reset(t) {
    shrug = punchIn = 0;
    deadpan =
      /^liam lynch$/i.test(t?.artist?.trim() || '') &&
      /^united states of whatever\b/i.test(t?.title?.trim() || '');
    trail.fill(0);
    bars.fill(0);
    raw.fill(0);
    trailTop = 0;
    vigil = concert(t);
    park = !vigil && afternoonFor(t);
    newTake(t);
    settlePark(park);
    letters?.reset(opening);
    if (vigil) {
      hipHop = false;
      vigil.holder = [4, 1, 2, 0, 3][opening];
    }
    afternoon = leftKey = rightKey = previousLow = previousHigh = 0;
    vocal = newVoice();
    kit = newKit();
    keys = freshKeys();
    startCast(!t);
    if (hipHop) nextAct = 3.25 + random() * 1.3;
    listen = makeSoloEar();
    phrase = {};
    beginPhrase(!t);
    clearFloor();
    clearHouse();
    beginArc(t);
    crew = /^(?:the )?beastie boys$/i.test((t?.artist || t?.album_artist || '').trim());
    if (crew) {
      hipHop = true;
      park = false;
      vigil = null;
    }
    clubBeat = heat = 0;
    breakAt = -1;
    lamp = claim = drive = voiceFloor = 0;
    front = false;
    featuredRiff =
      !park &&
      !vigil &&
      !hipHop &&
      /^liam lynch$/i.test((t?.artist || t?.album_artist || '').trim()) &&
      /^united states of whatever\b/i.test((t?.title || '').trim());
    track = t;
    elapsed = phase = pulse = confidence = energy = flux = quiet = hold = hard = soft = visible = 0;
    lastAttack = beatAt = -1;
    threshold = 0.03;
    intervals = [];
    prank = null;
    active = false;
    mode = wish = 'groove';
    curious = 0.24 + random() * 0.18;
    rockBias =
      /\bnirvana\b/i.test(t?.artist || '') || /\b(grunge|punk|metal|rock)\b/i.test(t?.genre || '');
    // The listener's pick has both guitar and kit. Arrange it once per play,
    // then let the live mix cue the attacks and the handoffs to June.
    garageSet =
      !park &&
      !vigil &&
      !hipHop &&
      /^jack white$/i.test((t?.artist || t?.album_artist || '').trim()) &&
      /^sixteen saltines\b/i.test((t?.title || '').trim());
    // The library files this live set as Alternative Rock. Prime the requested
    // arrangement, but require a moving lead for other electric blues cuts.
    const clark = /^gary\s+clark[\s,.]+jr\.?$/i.test((t?.artist || t?.album_artist || '').trim());
    bluesRoom =
      !park && !vigil && !hipHop && (clark || /\b(electric blues|blues[ -]rock)\b/i.test(t?.genre || ''));
    bluesLead = bluesRoom && clark && /^when my train pulls in\b/i.test((t?.title || '').trim());
    fullTilt =
      !park &&
      !vigil &&
      !hipHop &&
      /^sex[\s-]+bob[\s‐‑–-]+omb$/i.test((t?.artist || t?.album_artist || '').trim()) &&
      /^we are sex[\s-]+bob[\s‐‑–-]+omb\b/i.test((t?.title || '').trim());
    introLead =
      !park &&
      !vigil &&
      !hipHop &&
      /^guns\s+n['’]?\s+roses$/i.test((t?.artist || t?.album_artist || '').trim()) &&
      /^paradise city\b/i.test((t?.title || '').trim());
    fullTilt = fullTilt || introLead;
    if (fullTilt) garageSet = true;
    if (garageSet || bluesLead) featuredRiff = true;
    if (featuredRiff && !bluesLead) rockBias = true;
    // A request for Spark on this interlude, independent of its Rock tag.
    // Other pianists, park tracks and power piano keep their own cues.
    interlude =
      !park &&
      !vigil &&
      !hipHop &&
      /^danger mouse\s*(?:&|and)\s*daniele luppi$/i.test((t?.artist || t?.album_artist || '').trim()) &&
      /^the world\s*\(interlude\)$/i.test((t?.title || '').trim());
    slowBias = /\b(ballad|waltz|slow dance|adagio|lullaby|slow jam)\b/i.test(
      [t?.title, t?.genre].join(' '),
    );
    boat = /\bmy heart will go on\b/i.test(t?.title || '');
    if (boat) {
      park = false;
      slowBias = true;
    }
    // The listener picked this performance for June. Ready the mic during the
    // opening, then wait for the actual voice to open up the gesture and light.
    const named = /^journey$/i.test((t?.artist || '').trim()) && /^separate ways\b/i.test(t?.title || '');
    const prayer =
      /^bon jovi$/i.test((t?.artist || '').trim()) &&
      /^livin['’]?\s+on\s+a\s+prayer\b/i.test((t?.title || '').trim());
    vocal.cued =
      !park &&
      !vigil &&
      !hipHop &&
      (named || prayer) &&
      !/\b(?:instrumental|karaoke)\b/i.test(t?.title || '');
    vocal.anthem = vocal.cued || /\b(?:arena rock|power ballad|stadium rock)\b/i.test(t?.genre || '');
    lesson = danceStyle(t);
    if (t) lessons();
    for (const a of cast) {
      a.routine = null;
      a.lesson = null;
      a.showing = false;
    }
    const bpm = Number(t?.bpm);
    tempo = bpm >= 52 && bpm <= 205 ? bpm : slowBias ? 74 : rockBias ? 138 : 104;
    resetDynamics();
    for (const a of [bars, raw, levels, power]) a.fill(0);
    cast.forEach((a, i) =>
      Object.assign(a, {
        x: homes[i],
        target: homes[i],
        mood: 'waiting',
        spark: 0,
        trust: 0.1,
        tired: random() * 0.25,
        rest: 0,
        accent: 0,
        flinch: 0,
        style: (i + opening) % 3,
        delay: 1.8 + random() * 3.4,
        offset: random() * 0.63,
        pace: 0.63 + 0.11 * i,
        echo: -1,
        echoIn: 0,
      }),
    );
    resetAisle();
    for (const p of pairs) Object.assign(p, { closeness: 0, linked: false });
  }
  // Geometric bands with interpolation at the bottom of the spectrum.
  // Follow the broad pulse for weight transfers. Fast transients can still
  // land on hands and sticks. Keep only eight seconds of scalar changes.
  let danceRate = 104,
    easeBack = 0,
    walkingBeat = 100,
    body = 0,
    shine = 0,
    pressure = 0;
  let nBeats = 0,
    binAge = 0,
    priorRise = 0,
    estimateAt = 0,
    lowKey = false,
    anchor = 0,
    requestedUntil = 0;
  const changes = new Float32Array(384),
    scores = new Float32Array(48);
  function resetDynamics() {
    requestedUntil =
      nBeats =
      binAge =
      priorRise =
      estimateAt =
      anchor =
      body =
      shine =
      pressure =
      easeBack =
        0;
    danceRate = tempo;
    walkingBeat = clamp(tempo, 72, 111);
    lowKey = false;
  }
  function measureBeat(attack, dt) {
    // Resample the moving onset envelope, so a 16/24 fps switch or a late
    // animation frame cannot turn a regular pulse into a tempo change.
    let tick = 1 / 48 - binAge;
    while (tick <= dt + 1e-7) {
      changes[nBeats++ % 384] = mix(priorRise, attack, clamp(tick / dt));
      tick += 1 / 48;
    }
    priorRise = attack;
    binAge = max(0, dt + 1 / 48 - tick);
    if (nBeats < 192 || nBeats < estimateAt) return;
    estimateAt = nBeats + 24;
    const len = min(nBeats, 384),
      at = nBeats - len;
    let avg = 0;
    for (let i = 0; i < len; i++) avg += changes[(at + i) % 384];
    avg /= len;
    function match(lag) {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let i = lag; i < len; i++) {
        const x = changes[(at + i) % 384] - avg,
          y = changes[(at + i - lag) % 384] - avg;
        xy += x * y;
        xx += x * x;
        yy += y * y;
      }
      return xy / Math.sqrt(xx * yy + 1e-12);
    }
    let best = 0,
      pick = 0;
    for (let lag = 23; lag <= 43; lag++) {
      // Require repeating accents across two beats as well as the intervening one.
      const score = 0.46 * match(lag) + 0.54 * match(lag * 2);
      scores[lag] = score;
      if (lag > 23 && lag < 43 && score > best) {
        pick = lag;
        best = score;
      }
    }
    anchor *= 0.935;
    if (best < 0.165) return;
    const l = scores[pick - 1],
      r = scores[pick + 1];
    const sub = clamp((0.5 * (r - l)) / max(0.0001, 2 * best - l - r), -0.5, 0.5);
    const target = 2880 / (pick + sub);
    // After several reliable bars of the same unhurried pulse, let a
    // chorus open the movement without treating its subdivisions as a sprint.
    if (best > 0.245 && abs(target - walkingBeat) < 3.5 && target < 115 && pressure < 0.52)
      anchor = min(1, anchor + 0.19);
    walkingBeat += clamp((target - walkingBeat) * min(0.65, best * 1.7), -3.4, 3.4);
  }
  function dynamics(dt, attack) {
    if (park || vigil || boat || hipHop || featuredRiff || vocal.anthem || rockBias || bluesRoom) {
      danceRate = tempo;
      return;
    }
    if (!active) {
      if (quiet > 1.4 && nBeats) resetDynamics();
      return;
    }
    measureBeat(attack, dt);
    // A loud low end or a run of short attacks alone isn't a rock cue.
    const k = nBeats < 48 ? 4 : 0.52;
    body = approach(body, energy, dt, k);
    shine = approach(shine, levels[2], dt, k);
    const weight =
      0.48 * smooth((shine - 0.258) / 0.205) +
      0.36 * smooth((body - 0.515) / 0.184) +
      0.16 * smooth((flux - 0.014) / 0.011);
    pressure = approach(pressure, weight, dt, weight > pressure ? 1.42 : 0.94);
    const steadyFloor = anchor * (1 - smooth((pressure - 0.67) / 0.25));
    const push = pressure * (1 - 0.36 * steadyFloor);
    if (push < 0.38) lowKey = true;
    else if (push > 0.61) lowKey = false;
    const rest = 1 - smooth((push - 0.205) / 0.48);
    easeBack = approach(easeBack, rest, dt, rest > easeBack ? 1.34 : 2.35);
    const aim = mix(tempo, walkingBeat, max(easeBack, steadyFloor));
    danceRate += clamp((aim - danceRate) * (1 - Math.exp(-dt * 2.1)), -dt * 28, dt * 28);
  }

  function hear(data, rate, dt) {
    const key = rate + '/' + data.length;
    if (key !== binKey) {
      const last = Math.min(15500, 0.48 * rate),
        ratio = (last / 38) ** (1 / count),
        k = (data.length * 2) / rate;
      bins = Array.from({ length: count }, (_, i) => {
        const p = 38 * ratio ** i * k;
        return [Math.floor(p), Math.max(Math.floor(p) + 1, Math.floor(p * ratio)), p % 1];
      });
      binKey = key;
    }
    let rise = 0;
    trailTop = (trailTop + depthRows - 1) % depthRows;
    trail.set(bars, trailTop * count);
    const accum = [0, 0, 0],
      hits = [0, 0, 0],
      samples = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const [lo, end, portion] = bins[i];
      let peak = 0,
        total = 0;
      for (let b = lo; b < end; b++) {
        total += data[b];
        peak = max(peak, data[b]);
      }
      const level =
        end - lo === 1 ? mix(data[lo], data[lo + 1], portion) : 0.54 * peak + (0.46 * total) / (end - lo);
      const v = clamp((level - 46 + i * 0.15) / 177),
        band = i < 29 ? 0 : i < 68 ? 1 : 2;
      accum[band] += v * v;
      hits[band] = max(hits[band], v);
      samples[band]++;
      rise += max(0, v - raw[i]) * (i < 45 ? 1.35 : 0.8);
      raw[i] = v;
      bars[i] = approach(bars[i], v, dt, v > bars[i] ? 36 : 6);
    }
    for (let b = 0; b < 3; b++) {
      power[b] = 0.31 * hits[b] + 0.69 * Math.sqrt(accum[b] / samples[b]);
      levels[b] = approach(levels[b], power[b], dt, power[b] > levels[b] ? 18 : 4);
    }
    const loud = 0.39 * power[0] + 0.4 * power[1] + 0.21 * power[2];
    const attack = rise / count;
    flux = approach(flux, attack, dt, 1.7);
    const next = max(0.011, flux * 1.65);
    if (attack > threshold && elapsed - lastAttack > 0.263 && loud > 0.04) {
      const gap = elapsed - lastAttack;
      pulse = clamp(0.34 + attack * 6.8);
      if (lastAttack >= 0 && gap < 1.36) {
        // A few consistent onsets beat a genre hint. Inconsistent accents don't set tempo.
        intervals.push(gap);
        if (intervals.length > 12) intervals.shift();
        const sorted = intervals.slice().sort((a, b) => a - b),
          med = sorted[Math.floor(sorted.length / 2)];
        confidence = sorted.filter((x) => abs(x - med) < 0.08).length / Math.max(5, sorted.length);
        const measured = clamp(60 / med, 52, 196);
        if (confidence > 0.51) {
          // Don't follow a single double-time fill. Limit the slew of the visual clock.
          const ratio = measured / tempo;
          const target =
            ratio > 1.79 && measured >= 110
              ? measured * 0.5
              : ratio < 0.56 && measured <= 97
                ? measured * 2
                : measured;
          tempo += clamp((target - tempo) * 0.24 * confidence, -4.5, 4.5);
          phase -= clamp(
            Math.atan2(sin(phase), cos(phase)) * 0.135 * confidence * (1 - easeBack),
            -0.16,
            0.16,
          );
        }
      } else {
        intervals = [];
        confidence = 0;
      }
      lastAttack = elapsed;
    }
    threshold = approach(threshold, next, dt, 5);
    if (elapsed - lastAttack > 1.65) confidence = 0;
    pulse *= Math.exp(-dt * 6.3);
    energy = approach(energy, loud, dt, 2.4);
    quiet = loud < 0.018 ? quiet + dt : 0;
    active = quiet < 0.45 && max(...levels) > 0.012;
    visible = approach(visible, active ? 1 : 0, dt, active ? 3.8 : 3);
    dynamics(dt, attack);
  }
  function conduct(dt) {
    const steady = confidence > 0.51,
      [lo, mid, high] = levels;
    const intense =
      (rockBias && energy > 0.115) ||
      (tempo > 126 && steady && energy > 0.31 && high > 0.12) ||
      (energy > 0.595 && high > 0.33 && flux > 0.008);
    const gentle =
      !phrase.kind &&
      (slowBias ||
        (steady ? tempo < 90 && energy < 0.56 : energy < 0.335 && high < 0.215 && flux < 0.014));
    const goal = hipHop ? 'street' : intense && !lowKey ? 'rock' : gentle ? 'slow' : 'groove';
    if (wish !== goal) {
      wish = goal;
      hold = 0;
    }
    hold += dt;
    if (
      mode !== wish &&
      elapsed >= lockedUntil &&
      hold > (wish === 'slow' ? 3.25 : wish === 'rock' ? 1.66 : 2.8)
    ) {
      mode = wish;
      lockedUntil = elapsed + max(7.5, (16 * 60) / tempo);
    }
    hard = approach(hard, mode === 'rock' ? 1 - easeBack : 0, dt, 2.05);
    soft = approach(soft, mode === 'slow' ? 1 : 0, dt, 1.38);
    const rate = mix(
      mix(danceRate, max(danceRate, 130), hard * (steady ? 0.13 : 0.73)),
      min(danceRate, 84),
      soft * (steady ? 0.24 : 0.87),
    );
    phase += (dt * TAU * rate) / 60;
    const accent = Math.floor(phase / TAU);
    const onBeat = accent !== beatAt;
    beatAt = accent;
    noticeBeat(dt, accent, onBeat);
    if (onBeat)
      cast.forEach((a, i) => {
        if (accent >= i && (!a.routine || accent >= a.routine.start + a.routine.span))
          improvise(i, accent);
      });
    const group = cast.reduce((s, a) => s + a.spark, 0) / cast.length;
    for (const [i, a] of cast.entries()) {
      // Social contagion and recovery run much more slowly than beat detection.
      const partner = cast[i ^ 1];
      a.rest = max(0, a.rest - dt);
      a.tired = clamp(
        a.tired + dt * (a.rest ? -0.39 : (a.spark * a.spark * 0.088) / a.endurance - 0.031),
      );
      if (a.tired > 0.965 && !a.rest) a.rest = 2.3 + 0.88 * a.endurance + random();
      if (a.echo >= 0 && (a.echoIn -= dt) <= 0) {
        if (!a.rest && mode !== 'slow') {
          a.style = a.echo;
          a.accent = 0.86;
          a.delay = 2.4;
        }
        a.echo = -1;
      }
      a.spark = approach(
        a.spark,
        a.rest
          ? 0.18
          : clamp(
              a.drive * (0.24 + energy * 0.8 + hard * 0.58) * (1 - 0.54 * easeBack) +
                group * 0.16 -
                a.tired * 0.36 -
                soft * 0.21,
            ),
        dt,
        1.1 + a.drive,
      );
      a.trust = approach(
        a.trust,
        clamp(soft * (a.warmth + 0.22 + (partner?.trust || 0) * 0.15) + 0.04 - a.flinch * 0.09),
        dt,
        1.4,
      );
      a.flinch = max(0, a.flinch - dt * 1.62);
      a.accent = max(0, a.accent - dt * 2.55);
      a.delay -= dt;
      if (onBeat && a.delay <= 0) {
        a.style = (a.style + 1 + (random() < 0.35 ? 1 : 0)) % 3;
        a.delay = ((12 + 4 * Math.floor(random() * 3)) * 60) / rate;
        if (a.spark > 0.54 && !a.rest) {
          a.accent = 1;
          // A friend may pick up the same move a beat later.
          if (partner && mode !== 'slow' && random() < partner.warmth * (0.23 + 0.6 * bonds[i][i ^ 1])) {
            partner.echo = a.style;
            partner.echoIn = 60 / rate;
          }
        }
        a.target = homes[i] + (random() - 0.5) * 23;
      }
      a.mood =
        a.flinch > 0
          ? 'surprised'
          : a.trust > 0.42
            ? 'curious'
            : a.rest
              ? 'catching breath'
              : a.spark > 0.64
                ? 'exuberant'
                : 'grooving';
      a.x = approach(a.x, a.target, dt, 0.36 + a.pace * 0.56);
    }
    for (const p of pairs) {
      const a = cast[p.a],
        b = cast[p.b];
      if (
        !crew &&
        !visit &&
        !(p.a === 2 && (vocal.on || vocal.fade)) &&
        !phrase.kind &&
        !kit.fade &&
        !p.linked &&
        !prank &&
        (!scene || scene.act === 'dip' || scene.act === 'heart') &&
        min(a.trust, b.trust) > 0.58
      )
        p.linked = true;
      if (
        p.linked &&
        ((p.a === 2 && vocal.on) || phrase.kind || min(a.trust, b.trust) < 0.32 || mode === 'rock')
      )
        p.linked = false;
      p.closeness = approach(p.closeness, p.linked ? 1 : 0, dt, 1.65);
      if (p.linked) {
        a.mood = b.mood = p.closeness > 0.89 ? 'together' : 'approaching';
      }
    }
    direct(dt, onBeat, rate);
    stageVisits(dt, accent, onBeat);
    relate(dt, accent, onBeat);
    // Pip can steal a light or skip a spark across the crowd. The other four
    // react to where it lands. Stay out of a duet and wait between adventures.
    if (!prank) {
      curious = clamp(curious + dt * (0.027 + 0.016 * cast[4].spark), -1.35, 1);
      if (
        (!lowKey || elapsed < requestedUntil) &&
        !crew &&
        !visit &&
        !letters?.away &&
        !keys.fade &&
        vocal.swell < 0.02 &&
        (!vocal.anthem || (vocal.strength < 0.65 && vocal.rise < 0.13)) &&
        (!vigil || vigil.stand === 1) &&
        onBeat &&
        !scene &&
        curious >= 1 &&
        mode !== 'slow' &&
        soft < 0.18 &&
        !pairs.some((p) => p.linked)
      ) {
        prank = { t: 0, skip: random() < 0.5, reacted: new Set(), origin: cast[4].x };
        requestedUntil = 0;
        curious = -0.54 - random() * 0.75;
      }
    }
    if (prank) {
      const s = (prank.t += dt);
      if (s > 2.12 && s < 4.84) {
        const path = mix(412, 35, smooth((s - 2.12) / 2.72));
        for (const d of positions().slice(0, 4)) {
          if (abs(path - d.x) < 11 && !prank.reacted.has(d.i)) {
            prank.reacted.add(d.i);
            d.a.flinch = 1;
          }
        }
      }
      cast[4].mood = s < 1.7 ? 'sneaking' : s < 4.8 ? 'mischievous' : 'running home';
      if (s > 6.6) prank = null;
    }
  }
  function line(x, y, u, v, w) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  }
  function oval(x, y, w, h, tilt = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, tilt, 0, TAU);
    ctx.fill();
  }
  function poly(...pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  function halo(x, y, w, h, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0.03, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(239,204,127,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  // Park edition of the same cast. Keep the left-to-right keyboard and tap order.
  // One small outing at a time. Only the active, open park advances this clock.
  const homesOnGrass = [118, 130, 216, 317, 403],
    seats = homesOnGrass.slice();
  let outing = '',
    later = '',
    startAt = 0,
    dueAt = 0;
  function settlePark(enabled) {
    outing = '';
    later = ['walk', 'fetch', 'flutter'][opening];
    startAt = 0;
    dueAt = enabled ? 18 + random() * 11 : Infinity;
    seats.splice(0, 5, ...homesOnGrass);
  }
  const past = (t, a, b) => smooth((t - a) / (b - a));
  const excursion = (u, a, b, c, d) => past(u, a, b) - past(u, c, d);
  function playOutside() {
    if (outing && afternoon - startAt >= 13) {
      outing = '';
      dueAt = afternoon + 35 + random() * 22;
    }
    // Leave the phrase a moment to breathe. Never hold the scene waiting for a beat.
    if (!outing && afternoon >= dueAt && (pulse < 0.31 || afternoon >= dueAt + 1.75)) {
      outing = later;
      later = outing === 'flutter' ? 'fetch' : outing === 'fetch' ? 'walk' : 'fetch';
      startAt = afternoon;
    }
    const u = afternoon - startAt;
    seats[3] = homesOnGrass[3] + (outing === 'walk' ? 42 * excursion(u, 1.83, 5.63, 7.2, 11.13) : 0);
    seats[4] = homesOnGrass[4] + (outing === 'fetch' ? 16 * excursion(u, 1.44, 2.76, 9.75, 11.39) : 0);
  }

  let park = false,
    afternoon = 0,
    leftKey = 0,
    rightKey = 0,
    previousLow = 0,
    previousHigh = 0;
  function breathe(dt, corner) {
    // A chord, a held tone, and a rest give different hand motions. Never synthesize notes.
    const low = levels[0] * 0.73 + levels[1] * 0.27,
      hi = levels[1] * 0.77 + levels[2] * 0.23;
    leftKey = max(leftKey * Math.exp(-dt * 6), clamp((low - previousLow) * 12));
    rightKey = max(rightKey * Math.exp(-dt * 8), clamp((hi - previousHigh) * 16));
    previousLow = low;
    previousHigh = hi;
    if (!active || corner) return;
    afternoon += dt;
    playOutside();
    for (const a of cast) {
      a.wait = max(0, a.wait - dt);
      a.cheer = max(0, a.cheer - dt * 0.84);
      a.mood = a === cast[2] ? 'playing piano' : 'listening';
      a.expression = a.cheer ? 'acknowledging' : a.mood;
    }
  }
  function parkBench() {
    const t = afternoon,
      wind = 0.69 * sin(t * 0.89) + 0.27 * sin(t * 1.75) + 0.1 * cos(t * 3.1);
    const dark = '#061813',
      dim = '#122920',
      light = '#eccd86',
      leaf = '#d4a953';
    const pen = (color) => {
      ctx.fillStyle = ctx.strokeStyle = color;
    };
    function path(d, c = dark, w = 0) {
      const shape = new Path2D(d);
      if (w) {
        ctx.lineWidth = w;
        ctx.strokeStyle = c;
        ctx.stroke(shape);
      } else {
        ctx.fillStyle = c;
        ctx.fill(shape);
      }
    }
    function over(x, y, scale, draw) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, Math.abs(scale));
      draw();
      ctx.restore();
    }
    function branch(x, y, a, b, c, d, e, f, w) {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(a, b, c, d, e, f);
      ctx.stroke();
    }
    // Soft amber late-day light, distant hedges and the same live EQ reaching both edges.
    halo(171, 35, 200, 35, '#f6cc7c54');
    halo(334, 40, 126, 32, '#f0d99842');
    halo(181, 23, 35, 24, '#ffe29a59');
    pen('#f8d992ad');
    oval(181, 24, 5.4, 5.4);
    for (let i = 0; i < 72; i++) {
      const x = i * 6.48,
        y = 43 + 1.1 * sin(i * 0.46);
      pen('#71856553');
      oval(x, y, 6, 2.8 + 2.3 * cos(i * 0.83));
    }
    pen('#162e239e');
    oval(90, 45.5, 88, 2.1);
    oval(268, 45.7, 118, 1.05);
    for (let i = 0; i < 118; i++) {
      const x = i * 3.79 + sin(i * 14),
        h = 1.4 + 1.1 * sin(i * 2.3);
      pen(i % 7 === 0 ? '#c6af704a' : '#0e251cb5');
      line(x, 44, x + wind * 0.7 + sin(i) * 0.85, 44 - h, 0.55);
    }
    // One old spreading tree. Independent boughs share a gust, leaves lag the branches.
    pen(dim);
    path(
      'M60 45 Q68 43 69 37 C69 31 65 26 60 23 L47 17 55 18 65 23 61 12 64 14 68 22 72 26 Q78 22 80 12 L82 15 80 23 91 17 105 16 91 19 80 26 Q72 30 75 40 L83 45 73 44 70 42 67 45Z',
      dark,
    );
    pen(dark);
    branch(71, 29, 72, 21, 72, 16, 66, 10, 1.8);
    branch(68, 30, 65, 24, 44, 28, 38, 20, 0.95);
    branch(78, 25, 89, 24, 98, 32, 105, 15, 1.2);
    branch(78, 23, 91, 16, 80, 12, 99, 10, 1.1);
    pen('#ad975080');
    branch(74, 41, 73, 36, 71, 30, 80, 25, 0.7);
    const crowns = [
      [37, 20, 13, 6],
      [47, 14, 14, 7],
      [59, 12, 13, 6],
      [71, 10, 12, 6],
      [82, 12, 16, 7],
      [98, 16, 15, 6],
      [112, 19, 10, 5],
      [56, 19, 11, 5],
      [89, 17, 12, 5],
    ];
    crowns.forEach(([x, y, rx, ry], j) => {
      const sway = wind * (0.7 + j * 0.085) + sin(t * 1.42 + j) * 0.45;
      over(x + sway, y + 0.32 * sin(t * 1.9 + j), 1, () => {
        pen(j % 2 ? '#112a20' : '#132e23');
        oval(0, 0, rx * 0.88, ry * 0.89, 0.04);
        for (let k = 0; k < 22; k++) {
          const a = (TAU * k) / 22 + j,
            r = 0.72 + 0.22 * sin(k * 8.9 + j),
            u = cos(a) * rx * r,
            v = sin(a) * ry * r;
          pen(k % 4 ? '#0b251cc9' : '#304933ea');
          oval(u, v, 2.8 + sin(k * 22), 1.87 + 0.54 * sin(k + j), a);
          const drift = sin(t * 2.02 + k + j);
          pen(k % 3 ? '#1d3828' : u > 0 ? '#bca56492' : '#73805487');
          oval(u * 1.2 + 0.38 * drift, v * 1.2 + 0.28 * drift, 1.29, 0.65, a + drift * 0.5);
        }
      });
    });
    for (let i = 0; i < 6; i++) {
      const age = (t * 0.082 + i * 0.347) % 1,
        x = 78 + age * 64 + sin(i * 5.7) * 22 + wind * 2.2;
      pen('#ddb361a6');
      oval(x, 15 + 28 * age + 1.3 * sin(t * 1.42 + i), 1.4, 0.56, t * 2 + i);
    }
    for (let i = 0; i < 2; i++) {
      const x = 293 - ((t * 0.95 + 9 * i) % 135),
        y = 10 + 4 * i + sin(t * 0.63 + i);
      pen('#172d21aa');
      const f = 1.48 + 0.83 * sin(t * 2 + i);
      branch(x - 3.1, y - f, x - 2, y - f, x - 1, y - 0.85, x, y, 0.61);
      branch(x, y, x + 1, y - 0.85, x + 2, y - f, x + 3.1, y - f, 0.61);
    }
    // Same five silhouettes in profile. The tiny response on a cheer stays seated.
    const nod = (i) => sin(t * (1.3 + i * 0.13) + i * 1.35) * 0.09 + 0.055 * pulse + 0.33 * cast[i].cheer;
    function profile(i, x, y, direction = 1, angle = 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(direction, 1);
      ctx.rotate(angle);
      pen(dark);
      oval(0, 0, 2.77, 3.27);
      poly(1.9, -1, 3.52, 0.51, 2.12, 0.91);
      if (i === 0) {
        oval(-1.26, -0.75, 2.88, 3.64);
        oval(-3.16, -2.94, 1.86, 1.87);
        oval(-3.3, 1.3, 1.3, 2.77, 0.22);
      }
      if (i === 1) {
        oval(0.1, -2, 3.2, 1.89, -0.11);
        poly(-1, -2, 3.6, -4.72, 1.7, -1.01);
      }
      if (i === 2) {
        oval(-0.99, -0.72, 2.76, 3.47);
        oval(-3.39, 1.57, 1.97, 5.23, -0.39 + 0.2 * wind);
        pen(light);
        oval(-3.76, -1.25, 0.76, 0.81);
        pen(dark);
      }
      if (i === 3) {
        oval(-0.14, -1.84, 3.86, 3.24);
        oval(-2.39, 0.54, 1.97, 2.62);
        oval(2.43, -1.3, 1.52, 1.92);
      }
      if (i === 4) cap(0, -2.32 - cast[i].cheer * 1.4, 1, -0.1 - 0.39 * cast[i].cheer);
      ctx.restore();
      pen(dark);
    }
    for (let i = 0; i < 5; i++) {
      const x = seats[i],
        heat = cast[i].cheer;
      const standing =
        outing === (i === 3 ? 'walk' : i === 4 ? 'fetch' : 'none')
          ? excursion(t - startAt, 0, 1.56, 11.4, 13)
          : 0;
      pen('#081a14aa');
      oval(x, 44.5, 18 - standing * 9, 1.4);
      if (i === spot || heat > 0.01) {
        halo(x, 31, 17, 14, 'rgba(255,214,130,' + (0.15 + 0.34 * heat) + ')');
        star(x, i === 2 ? 7 : 13 - 4 * heat - standing * 6, 1.76 + heat, light);
      }
    }
    // Seated side by side, facing June. Bea leans into the crook of Sol's arm.
    function beneathTree() {
      const look = excursion((t + 9 + breeze) % 31, 10, 11.72, 14.15, 16.4);
      const lean = 1 - look,
        breath = sin(t * 1.12) * 0.13;
      const a = seats[0],
        b = seats[1];
      const ax = a + 3.42 * lean,
        ay = 33.98 + lean * 1.21 + breath;
      const bx = b - 1.06 * lean,
        by = 31.98 + sin(t * 1.26) * 0.21;
      pen(dark);
      // Elbow behind the pair, hand curving round the outside shoulder.
      branch(bx, by + 0.62, bx - 2.73, by + 3.85, ax - 4.21, ay - 3.48, ax - 3.73, ay + 0.56, 2.1);
      line(ax - 3.73, ay + 0.56, ax - 4.34, ay + 3.12, 1.87);
      oval(ax - 4.34, ay + 3.28, 1.03, 1.34);
      oval(b, 41.75, 4.23, 2.31);
      line(b, 41, b + 9, 37.32, 3.14);
      line(b + 9, 37.32, b + 19, 42.85, 2.32);
      line(b + 19, 42.85, b + 21, 42.98, 1.79);
      line(b, 41, b + 7.71, 32.79, 3.4);
      line(b + 7.71, 32.79, b + 13, 42.61, 2.54);
      line(b + 13, 42.61, b + 15.53, 42.72, 1.83);
      line(b, 40.42, bx, by, 6.56);
      line(bx, by, bx - 0.48, by - 4, 2.84);
      over(bx - 0.48 - 0.22 * lean, by - 4.42 + 0.52 * lean, 1, () => {
        const turn = 0.88 - 1.88 * look;
        ctx.rotate(nod(1) - 0.28 * lean - 0.18 * look);
        pen(dark);
        oval(0, 0, 2.77, 3.27);
        poly(1.9 * turn, -1, 3.52 * turn, 0.51, 2.12 * turn, 0.91);
        oval(0.1, -2, 3.2, 1.89, -0.11 * turn);
        poly(-1, -2, 3.6 * turn, -4.72, 2.1, -1.01);
      });
      // Bea sits a little closer to the viewer, feet tucked to one side.
      oval(a, 42.32, 4.38, 2.21);
      line(a, 41.7, a + 6.51, 39.05, 3.48);
      line(a + 6.51, 39.05, a + 11.44, 43.12, 2.51);
      line(a + 11.44, 43.12, a + 14.66, 43.33, 1.86);
      line(a, 41.2, ax, ay, 6.28);
      line(ax, ay, ax + lean * 0.52, ay - 4, 2.6);
      profile(0, ax + lean * 0.73, ay - 4.74, 1, nod(0) + 0.32 * lean - 0.18 * look);
      line(ax - 1.84, ay + 1, a - 4.62, 39.38, 1.98);
      line(a - 4.62, 39.38, a - 7.77, 43.41, 1.75);
      line(a - 7.77, 43.41, a - 10.34, 43.61, 1.42);
      const hand = 125.32,
        h = 38.61 - 1.27 * look - 0.72 * max(cast[0].cheer, cast[1].cheer);
      line(ax + 1.3, ay + 0.35, ax + 1.51, 38.23, 1.86);
      line(ax + 1.51, 38.23, hand, h, 1.71);
      line(bx + 1, by + 0.67, b - 0.46, 37.51, 1.92);
      line(b - 0.46, 37.51, hand, h, 1.76);
      oval(hand, h, 1.36, 1.07);
      pen('#dec27cb8');
      line(hand - 1.17, h - 0.64, hand - 0.75, h + 0.68, 0.79);
    }
    beneathTree();
    // June at the grand. The foot rests at the pedal, the lid pivots at the tail.
    pen(dark);
    const lean = 1.91 + sin(t * 1.27) * 0.87 + pulse * 0.52;
    line(209, 33.4, 222.5, 33.4, 2.72);
    for (const x of [210, 221.5]) line(x, 34, x, 43, 1.75);
    line(216, 31, 225, 31, 3.92);
    line(225, 31, 229, 42, 2.29);
    line(229, 42, 235, 42.7, 1.88);
    line(222, 31, 222, 42, 2.26);
    line(222, 42, 225, 43, 1.66);
    poly(211, 31, 216, 27, 224, 29, 228, 36, 221, 37);
    line(215, 29, 215 + lean, 21, 6.53);
    line(215 + lean, 22, 216 + lean, 18, 2.57);
    profile(2, 216.5 + lean, 16.36, 1, 0.2 + nod(2));
    pen(dark);
    oval(262, 44.52, 31, 1.13);
    path('M231 22 L239 22 L242 20 L282 20 Q291 20 290 24 L289 28 Q271 30 245 30 L242 28 L230 28 Z');
    line(239, 20, 291, 20, 1.39);
    line(290, 20, 245, 5.8, 1.65);
    line(253, 19.9, 257, 9.8, 1.27);
    line(243, 22, 241, 14, 0.95);
    line(241, 14, 245, 14, 0.92);
    for (const x of [242, 249, 285]) {
      poly(x - 1.88, 28, x + 1.88, 28, x + 0.7, 42, x - 0.69, 42);
      oval(x, 42.92, 1.31, 1.08);
    }
    line(252, 30, 252, 40, 1.33);
    line(252, 40, 246, 40, 0.86);
    pen('#f5d28e');
    line(231, 24.4, 240, 24.4, 1.21);
    line(247, 6.91, 287, 19.53, 0.37);
    for (const side of [-1, 1]) {
      const press = side > 0 ? rightKey : leftKey;
      const wrist = 23.53 - (1 - press) * (1.1 + 0.84 * sin(t * 5.1 + side));
      const ex = 221.2 + side * 1.4 + lean,
        hand = 234.2 + side * 2.2 + sin(t * 2.44 + side) * 1.01;
      pen(dark);
      line(216 + lean, 21, ex, 25.99 + side * 0.66, 2.18);
      line(ex, 25.99 + side * 0.66, hand - 1.4, wrist, 1.55);
      line(hand - 1.4, wrist, hand, 23.9, 1.22);
    }
    // Pip fetches the disc, Otis takes a turn along the path. June keeps playing.
    const u = t - startAt,
      game = outing === 'fetch',
      walk = outing === 'walk';
    const flutter = outing === 'flutter' ? excursion(u, 0, 2, 11, 13) : 0;
    const activeTrip = walk || game ? excursion(u, 0, 1.56, 11.4, 13) : 0;
    const cycle = (t + 28 + breeze * 0.6) % 24,
      pet = max(pulseWindow(cycle, 10, 17, 3), cast[4].cheer) * (1 - activeTrip) * (1 - flutter);
    const baseDog = 370 + pet * 10 + wind * 1.6;
    const release = 3.65,
      catchAt = 5.28;
    const flight = clamp((u - release) / (catchAt - release));
    const jump = game ? max(0, 1 - ((u - catchAt) / 0.467) ** 2) : 0;
    const stride = game ? excursion(u, 3.45, 3.81, 5.39, 5.82) : 0;
    const carry = game ? excursion(u, 6.22, 6.68, 8.38, 8.94) : 0;
    const ready = game ? excursion(u, 2.98, 3.52, 3.6, 3.84) : 0;
    const give = game ? excursion(u, 7.9, 8.76, 9.16, 9.72) : 0;
    const out = walk ? excursion(u, 1.83, 5.63, 7.2, 11.13) : 0;
    // The nose and disc share a point through the catch and hand-off.
    const faceDog = game
      ? 1 - 2 * excursion(u, 2.84, 3.34, 5.83, 6.27)
      : walk
        ? 1 - 2 * excursion(u, 5.36, 5.99, 10.3, 11)
        : 1;
    const run = stride + carry;
    const chaseX = (v) =>
      393 -
      50 * past(v, 3.39, 5.79) +
      6 * excursion(v, 4.23, 4.85, 5.26, 5.79) +
      54 * past(v, 6.32, 8.84);
    const dx = game ? chaseX(u) : 354 + 28 * out;
    const dogX = mix(baseDog, dx, activeTrip);
    const gait = game ? (dogX - 343) * 0.53 : walk ? dogX * 0.63 : t * 2.4;
    const pat =
      flutter * (1.52 + sin(u * 2)) + pet * 2.22 + 0.41 * sin(t * 3.5) * (1 - run) + 1.52 * jump + give;
    const dogY = 44 - 9.64 * jump + 1.46 * ready - 0.89 * run * (1 - jump) * abs(sin(gait));
    const noseX = dogX + faceDog * 9.12,
      noseY = dogY - 9.66 - pat;
    const crouch = game
      ? excursion(u, 8.01, 8.81, 9.18, 9.74)
      : walk
        ? excursion(u, 5.58, 6.12, 6.61, 7.14)
        : 0;
    const windUp = game ? excursion(u, 2.74, 3.27, 3.3, release) : 0;
    const send = game ? excursion(u, 3.3, release, 4.21, 4.92) : 0;
    const throwX = 403.1,
      throwY = 23.2;
    function rambler(i) {
      const pip = i === 4,
        acting = pip ? game : walk;
      const x = seats[i],
        size = cast[i].size,
        up = acting ? activeTrip : 0;
      const turn = pip ? -1 : 2 * excursion(u, 1.34, 1.91, 6.83, 7.38) - 1;
      const side = acting ? turn : -1;
      const bow = acting ? crouch : 0;
      const tuck = acting ? sin(Math.PI * up) : 0;
      const here = abs(x - homesOnGrass[i]);
      const phase = (here * Math.PI) / (pip ? 8 : 10.5);
      const step = sin(phase),
        power = sin((Math.PI * here) / (pip ? 16 : 42));
      const lean = pip ? pet * 2.8 + windUp * -2.35 + send * 2.86 : -3 * (1 - up);
      const hipY = 44 - size * (2.55 + up * 12.92 - 3.74 * bow - 0.72 * abs(step));
      const shoulderX = x + side * (lean + tuck * 3.71 + bow * 4.3 + up * 0.59);
      const shoulderY = hipY - size * (8.59 - 2.4 * bow - 1.7 * tuck) + sin(t * 1.6 + i) * 0.19;
      const headX = shoulderX + side * (0.38 + bow * 1.29 + tuck * 0.58);
      const headY = shoulderY - 4.93 * size;
      pen(dark);
      // Plant the support foot, then pass the lifted foot through a bent knee.
      for (const leg of [-1, 1]) {
        const seated = pip ? (leg > 0 ? 12 : 9) : leg > 0 ? 17 : 14;
        const ankleX = x + mix(-seated * size, leg * (1.65 + step * 5.11), up);
        const ankleY = 43 - max(0, leg * cos(phase) * (u < 6 ? 1 : -1)) * power * 2.43;
        const bend = Math.sqrt(
          max(0, (size * 7.18) ** 2 - ((ankleX - x) ** 2 + (ankleY - hipY) ** 2) * 0.25),
        );
        const kneeX = mix(x - size * (leg > 0 ? 7.61 : 5.01), (x + ankleX) * 0.5 + side * bend, up);
        const kneeY = mix(44 - size * (leg > 0 ? 7.82 : 4.21), mix(hipY, ankleY, 0.51), up);
        line(x, hipY, kneeX, kneeY, 3.46 * size);
        line(kneeX, kneeY, ankleX, ankleY, 2.46 * size);
        line(ankleX, ankleY, ankleX + side * 2.7, ankleY + 0.1, 1.91 * size);
      }
      oval(x, hipY, 4.05 * size, 2.48 * size);
      line(x, hipY - 1, shoulderX, shoulderY, 6.38 * size);
      line(shoulderX, shoulderY, headX, headY, 2.56 * size);
      const headTurn = side < 0 ? -1 : 1;
      profile(
        i,
        headX,
        headY,
        pip ? -1 : headTurn,
        nod(i) + 0.15 * tuck + 0.4 * bow + (pip ? -0.23 * jump : 0.04),
      );
      const fore = shoulderX + side * 2.36 - step * 6.18;
      const restX = pip ? x - 7.3 - 9.4 * pet : x - 7,
        restY = pip ? 35.6 - pet * (2.88 + sin(t * 4) * 0.62) : 36;
      let hx = mix(restX, fore, up),
        hy = mix(restY, shoulderY + size * 9.1 - 1.4 * abs(step), up);
      if (acting && pip) {
        const hold = excursion(u, 1.12, 1.68, 3.7, 4.6) + excursion(u, 9.1, 9.74, 11.49, 11.94);
        hx = mix(hx, x - 8.2 + windUp * 4.6, hold);
        hy = mix(hy, 27.34 - 0.52 * windUp, hold);
        hx = mix(hx, throwX + 3.74 - 1.31 * past(u, release, 4.07), send);
        hy = mix(hy, throwY + 0.55 + 1.44 * past(u, release, 4.12), send);
        hx = mix(hx, noseX + 6.74, give);
        hy = mix(hy, noseY + 0.55, give);
      } else if (acting) {
        hx = mix(hx, dogX - 9, bow);
        hy = mix(hy, dogY - 11.3, bow);
      }
      // A planted palm, push to standing, counter-swing and a relaxed throwing elbow.
      const bx = mix(
        x + 8,
        shoulderX - side * (2.34 + bow * 2.94) + step * 5.88 + (pip ? send * 3.9 : 0),
        up,
      );
      line(
        shoulderX,
        shoulderY,
        (shoulderX + bx) * 0.5 - side * 1.48,
        shoulderY + 4.41 * size,
        2.08 * size,
      );
      line(
        (shoulderX + bx) * 0.5 - side * 1.48,
        shoulderY + 4.41 * size,
        bx,
        mix(43.1, shoulderY + 8.57 * size, up),
        1.87 * size,
      );
      const elbowX = (shoulderX + hx) * 0.5 - side * (0.93 + (pip ? 2.15 * windUp : 0));
      const elbowY =
        (shoulderY + hy) * 0.5 +
        max(0.55, 2.78 - 0.25 * abs(hx - shoulderX)) * (1 - (pip ? 0.76 * send : 0));
      line(shoulderX, shoulderY, elbowX, elbowY, 2.13 * size);
      line(elbowX, elbowY, hx, hy, 1.83 * size);
      oval(hx, hy, 1, 1.14);
      return [hx - 3.74, hy - 0.55];
    }
    rambler(3);
    const wrist = rambler(4);
    // Tail, ears, independent paws, a short gathered jump and a soft landing.
    const wag = sin(t * (6.8 + run * 2.3) + flutter * sin(6 * u));
    const pawSpeed = max(
      run,
      walk ? 0.68 * abs(sin(out * Math.PI)) : 0,
      game
        ? 0.6 * excursion(u, 0.12, 0.64, 1.23, 1.81) + 0.62 * excursion(u, 11.49, 11.87, 12.51, 12.96)
        : 0,
    );
    ctx.save();
    ctx.translate(dogX, dogY);
    pen('#0618126a');
    oval(0, 44.34 - dogY, 9 - 3 * jump, 0.95);
    pen(dark);
    for (const limb of [-1, 1]) {
      for (const leg of [-1, 1]) {
        const phase = gait + (limb < 0 ? 2.2 : 0) + (leg < 0 ? Math.PI : 0);
        const hip = limb * 3.56 * faceDog - 0.51;
        const x = hip + leg * 1.01 + sin(phase) * 3.11 * pawSpeed + limb * faceDog * jump * 3.61;
        const y =
          -0.74 -
          1.71 * max(0, cos(phase)) * pawSpeed -
          jump * 3.06 -
          1.46 * ready +
          0.89 * run * (1 - jump) * abs(sin(gait));
        const jx = (x + hip) * 0.5 - limb * faceDog * (1.01 + jump);
        line(hip, -5.67, jx, -3.91 - jump, 1.62);
        line(jx, -3.91 - jump, x, y, 1.26);
        line(x, y, x + faceDog * 1.13, y, 0.98);
      }
    }
    oval(-0.46, -6.23, 3.94 + 1.56 * abs(faceDog) + 0.71 * jump, 2.79, 0.07 * faceDog);
    branch(
      -4 * faceDog,
      -6,
      -9 * faceDog,
      -7,
      (-9 - wag) * faceDog,
      -12,
      (-10 + wag) * faceDog,
      -10 + 2.32 * wag,
      1.46,
    );
    line(2 * faceDog, -6.44, 5 * faceDog, -9.6 - pat, 3.86);
    oval(5.29 * faceDog, -10.1 - pat, 2.65, 2.44);
    oval(7.8 * faceDog, -9.68 - pat, 2.21, 1.27, (-0.12 - pet * 0.23) * faceDog);
    oval(3.51 * faceDog, -9.61 - pat, 1.3, 2.36, (0.6 + 0.13 * wag + run * 0.54) * faceDog);
    pen('#e1b967');
    line(2.89 * faceDog, -9.16 - pat, 5.34 * faceDog, -7.81 - pat, 0.82);
    ctx.restore();
    if (game && u > 0.87 && u < 11.95) {
      const flying = u >= release && u < catchAt,
        held = u >= catchAt && u <= 8.88;
      const x = flying
        ? mix(throwX, chaseX(catchAt) - 12.12, flight)
        : held
          ? noseX + 3 * faceDog
          : wrist[0];
      const y = flying
        ? mix(throwY, 44 - 9.64 - 9.66 - 1.52, flight) - 4 * flight * (1 - flight) * 12.9
        : held
          ? noseY
          : wrist[1];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(flying ? -0.18 + 0.36 * flight : held ? 0.06 * wag : 0.04 - 0.24 * windUp);
      ctx.globalAlpha = excursion(u, 0.87, 1.42, 11.42, 11.95);
      pen('#765623');
      oval(0, 0.49, 4.98, 1.24);
      pen('#f2c66b');
      oval(0, 0, 4.94, 1.07);
      pen('#fff2bf');
      oval(flying ? 2.84 * sin(24 * u) : -0.87, -0.39, 1.62, 0.34);
      if ((!flying && !held) || give > 0.9) {
        pen(dark);
        oval(3.74, 0.47, 0.82, 0.71);
      }
      ctx.restore();
    }
    if (flutter > 0) {
      // A little visitor lands on the dog's nose. His head leads it back up.
      const settle = excursion(u, 3.3, 5.65, 7.03, 7.89);
      const bx = mix(338 + 4.86 * u + 7.8 * sin(u * 2), noseX, settle);
      const by = mix(13 + 1.39 * u + 4.36 * sin(2.4 * u) - 2.66 * max(0, u - 7), noseY - 1.7, settle);
      ctx.save();
      ctx.translate(bx, by);
      ctx.globalAlpha *= flutter;
      ctx.rotate(0.27 * sin(u * 3.2));
      const wing = 0.42 + 0.55 * abs(cos(u * 13 - 2 * settle));
      for (const v of [-1, 1]) {
        pen(v < 0 ? '#f2ce82' : '#ffe6a9');
        oval(v * 1.47 * wing, -1.2, 1.18 * wing, 2.17, v * 0.68 * wing);
        pen('#ca8b47');
        oval(v * 1.09 * wing, 0.94, 0.91 * wing, 1.21, -v * 0.51 * wing);
      }
      pen(dark);
      line(0, -0.64, 0, 0.97, 0.64);
      ctx.restore();
    }

    if (cycle < 11 && !outing) {
      const v = cycle / 11;
      pen(leaf);
      oval(330 + 47 * v + wind * 1.7, 12 + 26 * v + sin(t * 1.9) * 1.62, 1.65, 0.67, t * 3.6);
    }
  }

  // Small floor fixtures behind the band. Long, slow pan, short warm
  // reflections. The solo spots keep their own cues and never strobe.
  function footlights() {
    if (park || boat || interlude || !active || !visible || (vigil && vigil.stand < 1)) return;
    const level =
      visible *
      (1 - 0.91 * easeBack) *
      clamp((energy - 0.17) * 2.2) *
      (fullTilt ? 1 : 0.38 + 0.48 * hard);
    if (level < 0.012) return;
    const swell = footPulse;
    const time = elapsed + (between * 60) / max(1, tempo);
    for (const side of [-1, 1]) {
      const x = 225 + side * 168,
        amber = side < 0;
      const sweep = side * (0.88 + 0.44 * sin(time * 0.67 + 0.94 * side));
      const color = amber ? '#ffce78' : '#9de4da';
      ctx.save();
      ctx.translate(x, 41.2);
      ctx.globalAlpha = clamp(level * (0.56 + 0.44 * swell) * (1 - 0.31 * breath + 0.13 * joy));
      ctx.save();
      ctx.transform(1, 0, sweep, 1, 0, 0);
      const ray = ctx.createLinearGradient(0, -41, 0, 0);
      ray.addColorStop(0, color + '00');
      ray.addColorStop(0.45, color + '0a');
      ray.addColorStop(0.87, color + '15');
      ray.addColorStop(1, color + '2b');
      ctx.fillStyle = ray;
      poly(-1, 0, -17, -41, 17, -41, 1, 0);
      poly(-0.6, 0, -8, -41, 8, -41, 0.6, 0);
      ctx.restore();
      halo(0, -0.8, 23, 5.8, amber ? '#ffcc7359' : '#ace4dc50');
      ctx.fillStyle = amber ? '#ffe7af' : '#d8fff6';
      oval(0, -0.5, 2.25, 0.72);
      ctx.restore();
    }
    if (swell > 0.01) {
      ctx.save();
      ctx.globalAlpha = level * swell;
      halo(100, 38, 44, 17, '#ffcb7436');
      halo(300, 39, 39, 14, '#b5e0d92c');
      ctx.restore();
    }
  }

  function backline() {
    halo(225, 39, 237, 33, 'rgba(233,201,130,' + (0.18 + 0.08 * visible * energy) + ')');
    const g = ctx.createLinearGradient(0, 12, 0, ground);
    g.addColorStop(0, '#f7dfa1');
    g.addColorStop(0.67, '#e5c27d');
    g.addColorStop(1, '#a7c0a2');
    ctx.strokeStyle = '#f1db992e';
    line(1, ground, 449, ground, 0.64);
    if (!park && visible > 0.01) {
      // Fade older contours to jade. This is a projection of the same EQ
      // behind the stage, with no synthetic waves or extra animation clock.
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.78;
      for (let row = depthRows - 1; row >= 0; row--) {
        const dx = 3.15 + row * 2.1,
          dy = dx / Math.sqrt(3);
        const at = ((trailTop + row) % depthRows) * count;
        ctx.strokeStyle = row > 2 ? '#a6d7bc' : '#efce87';
        ctx.globalAlpha = visible * (0.178 - 0.023 * row);
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const ax = ((i + 0.5) * 450) / count + dx,
            ay = 41.02 - 23 * Math.pow(trail[at + i], 1.42) - dy;
          if (!i || trail[at + i] < 0.075) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) * 450) / count;
      const v = clamp(bars[i] + (park ? 0 : attackGlow * 0.07 * Math.sqrt(bars[i]))),
        h = 0.28 + Math.pow(v, 1.42) * (park ? 13 : 23);
      if (!park && v > 0.012) {
        // Six earlier readings live behind each band. All depth edges run at
        // thirty degrees, including the thin gold reflections towards the rail.
        const u = x - 0.83,
          w = 1.66,
          rise = 1 / Math.sqrt(3),
          depth = 1.74,
          dy = depth * rise;
        const floor = 41.3,
          y = floor - h;
        ctx.strokeStyle = '#eed796';
        ctx.globalAlpha = 0.22 * v;
        line(x, floor + 0.4, x - 9.7, floor + 0.4 + 9.7 * rise, 1.14);
        ctx.globalAlpha = 0.115 * v;
        line(x - 9.7, floor + 0.4 + 9.7 * rise, x - 15, floor + 0.4 + 15 * rise, 0.8);
        ctx.fillStyle = '#9a865b';
        ctx.globalAlpha = 0.2 + 0.23 * v;
        poly(u + w, y, u + w + depth, y - dy, u + w + depth, floor - dy, u + w, floor);
        ctx.fillStyle = g;
        ctx.globalAlpha = 0.24 + 0.49 * v;
        ctx.fillRect(u, y, w, h);
        ctx.fillStyle = '#ffebb4';
        ctx.globalAlpha = 0.21 + (0.55 + 0.17 * footPulse) * v;
        poly(u, y, u + depth, y - dy, u + w + depth, y - dy, u + w, y);
        continue;
      }

      ctx.strokeStyle = g;
      ctx.globalAlpha = park ? 0.18 + 0.17 * v : 0.23 + 0.43 * v;
      line(x, 42, x, 42 - h, 2.15);
      if (v > 0.32) {
        ctx.globalAlpha = (park ? 0.31 : 0.66) * v;
        line(x - 0.48, 39 - h, x + 0.48, 39 - h, 0.82);
      }
      ctx.globalAlpha = 0.095 * v;
      line(x, 46, x, 46 + h * 0.21, 1.7);
    }
    ctx.globalAlpha = 1;
  }
  function star(x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    poly(
      -r,
      0,
      -r * 0.22,
      -r * 0.21,
      0,
      -1.25 * r,
      r * 0.22,
      -r * 0.21,
      r,
      0,
      r * 0.22,
      r * 0.21,
      0,
      r * 1.25,
      -r * 0.22,
      r * 0.21,
    );
    ctx.restore();
  }
  function cap(x, y, turn, rotation, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(turn * scale, scale);
    ctx.fillStyle = ctx.strokeStyle = '#051511';
    oval(0, -0.45, 3.85, 2.46, 0.02);
    line(1, 0.12, 5.82, -0.52, 1.32);
    ctx.strokeStyle = '#efc679';
    line(-3.11, -0.12, 1.45, -0.28, 1.14);
    ctx.restore();
  }
  // One shared visit at a time. Travel and contact are in stage coordinates.
  let visit = null,
    again = 0,
    encoreAt = 0,
    roundTrip = 0,
    meetCount = 0;
  // A private club set for our five. No song timestamps or scripted audio.
  let crew = false,
    clubBeat = 0,
    heat = 0,
    breakAt = -1;
  function house(dt, onBeat, rate) {
    // Keep blocking monotonic across the beat tracker's small phase corrections.
    clubBeat += dt * clamp(rate / 60, 1.55, 2.56);
    heat = approach(heat, smooth((energy - 0.21) / 0.51), dt, 3.7);
    const b = clubBeat % 32;
    if (onBeat && choice) {
      cast[choice.i].delight = 1;
      choice = null;
    }
    if (onBeat && b > 7.4 && b < 9.45 && breakAt !== Math.floor(clubBeat / 32)) {
      breakAt = Math.floor(clubBeat / 32);
      bond(2, 4, 0.09);
      cast[2].delight = cast[4].delight = 0.9;
    }
  }
  function clubFloor(people) {
    const b = clubBeat % 32,
      cycle = Math.floor(clubBeat / 32),
      take = (cycle + opening) % 4;
    const lift = visible * heat;
    const trade = pulseWindow(b, 3.05, 7.62, 0.55) + pulseWindow(b, 9.21, 13.83, 0.65);
    const response = take === 3 ? 1 - trade : trade;
    const line = smooth(vocal.breath) * 0.28;
    const together = excursion(b, 2, 7.12, 9.34, 14.12);
    const breakOut = excursion(b, 11.12, 16, 23.08, 27.6) * (take === 2 ? 0 : 1);
    const lock = pulseWindow(b, 16.1, 23.17, 1.05);
    const slap = take !== 2 && take !== 0 ? pulseWindow(b, 7.66, 8.47, 0.24) : 0;
    const gather = pulseWindow(b, 26.86, 28.24, 0.56);
    // A chest-high call, a reply, and a shared landing after the build.
    const jumpAt = take === 2 ? 29.15 : 28.25,
      flight = clamp((b - jumpAt) / 1.12);
    const jump = 4 * flight * (1 - flight) * lift;
    const drop = smooth((energy - 0.11) / 0.39);
    for (const d of people) {
      const { i, a, accent: z } = d,
        first = i === 1,
        vocals = i === 2 || i === 4,
        front = i === 2;
      const dir = i === 1 || front ? 1 : -1;
      const offset = i === 1 ? 0.165 : i === 4 ? 0.05 : 0;
      const beat = clubBeat - offset,
        pop = (1 + cos(beat * TAU)) * 0.5;
      const slam = lift * clamp(0.54 * pop + 0.23 * kit.accent + 0.23 * pulse + 0.21 * a.cheer);
      const shout = front ? 1 - response : response;
      const kick = pulseWindow(b, 14.55, 16.38, 0.67) + pulseWindow(b, 23.36, 24.92, 0.52);
      d.turn = dir;
      d.t = 0;
      d.run = d.bend = 0;
      d.duet = null;
      if (i === 0) {
        d.x = 76;
        d.y = 41.8;
        d.zoom = 0.96;
        d.turn = 1;
        z.kit = visible;
        d.reply = max(kick, gather) * lift;
        continue;
      }
      const runout = sin(breakOut * Math.PI),
        swing = sin(beat * Math.PI);
      const wind = clamp(1.4 * gather + 0.36 * (1 - drop));
      const up = jump * (vocals ? 6.65 : first ? 3.8 : 4.55) * (take === 2 && !vocals ? 0.15 : 1);
      if (vocals) {
        const share = clamp(0.15 + shout * 0.63 + line + slap * 0.28 + kick * 0.32 + a.cheer * 0.6);
        const center = front ? (take === 2 ? 188 : 209) : take === 2 ? 323 : 229;
        const mark = front ? 192 : 364,
          wing = front ? (take === 2 ? 199 : 123) : 342;
        const x = mix(mix(mark, center, together), wing, breakOut);
        const depth =
          (front ? 1 : -1) * (front ? runout : sin(together * Math.PI)) * (b < 9.34 || b > 22 ? -1 : 1);
        const from = front ? 1 : -1;
        d.x =
          x +
          ((1 - together) * (3.22 * swing + 5.12 * from * slam) +
            1.8 * from * sin(beat * 0.5) * (1 - slap)) *
            drop;
        d.y = 45.5 + depth * 5.6;
        d.zoom = 1.04 + depth * 0.095;
        const run = clamp(abs(depth) * 1.28 + (front ? 0 : runout * 0.27));
        const gait = (x - mark) / 12.2;
        const rush = lift * pulseWindow(b, 1.46, 3.54, 0.55);
        d.rap = {
          share,
          shout,
          slam,
          swing,
          wind,
          up,
          run,
          gait,
          slap,
          raise: together,
          jump,
          kick,
          rush,
          call: pop,
          drop,
          beat,
          swap: front ? 1 : -1,
        };
        z.mic = 0;
        d.a.expression = shout > 0.55 ? 'calling' : 'answering';
      } else {
        d.x =
          mix(first ? 131 : 289, first ? 193 : 247, breakOut) +
          dir * (2.38 * swing + 1.84 * slam) * (1 - lock);
        d.y = 42.1 + (first ? -1 : 1) * runout * 4.2;
        d.zoom = 0.99 + (first ? -0.075 : 0.065) * runout;
        z.solo = visible;
        z.kick = 0;
        const attack = first ? pulseWindow(b, 18.04, 20.7, 0.63) : pulseWindow(b, 15.92, 18.4, 0.57);
        const chorus = pulseWindow(b, 20.54, 23.13, 0.77);
        d.jam = {
          pack: visible,
          paired: lift,
          accent: attack + 0.24 * slam,
          join: max(chorus, jump, gather * 0.66),
          first,
          beat: beat + (first ? 0.84 : 0),
        };
        const side = (b > 20 ? -1 : 1) * dir;
        d.walk = {
          moving: runout * 0.84,
          lane: first ? -runout : runout,
          dir: side,
          step: ((b > 20 ? 2 - breakOut : breakOut) * (first ? 62 : 42)) / 12.2,
        };
        d.axe = { up, slam, wind, beat, lock };
      }
    }
  }
  function houseLight(people) {
    const [kit, bass, june, lead, spark] = people;
    for (const d of [june, spark]) {
      const { share } = d.rap;
      ctx.save();
      ctx.globalAlpha *= visible * (0.23 + 0.72 * share) * (0.36 + 0.64 * heat);
      halo(d.x, 22, 39, 34, d.i === 2 ? 'rgba(255,206,126,.57)' : 'rgba(180,227,230,.50)');
      halo(d.x, d.y, 31, 5.7, 'rgba(255,224,168,.54)');
      ctx.restore();
    }
    const v = lead.axe.lock;
    if (v > 0.03) halo((bass.x + lead.x) * 0.5, 22, 66, 32, 'rgba(207,236,220,' + 0.24 * v * heat + ')');
    leadLight(lead, (0.2 + 0.56 * v) * heat * visible);
  }

  function clearFloor() {
    visit = null;
    again = 7 + 2 * opening;
    encoreAt = 2 + opening;
    roundTrip = meetCount = 0;
  }
  function visitReady() {
    return (
      !boat &&
      !park &&
      !hipHop &&
      !prank &&
      mode !== 'slow' &&
      (!vigil || vigil.stand === 1) &&
      pairs.every((p) => !p.linked && p.closeness < 0.04)
    );
  }
  function stageVisits(dt, beat, onBeat) {
    if (visit) {
      const e = visit;
      e.u += dt * clamp(tempo / 60, 1.65, 2.42);
      if (!visitReady() || (e.partner === 4 && keys.fade > 0.02)) {
        // Recover from a change of scene without leaving a hand in midair.
        e.cancel = true;
      }
      e.weight = clamp(e.weight + dt * (e.cancel ? -1.7 : 3.5));
      if (!e.cancel && !e.answered && e.u >= e.meet + (e.dual ? 2.35 : 0.02)) {
        e.answered = true;
        const a = cast[1],
          b = cast[e.partner];
        a.delight = max(a.delight, 0.82);
        b.delight = max(b.delight, 0.84);
        bond(1, e.partner, e.cheered ? 0.18 : 0.09);
        a.lastResponse = e.partner;
        b.lastResponse = 1;
      }
      if (e.u >= e.end || (e.cancel && !e.weight)) {
        visit = null;
        again = beat + (roundTrip === 1 ? 10 : 25) + 3 * ((opening + roundTrip) % 5);
        nextExchange = max(nextExchange, beat + 5);
      }
      return;
    }
    if (
      lowKey ||
      elapsed < requestedUntil ||
      !onBeat ||
      beat % 2 ||
      !visitReady() ||
      exchange ||
      choice ||
      (scene && !scene.byEar)
    )
      return;
    const dual = beat >= encoreAt && scene?.act === 'solo' && scene.byEar && lamp > 0.52;
    const sharedBeat = featuredRiff && vocal.on && voiceFloor > 0.8;
    if (!dual && (beat < again || vocal.big || (lamp > 0.37 && !sharedBeat))) return;
    if (dual && roundTrip && beat < again - 14) return;
    // Sol can meet June's free hand without displacing the stand. When Spark
    // is off the piano, he can take the long way around the other two.
    const guest =
      !dual &&
      !letters?.away &&
      !keys.fade &&
      !keys.on &&
      ((meetCount + opening) % 3 === 2 || (!vocal.on && meetCount % 2 === 0));
    const drums =
      !dual && !guest && kit.fade > 0.85 && (meetCount % 2 === 1 || cast[1].lastResponse === 2);
    if (!dual && !guest && !drums && cast[1].lastResponse === 2 && beat < again + 18) return;
    const partner = dual ? 3 : guest ? 4 : drums ? 0 : 2,
      meet = dual ? 6 : guest ? 9 : 4;
    visit = {
      dual,
      partner,
      meet,
      u: 0,
      weight: 0,
      answered: false,
      cheered: false,
      side: (roundTrip + opening) % 2 ? 1 : -1,
      from: cast.map((a) => a.x),
      middle: guest ? 168 : 212,
      end: dual ? 20 : guest ? 21 : drums ? 13 : 11,
    };
    if (dual) encoreAt = beat + 78 + 8 * ((opening + roundTrip) % 4);
    else meetCount++;
    roundTrip++;
  }
  function pace(v) {
    // Cruise through the middle of each journey, ease into the stop.
    const t = clamp(v);
    return t < 0.16 ? (t * t) / 0.2688 : t > 0.84 ? 1 - (1 - t) ** 2 / 0.2688 : (t - 0.08) / 0.84;
  }
  function onFloor(people) {
    const e = visit;
    if (!e || !e.weight) return;
    const { dual, partner, u, meet, end, middle } = e;
    const w = smooth(e.weight) * smooth(visible);
    const arrival = meet - 0.56,
      depart = end - arrival;
    const outbound = u < meet,
      frac = pace((outbound ? u : end - u) / arrival);
    const touch = pulseWindow(u, meet - 0.62, meet + 0.78, 0.35);
    const paired = pulseWindow(u, meet - 0.76, depart + 0.12, 0.78) * w;
    // Small nod from the kit, followed by the leader's answer.
    const response = pulseWindow(u, meet + 0.65, meet + 2.24, 0.43) * w;
    people[0].reply = response;
    if (partner === 0)
      people[0].reply =
        w * max(pulseWindow(u, meet - 1, meet + 0.4, 0.35), pulseWindow(u, meet + 2, meet + 4.45, 0.6));
    if (dual) people[2].present = w * pulseWindow(u, 1.2, 5.83, 0.88) * (1 - vocal.swell);
    for (const i of [1, partner]) {
      const d = people[i],
        first = i === 1,
        face = first ? 1 : -1;
      if (partner === 0 && !first) continue;
      const goal = dual ? (first ? 263 : 310) : partner === 0 ? 130 : middle - face * 10;
      const fixed = partner === 2 && !first;
      const path = fixed ? 0 : goal - e.from[i],
        side = Math.sign(path) || face;
      const amount = frac * w,
        travel = abs(path);
      const passing = travel > 54;
      const lane = passing ? (outbound ? e.side : -e.side) * sin(frac * Math.PI) * w : 0;
      const moving = smooth(min(frac, 1 - frac) * 9) * w * min(1, travel / 25);
      const step = ((outbound ? frac : 2 - frac) * travel) / 12.2;
      const point = dual ? 0 : w * pulseWindow(u, meet - (first ? 2.32 : 1.53), meet + 1.28, 0.46);
      d.x = mix(d.x, goal, amount);
      d.y += lane * 5.65;
      d.zoom *= 1 + lane * 0.106;
      if (!fixed && !(dual && !first)) {
        if (moving > 0.18) d.turn = side * (outbound ? 1 : -1);
        else if (amount > 0.18) d.turn = face;
      }
      if (dual && !first) d.turn = -1;
      if (partner === 0 && ((amount > 0.18 && outbound) || paired > 0.3)) d.turn = -1;
      if (fixed && !d.accent.mic && amount > 0.23) d.turn = -1;
      d.walk = { moving, step, dir: side * (outbound ? 1 : -1), lane };
      if (partner === 0) {
        d.tap = paired;
      } else if (!dual) {
        d.hi = { point, touch: touch * w, side: face, x: middle, y: 11.3, reply: response };
      } else {
        // Trade two-beat phrases, then lift both necks on the shared downbeat.
        const v = u - meet,
          answer = pulseWindow(v, 1.9, 4.05, 0.52);
        const join = pulseWindow(v, 4.68, 7.69, 0.85);
        const accent = first ? answer : pulseWindow(v, -0.15, 1.95, 0.55);
        const pack = first ? pulseWindow(u, arrival - 1.3, depart + 0.78, 1.06) * w : paired;
        d.jam = { pack, paired, accent, join, first, beat: v + (first ? 2 : 0) };
        if (!first) d.accent.solo = max(d.accent.solo, paired);
        if (first) {
          d.accent.solo = pack;
          if (pack > 0.18) d.turn = 1;
        }
      }
    }
  }

  function stageBusiness(people) {
    if (!scene) return;
    const { act, u, to } = scene;
    const pip = people[4],
      otis = people[3];
    if (act === 'hat') {
      const going = u < 2.42;
      const v = going ? (u - 1.06) / 1.36 : (u - 5.28) / 1.41;
      if (v < 0 || v > 1) return;
      const a = going ? pip : otis,
        b = going ? otis : pip;
      const x = mix(a.top.x, b.top.x, v),
        y = mix(a.top.y, b.top.y, v) - 7.65 * 4 * v * (1 - v);
      halo(x, y, 10, 6, 'rgba(242,216,144,.31)');
      cap(x, y, 1, TAU * v * (going ? -1 : 1), 1.09);
      for (let j = 1; j <= 2; j++)
        star(
          x + (going ? 1 : -1) * j * 4.5,
          y + j * 0.76,
          (1.5 - 0.43 * j) * sin(v * Math.PI),
          '#eed091',
        );
    }
    if (act === 'heart') {
      if (u < 0.56 || u > 6.05) return;
      const v = smooth((u - 1.35) / 2.75);
      const x = mix(pip.x - 9, to.cx, v),
        y = mix(16, 9, v) - sin(Math.PI * v) * 4.8 + sin(4 * u) * 0.68;
      const r = pulseWindow(u, 0.56, 6.05, 0.72) * (1 + 0.081 * sin(u * TAU));
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(r, r);
      halo(0, 0, 12, 10, 'rgba(248,172,103,.48)');
      ctx.beginPath();
      ctx.moveTo(0, 3.7);
      ctx.bezierCurveTo(-9, -2, -2, -5.8, 0, -2);
      ctx.bezierCurveTo(2, -5.8, 9, -2, 0, 3.7);
      ctx.fillStyle = '#ffcf89';
      ctx.fill();
      ctx.restore();
      if (v > 0 && v < 1)
        for (let h = 1; h <= 3; h++)
          star(x + h * 4, y + sin(u * 6 + h) * 1.3, 1.32 - 0.24 * h, '#e4bd78');
    }
  }
  // Otis pulls a little guitar out of the silhouette and leans into a solo.
  function guitar(sx, sy, turn, g, angle, w, bass) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(turn, 0.94 + 0.06 * g);
    ctx.globalAlpha = g;
    ctx.rotate(angle);
    if (bass) ctx.scale(1.14, 1);
    ctx.strokeStyle = '#091713';
    ctx.fillStyle = '#04130f';
    oval(-3, 0, 4.64, 4.1);
    oval(0.86, 0, 3.14, 3.5);
    line(0, 0, 14.7, 0, 1.87);
    line(13.6, 0, 16.7, 0, 2.47);
    ctx.strokeStyle = '#e0b56d';
    line(-1, 0, 13, 0, 0.54);
    for (let i = 0; i < 3; i++) line(13.49 + i * 1.36, -1.23, 13.49 + i * 1.36, -2.13, 0.61);
    ctx.beginPath();
    ctx.arc(-2.4, 0, 2.7, 1.36, 3.62);
    ctx.lineWidth = 0.54;
    ctx.stroke();
    if (w > 0.02) {
      ctx.globalAlpha *= w;
      ctx.strokeStyle = '#b8eee5';
      line(2.4, -0.75, 13, -0.75, 0.5);
      ctx.strokeStyle = '#ffe0a2';
      line(-3, -1, -3, 1, 0.76);
      ctx.beginPath();
      ctx.arc(-3, 0, 4.15, 3.25, 4.95);
      ctx.lineWidth = 0.64;
      ctx.stroke();
    }
    ctx.restore();
  }
  function positions() {
    const dancers = cast.map((a, i) => {
      const p =
          phase +
          a.offset * 0.52 +
          0.29 * sin(phase * 0.125 + i * 1.86) +
          [0.12, -0.21, 0.035, 0.21, 0.38][i] +
          (i === 1 ? 0.38 * (1 - a.ease) * sin(phase * 0.5) : 0),
        lead = sin(p * 0.5 + i * 0.9);
      const shift = visible * (1 + 2 * a.spark) * lead;
      let x = a.x + shift,
        bend = 0,
        run = 0,
        turn = i % 2 === 0 ? 1 : -1,
        y = ground;
      if (i === 4 && !prank) {
        turn = curious > 0.87 && soft < 0.18 ? 1 : -1;
        bend = 0.42 * smooth((curious - 0.85) / 0.15) * (1 - soft) * (0.64 + 0.35 * cos(p));
      }
      const pair = pairs[i >> 1],
        t = pair?.closeness || 0;
      const theta = phase * 0.237 + (i >> 1) * 2.5;
      const flourish = t * smooth((t - 0.89) / 0.1) * max(0, cos(theta * 0.49)) ** 8;
      if (t > 0) {
        const gap = 8.24 + 2.2 * (1 + cos(theta)) - flourish * 0.7,
          middle = pair.cx + sin(theta) * 6;
        x = mix(x, middle - turn * gap, t);
        y -= t * (0.8 + turn * 0.64 * sin(theta));
      }
      if (i === 4 && prank) {
        const s = prank.t;
        if (s < 1.45) {
          x = mix(prank.origin, 420, smooth(s / 1.45));
          turn = 1;
          run = sin((Math.PI * s) / 1.45);
        } else if (s < 2.18) {
          x = 420;
          turn = -1;
          bend = sin((Math.PI * (s - 1.45)) / 0.73);
        } else if (s < 4.72) {
          x = mix(420, 44, smooth((s - 2.18) / 2.54));
          turn = -1;
          run = clamp(min((s - 2.18) * 4, (4.72 - s) * 4));
        } else {
          x = mix(44, a.x, smooth((s - 4.72) / 1.88));
          turn = 1;
          run = clamp(min((s - 4.72) * 5, (6.6 - s) * 5));
        }
        y += 4 * run;
      }
      const accent = accentFor(i);
      if (scene) {
        const u = scene.u;
        x += accent.glide * (sin(1.24 * u) * 11 + 4);
        x += accent.spin * 5 * sin(0.5 * accent.turning);
        if (accent.spin > 0.1) turn = cos(accent.turning) >= 0 ? 1 : -1;
        if (scene.act === 'freeze' && i === 4) {
          x = mix(x, scene.anchor, pulseWindow(u, 0, 8, 1.58));
          turn = -1;
        }
        if (scene.act === 'hat' && i === 3) turn = 1;
        if (scene.act === 'hat' && i === 4) turn = -1;
        if (i === 4 && scene.act === 'heart') turn = -1;
        if (a.watch > 0.05 && t < 0.2 && i !== 4) turn = homes[scene.i] > x ? 1 : -1;
      }
      if (i === 4 && keys.fade) {
        const k = smooth(keys.fade);
        accent.piano = k;
        x = mix(x, 360, k);
        if (k > 0.09) turn = 1;
        bend *= 1 - k;
        accent.clap *= 1 - k;
        accent.kick *= 1 - k;
      }
      if (i === 0 && kit.fade) {
        const w = smooth(kit.fade);
        accent.kit = w;
        accent.kick *= 1 - w;
        accent.clap *= 1 - w;
        x = mix(x, homes[0], w);
      }
      if (i === 2 && vocal.fade) {
        const w = smooth(vocal.fade);
        accent.mic = w;
        // Keep the feet and stand planted in stage coordinates while she sways.
        x = mix(x, 222, w);
        if (w > 0.16) turn = 1;
        accent.spin *= 1 - w;
        accent.clap *= 1 - w;
        accent.kick *= 1 - w;
      }
      if (vigil && vigil.stand < 1) {
        const q = listeningPose(i);
        x = mix(x, homes[i] + [7, -6, -8, -13, -7][i], q);
        y = mix(y, ground, q);
        if (q > 0.72) turn = i === 0 || i === 2 ? 1 : -1;
      }
      const duet = exchangePose(i);
      if (duet && duet.weight > 0.35 && handsFree(i)) turn = duet.side;
      const d = { a, i, x, y, p, theta, turn, t, run, bend, flourish, accent, duet };
      mark(d);
      return d;
    });
    if (crew) clubFloor(dancers);
    else onFloor(dancers);
    return dancers;
  }
  function trick() {
    if (!prank) return null;
    const s = prank.t;
    if (s < 1.54 || s > 5.62) return null;
    const u = smooth((s - 2.12) / 2.72);
    const x = s < 2.12 ? 412 : mix(412, 35, u);
    const y =
      s < 2.12
        ? mix(38, 21, smooth((s - 1.54) / 0.58))
        : s > 4.84
          ? mix(21, 42, smooth((s - 4.84) / 0.78))
          : prank.skip
            ? 28 - 22 * abs(sin(u * Math.PI * 5))
            : 21 - 17 * sin(u * Math.PI);
    halo(x, y, 11, 10, 'rgba(255,204,94,.62)');
    ctx.fillStyle = '#ffe3a1';
    oval(x, y, 1.88, 1.88);
    if (s > 2.12 && s < 4.84)
      for (let i = 1; i <= 3; i++) {
        ctx.globalAlpha = 0.64 - i * 0.13;
        oval(x + i * 3.65, y + 0.22 * i * i, 1.25 - i * 0.24, 1.25 - i * 0.24);
      }
    ctx.globalAlpha = 1;
    return { x, y };
  }
  // Draw the near and far limbs as linked segments. Contact points for a duet
  // are shared in stage coordinates, so unequal heights still meet at the hand.
  function person(d, light) {
    const { a, i, x, y, p, theta, turn, t, run, bend, flourish } = d;
    const z = d.accent,
      soloBeat = d.jam?.first ? d.jam.beat : (scene?.u || 0) + between;
    const seated = z.kit || 0,
      drumBeat = kit.beat;
    const grand = z.piano || 0,
      bar = TAU * keys.beat;
    const hammer = interlude
      ? 0.15 + 0.1 * cos(bar * 0.5) + 0.24 * keys.hit
      : (0.5 + 0.5 * cos(bar)) * 0.69 + 0.31 * keys.hit;
    const throwBack = interlude ? 0 : max(0, -cos(bar * 0.25)) ** 12 * (0.67 + 0.33 * keys.force);
    const strut = grand * throwBack;
    const mic = z.mic || 0,
      peak = mic ? smooth(vocal.swell) : 0;
    const steps = mic ? micDance(peak) : null;
    let stand;
    const street = crew ? null : streetPose(d),
      blend = (street?.weight || 0) * (1 - seated) * (1 - mic);
    const hit = (side) =>
      max(
        max(0, side * sin(drumBeat * TAU)) ** 2,
        side === kit.side ? kit.accent : 0,
        0.35 * (phrase.fill || 0),
      );
    function beatKit() {
      ctx.save();
      ctx.globalAlpha *= seated;
      ctx.fillStyle = '#061613';
      ctx.strokeStyle = '#061613';
      for (const side of [-1, 1]) {
        const x = side * 8.6,
          y = side < 0 ? -14 : -12;
        line(x, y, x, -1, 1.22);
        line(x, -4, x + side * 3, 0, 1);
        ctx.fillRect(x - 4, y, 8, 4);
        oval(x, y + 4, 4, 1.15);
        ctx.fillStyle = '#c09e63';
        oval(x, y, 4.38, 0.84);
        ctx.fillStyle = '#061613';
      }
      line(14, 0, 14, -21, 0.98);
      line(14, -4, 11, 0, 0.86);
      line(14, -4, 17, 0, 0.86);
      ctx.fillStyle = '#e4bf75';
      oval(14, -20.8, 5.5, 0.93, -0.09 + hit(1) * (0.17 + 0.21 * kit.push));
      ctx.fillStyle = '#071915';
      oval(0, -6.35, 6.26, 6.26);
      ctx.strokeStyle = '#957e51';
      ctx.beginPath();
      ctx.arc(0, -6.35, 5.35, 0, TAU);
      ctx.lineWidth = 0.71;
      ctx.stroke();
      ctx.fillStyle = '#957e51';
      oval(1.6, -5.34, 1, 1);
      ctx.restore();
    }
    const wink = z.show * sin(soloBeat * TAU);
    const together = d.jam?.paired || 0;
    const powerLead =
      z.solo *
      max(
        together,
        (1 - 0.93 * easeBack) * clamp(lamp * (0.71 + 0.29 * drive) + (featuredRiff ? 0.54 * drive : 0)),
      );
    const riff = z.solo ? riffPose(soloBeat, powerLead) : null;
    if (riff && d.jam) {
      const { beat, join, accent } = d.jam;
      riff.dig = mix(riff.dig, 0.43 + 0.48 * accent - 0.4 * join, together);
      riff.reach = mix(riff.reach, join, together);
      riff.angle = mix(
        riff.angle,
        -0.24 - 0.6 * join - 0.21 * accent - 0.09 * cos(beat * Math.PI),
        together,
      );
      riff.pick *= 1 + accent * 0.44;
    }
    const guitarKick = z.solo * z.kick * (1 - powerLead) * (1 - easeBack),
      bowed = z.bow + 0.57 * z.shy;
    const pairLean = z.dip * (i % 2 === 0 ? -1 : 0.47);
    const flourishTilt = z.spin * sin(z.turning) * 0.36;
    const headTurn = z.shy * 0.51 + bowed * 0.32 - 0.39 * z.show - 0.13 * z.glide - 0.18 * z.spin;
    const looking = scene && a.watch ? Math.sign(homes[scene.i] - x) * a.watch : 0;
    const behind = d.walk?.lane < -0.45,
      ink = behind ? '#26433a' : i === 4 ? '#061412' : '#071916',
      shade = behind ? '#304b41' : '#172c26',
      size = a.size * d.zoom;
    const sit = listeningPose(i),
      f = visible * (1 - sit);
    const time = vigil?.time || 0,
      arm = vigil?.holder === i ? smooth(vigil.hand) * sit : 0;
    // During a loose passage, one foot takes the weight as the other
    // taps. Preserve the mic, piano, kit, partner and all promised contacts.
    const easy =
      easeBack *
      f *
      (1 -
        max(
          t,
          run,
          seated,
          grand,
          blend,
          a.cheer || 0,
          d.walk?.moving || 0,
          d.hi ? 1 : 0,
          d.duet ? 1 : 0,
          d.jam ? 1 : 0,
          scene && !scene.byEar ? 1 : 0,
        ));
    const settle = clamp(easy) * (1 - 0.91 * peak);
    const sway = sin(p * 0.5 + 0.13 * i),
      tap = 0.5 + 0.5 * cos(p);
    const effort = clamp(a.spark * (1 - 0.24 * a.tired) + a.accent * 0.23),
      slam = hard * effort * (1 - t) * f * (1 - 0.83 * max(a.take, a.watch, z.clap));
    const surprise = sin(Math.PI * a.flinch),
      shuffle = sin(prank?.t * 17 || 0) * run;
    const beat = cos(p),
      lift = max(0, -beat),
      base = f * (1 - t);
    const armHigh = base * (0.12 + a.spark * 0.62 + 0.16 * a.expressionLift) + slam * 0.31;
    const bounce =
      (0.5 + 0.5 * beat) * base * (0.48 + 2.7 * effort) +
      pulse * 0.74 * base +
      z.shy * 2.12 +
      bowed * 1.64 +
      z.dip * 1.3;
    const jump =
      (1 - blend) * max(0, -cos(p) - 0.46) ** 1.6 * slam * (a.style === 2 ? 14 : 5) +
      surprise * 2 +
      run * abs(shuffle) * 1.8 +
      guitarKick * 3.2 +
      z.clap * z.kick * 0.83;
    const rocking = sin(phase * 0.5 + i * 1.53) * f;
    const hardNod = slam * (0.5 + 0.5 * sin(p - 0.5));
    let lean =
      turn * (2.1 * hardNod + 1.6 * t + 3.35 * run + 3 * bend) +
      rocking * (1 - t) * 1.5 +
      1.2 * turn * surprise +
      turn * (bowed * 4.1 - z.glide * 2.8 - 2.8 * z.solo + pairLean * 5.74) +
      1.95 * wink +
      0.7 * looking;
    let hipX = rocking * 1.3 + turn * t * 0.6,
      hipY = -14.4 + bounce + bend * 4 + 0.5 * t * cos(theta * 2) - jump;
    let shoulderX = hipX + lean,
      shoulderY =
        hipY - 9.25 + hardNod * 1.9 + run * 0.87 + 3.22 * bend + 2.44 * bowed + abs(pairLean) * 1.23;
    let headX =
      shoulderX +
      turn * (0.66 + 2.63 * hardNod + run + 1.05 * bend) +
      0.42 * rocking +
      looking * 0.63 +
      turn * (1.58 * bowed + 2.45 * pairLean);
    let headY = shoulderY - 4.87 + 2.4 * hardNod + bowed * 2.1 + z.shy;
    let nod =
      turn * (0.05 + 0.9 * hardNod + 0.31 * bend + 0.23 * run - 0.16 * t) +
      0.15 * rocking +
      0.09 * surprise +
      turn * (headTurn + 0.52 * bowed + 0.25 * pairLean) +
      flourishTilt +
      0.34 * wink;
    const feel =
      f * (1 - sit) * (1 - t) * (1 - run) * (1 - blend) * (1 - a.take) * (1 - a.watch) * (1 - z.solo);
    const expect = cueFor(i);
    const liftAhead = feel * (a.cue + expect * 1.12),
      attitude = feel * (a.attitude + a.expressionLift + 0.57 * joy);
    if (expect > 0.02 && !d.hi && !d.jam && !run && !sit) {
      // The others turn first. The featured player dips a moment later.
      const glance = focus < 0 || focus === 1 ? 0 : Math.sign(homes[focus] - x);
      headX += glance * 1.75 * expect;
      shoulderX += glance * expect * 0.81;
      headY += expect * (i === focus ? 1.22 : 0.45);
      nod += glance * expect * 0.15;
    }
    const bodyRoll = sin(p * 0.5 + 0.38) * [0.88, 1.07, 1.32, 1.11, 1.63][i] * feel;
    shoulderX += bodyRoll * 0.84;
    headX += bodyRoll * 0.39;
    hipX -= bodyRoll * 0.61;
    shoulderY += 0.84 * liftAhead - 0.69 * attitude;
    headY += 1.33 * liftAhead - 0.92 * attitude;
    nod += turn * (0.23 * liftAhead - 0.19 * attitude) + 0.12 * bodyRoll;
    if (d.duet) {
      const { side, flourish, wave } = d.duet;
      hipX -= side * wave;
      shoulderX += side * wave;
      headX += side * 1.32 * wave;
      nod += flourish * 0.23;
    }
    if (street) {
      hipX = mix(hipX, street.hip, blend);
      hipY = mix(hipY, -14.4 + street.down, blend);
      lean = mix(lean, street.lean, blend);
      shoulderX = hipX + lean;
      shoulderY = mix(shoulderY, hipY - 9.25 + street.drop, blend);
      headX = mix(headX, shoulderX + turn * (0.82 + street.angle * 3.66), blend);
      headY = mix(headY, shoulderY - 4.85 + street.angle * 5.92, blend);
      nod = mix(nod, turn * street.nod, blend);
    }
    const v = variation(
      a,
      i,
      f * (1 - settle) * (1 - seated) * (1 - mic) * (1 - grand) * (1 - powerLead),
      t,
      run,
      blend,
    );
    if (v) {
      const l = v.w * v.dx,
        b = v.w * v.down;
      hipX += l;
      hipY += b;
      shoulderX += l * 0.5;
      shoulderY += b * 0.8;
      headX += l * 0.3;
      headY += b * 0.64;
      nod += 0.14 * v.w * sin(v.p - 0.55);
    }
    if (settle) {
      const weight = (i === 1 ? 1.38 : 1.82) * sway,
        breath = 0.42 * sin(0.25 * p + i);
      hipX = mix(hipX, weight, settle);
      hipY = mix(hipY, -14.38 + 0.49 * tap, settle);
      shoulderX = mix(shoulderX, weight * 0.71 + turn * 0.45, settle);
      shoulderY = mix(shoulderY, -24 + breath + 0.49 * tap, settle);
      headX = mix(headX, weight * 0.62 + turn * (0.88 + 0.3 * tap), settle);
      headY = mix(headY, -28.5 + breath + 0.87 * tap, settle);
      nod = mix(nod, turn * (0.12 + 0.19 * tap) + 0.09 * sway, settle);
    }
    if (powerLead) {
      const { reach, dig, bite } = riff;
      const push = dig * 3.52 - reach * 1.43,
        leanIn = dig * 4.62 - reach * 3.95 + (fullTilt ? 1.24 * dig - 1.05 * reach : 0);
      hipX = mix(hipX, turn * (push + 0.93 * sin(p * 0.5)), powerLead);
      hipY = mix(hipY, -12.42 + dig * 2.48 - reach * 0.85 + 1.18 * bite, powerLead);
      shoulderX = mix(shoulderX, hipX + turn * (leanIn - 0.54), powerLead);
      shoulderY = mix(shoulderY, hipY - 9.43 + 0.94 * dig + 0.38 * reach, powerLead);
      headX = mix(headX, shoulderX + turn * (1.14 + 3.22 * dig - 2.4 * reach), powerLead);
      headY = mix(headY, shoulderY - 4.68 + 1.67 * dig + 0.93 * bite, powerLead);
      nod = mix(nod, turn * (0.18 + 0.63 * dig - 0.56 * reach + 0.34 * sin(phase - 0.3)), powerLead);
    }
    if (seated) {
      const nodDown =
        0.62 * (1 + cos(drumBeat * TAU)) +
        0.66 * kit.accent +
        kit.feature * (1.05 * kit.accent - 0.64 * (1 - kit.accent));
      hipX = mix(hipX, 0, seated);
      hipY = mix(hipY, -12.8, seated);
      shoulderX = mix(
        shoulderX,
        0.6 * sin(drumBeat * Math.PI) + kit.feature * kit.side * (0.35 + kit.accent),
        seated,
      );
      shoulderY = mix(shoulderY, -22.3 + 0.48 * nodDown, seated);
      headX = mix(headX, shoulderX + 0.6, seated);
      headY = mix(headY, -27.4 + nodDown, seated);
      nod = mix(nod, 0.05 + 0.22 * nodDown, seated);
    }
    if (mic) {
      const { g, shift, dip, accent } = steps;
      const delivery = 0.52 + 0.48 * vocal.breath;
      const lift = (1.04 + 0.18 * sin(phase)) * peak;
      const chest =
        1.98 +
        1.64 * shift +
        0.53 * delivery +
        0.38 * accent -
        (2.08 + 0.36 * sin(phase * 0.5)) * peak -
        1.22 * vocal.belt;
      hipX = mix(hipX, -0.23 + 4.18 * shift + 1.14 * peak + vocal.belt * 0.8, mic);
      hipY = mix(hipY, -14.35 + 2.78 * dip - lift, mic);
      shoulderX = mix(shoulderX, chest, mic);
      shoulderY = mix(shoulderY, -23.74 + 2.16 * dip - lift, mic);
      headX = mix(headX, chest + 0.96 + 0.28 * delivery - 1.56 * peak, mic);
      headY = mix(headY, -28.18 + 2.18 * dip - 0.34 * delivery - 2.65 * peak, mic);
      nod = mix(
        nod,
        0.035 + 0.18 * sin(phase) * g + 0.14 * accent - 0.18 * delivery - 0.54 * peak - 0.12 * vocal.belt,
        mic,
      );
      const tipX = headX + 4.92 + 1.28 * (1 - delivery) + 1.85 * peak;
      const tipY = headY + 1.48 + 0.22 * dip - 1.98 * peak;
      stand = { x: tipX, y: tipY, gripX: tipX + 4.16, gripY: tipY + 2.55 + 0.98 * peak, opacity: mic };
    }
    if (grand) {
      const roll = sin(bar * 0.5) * (interlude ? 0.51 : 1.35),
        rock = hammer * 2.02 - 3 * throwBack;
      hipX = mix(hipX, -1 + roll, grand);
      hipY = mix(hipY, -14.6 + hammer * 1.76, grand);
      shoulderX = mix(shoulderX, 4.05 + rock + 0.5 * roll, grand);
      shoulderY = mix(shoulderY, -23.6 + 2.2 * hammer - 1.8 * throwBack, grand);
      headX = mix(headX, 6.4 + rock + roll - 2.2 * throwBack, grand);
      headY = mix(headY, -27.6 + 2.78 * hammer - 2.84 * throwBack, grand);
      nod = mix(nod, 0.38 + 0.34 * hammer - 0.89 * throwBack, grand);
      if (interlude) {
        hipX = mix(hipX, -2, grand);
        hipY = mix(hipY, -12.55, grand);
        shoulderX = mix(shoulderX, 2.45 + roll + hammer, grand);
        shoulderY = mix(shoulderY, -21.94 + hammer, grand);
        headX = mix(headX, 4.33 + roll + hammer, grand);
        headY = mix(headY, -26.22 + 1.4 * hammer, grand);
      }
    }
    if (sit) {
      const breath = sin(time * (1.27 + 0.04 * i) + 1.33 * i),
        pitch = sin(time * 0.76 + i * 1.6);
      // A little rock forward over planted feet before the knees straighten.
      const spring = 4 * sit * (1 - sit);
      hipX = mix(hipX, -turn * 3, sit);
      hipY = mix(hipY, -2.45, sit);
      lean = mix(lean, turn * (-1.66 + 0.76 * pitch + 0.57 * (i % 3)), sit) + turn * spring * 4.1;
      shoulderX = hipX + lean;
      shoulderY = mix(shoulderY, -11.52 + 0.22 * breath + 0.28 * pulse, sit) + 1.6 * spring;
      headX = mix(headX, shoulderX + turn * (0.64 + 0.38 * pitch), sit);
      headY = mix(headY, shoulderY - 4.82 + 0.34 * pulse + 0.24 * breath, sit);
      nod = mix(nod, turn * (-0.22 - 0.12 * pitch + 0.15 * pulse + 0.22 * spring), sit);
      halo(x, 35, 29, 18, 'rgba(243,206,138,' + 0.14 * sit + ')');
    }
    const travel = d.walk?.moving || 0,
      stride = (d.walk?.step || 0) * Math.PI;
    if (travel) {
      // Pelvis over the supporting foot, a small rise as the other knee passes.
      const shift = 0.84 * cos(2 * stride),
        tr = d.walk.dir;
      hipX = mix(hipX, 0.34 * tr, travel);
      hipY = mix(hipY, -14.03 + shift, travel);
      shoulderX = mix(shoulderX, tr * 1.72, travel);
      shoulderY = mix(shoulderY, -23.21 + shift, travel);
      headX = mix(headX, tr * 2.3, travel);
      headY = mix(headY, -28.13 + shift, travel);
      nod = mix(nod, 0.12 * tr + 0.09 * cos(stride), travel);
    }
    if (d.hi) {
      const ask = d.hi,
        shout = ask.point * (1 - mic * 0.72);
      shoulderX = mix(shoulderX, ask.side * 1.87, shout);
      headX = mix(headX, ask.side * 2.7, shout);
      shoulderY = mix(shoulderY, -23.48, shout);
      headY = mix(headY, -28.33, shout);
      nod = mix(nod, -ask.side * 0.14, shout);
      // Match the floor mark at contact, including June's free shoulder.
      if (mic) {
        headX -= ask.point * 0.76;
        nod -= ask.point * 0.29;
      }
      shoulderY -= ask.touch * 1.38;
      headY -= ask.touch * 1.38;
      headY += ask.reply * (1.1 - 0.75 * cos(phase));
    }
    if (d.tap) {
      shoulderX -= d.tap * 1.52;
      headX -= d.tap * 2.48;
      nod -= d.tap * (0.29 + 0.24 * sin(kit.beat * TAU));
      headY += d.tap * (1.07 + cos(kit.beat * TAU));
    }
    if (d.reply) {
      nod += 0.45 * d.reply;
      headX += 1.6 * d.reply;
      headY += d.reply * 0.83;
    }
    if (d.present) {
      headX += d.present * 1.35;
      nod += 0.21 * d.present;
    }
    if (mic && (d.hi || d.present)) {
      // Keep the stand, mouth and grip in one coordinate frame during a glance.
      const dx = headX + 4.92 + 1.28 * (1 - (0.52 + 0.48 * vocal.breath)) + 1.85 * peak - stand.x;
      const dy = headY + 1.48 + 0.22 * steps.dip - 1.98 * peak - stand.y;
      stand.x += dx;
      stand.gripX += dx;
      stand.y += dy;
      stand.gripY += dy;
    }
    let handMic = null;
    if (d.rap) {
      const { slam, shout, up, swing, wind, share, raise, call, run, jump, drop, rush, beat } = d.rap;
      // Opposite calls. Sink through the knees, drive the word, then spring up.
      const rebound = sin(beat * Math.PI) * 0.7,
        brace = 1 - raise;
      const low = 2.67 * slam + 3.9 * wind + 1.64 * run;
      const attack = drop * brace * (3.36 * shout + 2.06 * slam - 2.9 * jump + 1.17 * rush);
      hipX = turn * (1.91 * swing * brace + 1.1 * slam);
      hipY = -14.42 + low - up;
      shoulderX = hipX + turn * (attack + rebound * 0.52);
      shoulderY = hipY - 9.05 + 1.82 * slam + 1.3 * run;
      headX = shoulderX + turn * (0.78 + 0.58 * attack + 1.03 * call * drop);
      headY = shoulderY - 4.66 + 1.32 * slam + 0.58 * run - 0.52 * jump;
      nod = turn * (-0.2 + 0.64 * slam + 0.25 * run - 0.19 * shout - 0.22 * jump);
      const lower = (1 - share) * (1 - raise);
      const angle = 0.45 + 0.74 * lower + 0.13 * swing;
      const endX = headX + turn * (4.4 - 2.44 * lower),
        endY = headY + 1.42 + lower * 7;
      handMic = { endX, endY, dx: turn * cos(angle), dy: sin(angle) };
    }
    if (d.axe) {
      const { up, slam, wind, lock } = d.axe;
      const down = 2.55 * wind - up,
        throwIn = (1 - lock) * turn * (slam * 3.56 - 0.37 * up);
      hipY += down;
      shoulderY += down;
      headY += down;
      shoulderX += throwIn;
      headX += throwIn + turn * slam * 1.06;
      nod += turn * slam * 0.37;
    }
    d.top = { x: x + headX * size, y: y + (headY - 2.1) * size };
    if (f > 0.01) halo(x, 29, 36, 24, 'rgba(249,207,123,' + (0.105 * f + 0.19 * a.take) + ')');
    if (a.cheer > 0) {
      const r = 1 - a.cheer;
      for (const dir of [-1, 1])
        star(x + dir * (5 + r * 7), 15 - r * 10, sin(r * Math.PI) * 2.42, '#ffdb86');
    }
    if (interlude && grand)
      halo(x + 6, 25, 32, 33, 'rgba(255,228,174,' + grand * (0.16 + 0.08 * footPulse) + ')');
    if (grand) halo(x + 19, 26, 44, 27, 'rgba(245,203,115,' + 0.25 * grand + ')');
    if (spot === i) halo(x, 43, 14, 2.51, 'rgba(255,222,142,.87)');
    if (i === 4 && run > 0.3) halo(x, y - 14, 13, 18, 'rgba(229,201,130,.33)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.fillStyle = '#00120c55';
    oval(0, 0.45, 11 - jump * 0.49, 1.32);
    ctx.fillStyle = '#0316113a';
    oval(1, 2.55, 5, 0.75);
    if (grand && interlude) {
      ctx.save();
      ctx.globalAlpha *= grand;
      ctx.fillStyle = '#061713';
      ctx.fillRect(-8.2, -12.3, 10.2, 2.3);
      ctx.fillRect(-7.1, -10.5, 1.25, 10.5);
      ctx.fillRect(-0.6, -10.5, 1.25, 10.5);
      ctx.restore();
    }
    function limb(side, far) {
      ctx.fillStyle = ctx.strokeStyle = far ? shade : ink;
      const step =
        max(0, side * rocking - 0.57) * base * (1.8 + 3 * effort) +
        max(0, side * sin(theta * 2)) * t * 1.66;
      const toe = mix((5.3 + (i % 3) * 0.9 + slam * 1.4) * side, 4.3 * side, t) + rocking * 1.36;
      const sweep = z.glide * side * sin(soloBeat * TAU);
      const kick = side === turn ? z.kick * (1 - z.solo) + guitarKick : 0;
      let fx =
        mix(toe, side * 2.2 + shuffle * side * 7.8, run) +
        turn * kick * 6 +
        sweep * 4.1 -
        z.spin * side * 3 +
        turn * (side === turn ? -0.5 : 1.3) * pairLean;
      let fy =
        -0.8 -
        jump -
        step -
        kick * 5.3 -
        z.glide * max(0, side * cos(soloBeat * TAU)) * 2.72 -
        run * (1 + max(0, side * cos(17 * (prank?.t || 0))) * 5);
      let kneeX =
        (hipX + fx) * 0.48 + turn * (1.45 + bounce * 0.64 + run * 2 + bend * 2.1) + side * slam * 1.6;
      let kneeY = (hipY + fy) * 0.5 - step * 0.62 - 1;
      if (street) {
        const [kx, ky, tx, ty] = street.feet[side > 0 ? 1 : 0];
        kneeX = mix(kneeX, kx, blend);
        kneeY = mix(kneeY, ky, blend);
        fx = mix(fx, tx, blend);
        fy = mix(fy, ty, blend);
      }
      if (v) {
        const lift = max(0, -v.rock * side),
          k = v.r.feet;
        // The standing foot stays at its mark. Solve the bent knee between hip and heel.
        const tx = side * 4.6 + [side * 3.5, -side * 3, turn * 4.25, side * 1.9][k] * lift;
        const ty = -0.8 - lift * [2.4, 2.05, 4.26, 1.35][k];
        const hx = hipX + side * 1.23,
          dx = tx - hx,
          dy = ty - hipY,
          len = max(1, Math.hypot(dx, dy));
        const reach = turn * Math.sqrt(max(0, 7.85 ** 2 - len * len * 0.25));
        kneeX = mix(kneeX, (hx + tx) * 0.5 + (reach * dy) / len, v.w);
        kneeY = mix(kneeY, (hipY + ty) * 0.5 - (reach * dx) / len, v.w);
        fx = mix(fx, tx, v.w);
        fy = mix(fy, ty, v.w);
      }
      if (seated) {
        kneeX = mix(kneeX, side * 6.3, seated);
        kneeY = mix(kneeY, -10.3, seated);
        fx = mix(fx, side * 4.6, seated);
        fy = mix(fy, -0.9, seated);
      }
      if (mic) {
        const { stride, sway } = steps;
        const tap = max(0, -side * sway);
        const lift = 4 * tap * (1 - tap);
        const tx = side * (4.88 + 1.78 * peak + 0.88 * vocal.belt - 5.1 * tap * stride),
          ty = -0.93 - 3.36 * lift * stride;
        const hx = hipX + 1.23 * side,
          dx = tx - hx,
          dy = ty - hipY,
          len = max(1, Math.hypot(dx, dy));
        const knee = Math.sqrt(max(0, 7.85 ** 2 - len ** 2 * 0.25)) / len;
        kneeX = mix(kneeX, (hx + tx) * 0.5 + dy * knee, mic);
        kneeY = mix(kneeY, (hipY + ty) * 0.5 - dx * knee, mic);
        fx = mix(fx, tx, mic);
        fy = mix(fy, ty, mic);
      }
      if (sit) {
        const bend = far ? (i === 1 || i === 4 ? 5.4 : 2.8) : 6.45 + 0.6 * cos(i + 0.24 * time);
        const foot = far ? 12.1 - i * 0.58 : 6.9 + 0.85 * sin(i);
        const spring = 4 * sit * (1 - sit);
        fx = mix(fx, turn * foot, sit) - turn * spring * 1.44;
        fy = mix(fy, -0.84, sit);
        kneeX = mix(kneeX, turn * (far ? 5.1 : 2.4), sit) + turn * spring * 2.65;
        kneeY = mix(kneeY, -2.13 - bend, sit) - spring * 2.66;
      }
      if (grand) {
        const kick = side < 0 ? throwBack : 0;
        fx = mix(fx, side > 0 ? 7.3 : -7.2 - 4 * kick, grand);
        fy = mix(fy, -0.9 - 5.2 * kick, grand);
        kneeX = mix(kneeX, (hipX + fx) * 0.5 + 3.15 + hammer * 1.05, grand);
        kneeY = mix(kneeY, (hipY + fy) * 0.5 - 0.96, grand);
        if (interlude) {
          kneeX = mix(kneeX, 4.45 + side * 1.1, grand);
          kneeY = mix(kneeY, -10.06, grand);
          fx = mix(fx, side > 0 ? 10.72 : 2.54, grand);
          fy = mix(fy, -0.83, grand);
        }
      }
      if (settle) {
        const heel = max(0, -sway * side) * (0.47 + 0.53 * tap);
        fx = mix(fx, side * (4.35 + 0.22 * i), settle);
        fy = mix(fy, -0.87 - 1.33 * heel, settle);
        kneeX = mix(kneeX, (hipX + fx) * 0.52 + turn * (1.82 + 0.79 * heel), settle);
        kneeY = mix(kneeY, (hipY + fy) * 0.5 - 0.48, settle);
      }
      if (powerLead) {
        // Plant both boots, loading the front leg on a downbeat.
        const foot = side * ((side === turn ? 9.9 : 8.25) + (fullTilt ? 1.12 : 0)),
          heel = -0.86,
          hx = hipX + side * 1.23;
        const dx = foot - hx,
          dy = heel - hipY,
          len = max(1, Math.hypot(dx, dy));
        const knee = (turn * Math.sqrt(max(0, 8.46 ** 2 - 0.25 * len * len))) / len;
        kneeX = mix(kneeX, hx + 0.5 * dx + dy * knee, powerLead);
        kneeY = mix(kneeY, min(-1.66, hipY + 0.5 * dy - dx * knee), powerLead);
        fx = mix(fx, foot, powerLead);
        fy = mix(fy, heel, powerLead);
      }
      if (travel) {
        const u = (d.walk.step + (side < 0 ? 1 : 0)) % 2,
          swing = clamp(u - 1);
        const tx = d.walk.dir * (0.5 - u + 2 * smooth(swing)) * 12.2 + side * 0.98;
        const ty = -0.85 - 3.62 * sin(Math.PI * swing);
        const hx = hipX + side * 1.23,
          dx = tx - hx,
          dy = ty - hipY,
          len = max(0.5, Math.hypot(dx, dy));
        const k = (d.walk.dir * Math.sqrt(max(0, 7.93 ** 2 - 0.25 * len * len))) / len;
        kneeX = mix(kneeX, hx + dx * 0.5 + dy * k, travel);
        kneeY = mix(kneeY, hipY + dy * 0.5 - dx * k, travel);
        fx = mix(fx, tx, travel);
        fy = mix(fy, ty, travel);
      }
      if (d.rap) {
        const { run, gait, up, jump, slam, raise, wind, drop } = d.rap;
        const s = (((gait + (side > 0 ? 1 : 0)) % 2) + 2) % 2,
          off = clamp(s - 1);
        const planted = side * (5.8 + 1.8 * drop - 1.2 * raise + 1.6 * wind) + turn * slam;
        const airborne = side * (side === turn ? 10 : 4.2);
        const stride = (0.5 - s + 2 * smooth(off)) * 12.2 + side * 0.92;
        fx = mix(mix(planted, stride, run), airborne, jump);
        fy = -0.82 - up - (side === turn ? 2.45 : 5.2) * jump - 3.72 * run * sin(Math.PI * off);
        const hx = hipX + side * 1.23,
          dx = fx - hx,
          dy = fy - hipY,
          len = max(0.5, Math.hypot(dx, dy));
        const k = (turn * Math.sqrt(max(0, 8.1 ** 2 - len * len * 0.25))) / len;
        kneeX = hx + dx * 0.5 + dy * k;
        kneeY = min(-1.59, hipY + dy * 0.5 - dx * k);
      }
      if (d.axe) {
        fy -= d.axe.up;
        kneeY -= d.axe.up * 0.56;
        fx += side * d.axe.up * 0.47;
        kneeY = min(-1.62, kneeY);
      }
      line(hipX + side * 1.23, hipY, kneeX, kneeY, 3.38);
      line(kneeX, kneeY, fx, fy, 2.27);
      line(fx, fy, fx + turn * 2.24, fy + 0.22, 1.62);
      if (hipHop && a.take > 0.1 && street) {
        ctx.save();
        ctx.globalAlpha *= a.take * 0.84;
        ctx.strokeStyle = '#e7bc71';
        line(fx, fy + 0.63, fx + turn * 2.37, fy + 0.63, 0.69);
        ctx.restore();
      }
      if (z.glide > 0.1) {
        ctx.strokeStyle = '#d6b978';
        line(fx, fy + 0.63, fx + turn * 2.4, fy + 0.63, 0.68);
        ctx.strokeStyle = far ? shade : ink;
      }
      const sx = shoulderX + side * 2,
        sy = shoulderY + 0.25;
      const lifting = (side === turn ? 1 : 0.45) * armHigh;
      const wave = sin(p * 0.5 + side * 1.6 + i);
      let ex = sx + side * (3.3 + lifting * 2 + wave * 1.3 * f),
        ey = sy + 5 - 6 * lifting + wave * f * 1.52;
      let wx = ex + side * (1.5 + 2 * wave * f),
        wy = ey + 4.85 - lifting * 10 + wave * f * 1.9;
      if (a.style === 0 && side !== turn) {
        wx = shoulderX + side * 3;
        wy = shoulderY + 8.5;
      }
      if (a.style === 1) {
        wx -= side * 2.64 * f;
        wy -= 3.82 * lift * base;
      }
      if (slam > 0.001) {
        const riff = a.style === 0,
          front = side === turn;
        ex = mix(ex, sx + side * (riff ? 4 : 3.8), slam);
        ey = mix(ey, sy + (riff ? 3 : -2 + 2 * beat), slam);
        wx = mix(wx, shoulderX + (riff ? (front ? 9 : 2) * turn : side * 5), slam);
        wy = mix(wy, sy + (riff ? (front ? -1 : 6 + sin(p * 2) * 2) : -8 + beat * 2), slam);
      }
      const pair = pairs[i >> 1];
      function pose(g, elbowX, elbowY, handX, handY) {
        ex = mix(ex, elbowX, g);
        ey = mix(ey, elbowY, g);
        wx = mix(wx, handX, g);
        wy = mix(wy, handY, g);
      }
      if (settle) {
        const near = side === turn,
          beatTap = near ? 0.78 * tap : 0.34 * (1 - tap);
        const elbow = sx + side * (3.25 + 0.35 * sway);
        pose(
          settle,
          elbow,
          sy + 4.62 - beatTap,
          elbow + turn * (near ? 3.82 : 2.12),
          sy + (near ? 7.33 : 9.15) - beatTap * 2 - 0.55 * sway,
        );
        if (i === 1 && near) pose(settle, sx + side * 2.85, sy + 5.1, hipX + side * 3.15, hipY - 0.64);
      }
      if (v) {
        const angle = v.p * 0.5 + side * 0.92,
          j = v.r.hands;
        const curl = sin(angle),
          sweep = cos(angle),
          left = side === turn;
        // Overhead wrist roll, cross-body scoop, low skank, swing snap, disco point.
        if (j === 0)
          pose(v.w, sx + side * (4 + curl), sy - 4, headX + side * (3 + 2 * sweep), sy - 9 + curl);
        if (j === 1)
          pose(v.w, sx + side * 4, sy + 2 + 2 * curl, sx + side * (2 + 4 * sweep), sy - 1 + 3 * curl);
        if (j === 2) pose(v.w, sx + side * 4, sy + 3, sx + side * (7 + curl), sy + 1 - 4 * v.hit);
        if (j === 3) pose(v.w, sx + side * 4, sy + 4, sx + side * (6 + 2 * sweep), sy + 4 * curl + 1);
        if (j === 4)
          pose(
            v.w,
            sx + side * 4,
            sy + (left ? -3 : 4),
            sx + side * (left ? 8 : 1.5),
            sy + (left ? -7.8 + v.hit * 3 : 8),
          );
      }
      if (deadpan && (i === 1 || i === 4) && !d.duet && !prank && !run && !grand && !z.solo) {
        // Sol and Spark plead complete ignorance. The lawyers are thrilled.
        const up = smooth((shrug - (i === 4 ? 0.34 : 0.12)) / 0.63);
        pose(up, sx + side * 5, sy + 3, sx + side * 9, sy - 2.4 + sin(p * 0.5));
        pose(punchIn * (0.55 + 0.4 * Math.cos(p)), sx + side * 4, sy - 4, headX + side * 6, sy - 11);
      }
      if (d.duet) {
        const { wave, flourish, side: other } = d.duet;
        // A wave and a reply, then two matching heel drops.
        if (other === side)
          pose(wave, sx + side * 4.81, sy - 1.6, sx + side * (7 + flourish * 2.36), sy - 6.8 + flourish);
        else pose(wave, sx + side * 4.34, sy + 3.6, hipX + side * 3.75, hipY - 1.12);
      }
      if (z.clap) {
        const open = smooth((cos(TAU * z.clapPhase) + 0.54) * 0.9);
        const up = i === 0 || i === 2;
        const cy = shoulderY - (up ? 11.35 : 3.12);
        const cx = shoulderX + (up ? 0 : turn * 6.1);
        pose(
          z.clap,
          shoulderX + side * (5.8 + 2 * open),
          cy + 4.1,
          cx + side * (0.62 + 6.9 * open),
          cy + open,
        );
      }
      if (z.shy) pose(z.shy, sx + side * 2, sy + 6, headX + side * 2.35, headY + 2.72);
      if (z.bow)
        pose(
          z.bow,
          sx + side * 3.7,
          sy + 4.8,
          side === turn ? shoulderX : hipX + side * 6,
          side === turn ? sy + 3 : hipY + 1,
        );
      if (z.glide) {
        if (side === turn) pose(z.glide, sx + turn * 4.4, sy - 3, headX + turn * 2.55, headY - 1);
        else pose(z.glide, sx + side * 4, sy + 4, hipX + side * 7, hipY - 2);
      }
      if (z.spin) {
        const w = cos(z.turning);
        pose(
          z.spin,
          shoulderX + side * (3.04 + 4.6 * w),
          sy - 1.78,
          shoulderX + side * 13 * w,
          sy - 4.65 + side * 3 * sin(z.turning),
        );
      }
      if (z.throwing && side === (i === 3 ? 1 : -1)) {
        pose(z.throwing, sx + side * 5.1, sy - 3.1, headX + side * 3.15, headY - 3.3);
      }
      if (z.show) pose(z.show, sx + side * 4.7, sy + 3, hipX + side * 2.74, hipY - 0.51);
      if (z.reach) pose(z.reach, sx - 3, sy + 1.7, sx - 7, sy - 5 + side * 0.7);

      if (t > 0) {
        const tx = (pair.cx + sin(theta) * 6 - 3.26 * z.dip - x) / size;
        const ty =
          (ground - 23.3 + 1.9 * cos(theta * 2) - 9.4 * flourish * (1 - z.dip) + 3.6 * z.dip - y) / size;
        const hold = smooth((t - 0.53) / 0.36);
        if (side === turn) {
          wx = mix(wx, tx, hold);
          wy = mix(wy, ty, hold);
          ex = mix(ex, (tx + sx) * 0.5, hold);
          ey = mix(ey, (ty + sy) * 0.5 + 3.22 - 4.4 * flourish, hold);
        } else {
          ex = mix(ex, sx + side * 3.6, t);
          ey = mix(ey, sy + 5, t);
          wx = mix(wx, hipX + side * 2, t);
          wy = mix(wy, hipY - 0.6, t);
          if (i % 2 === 0) pose(z.dip, sx - 5, sy - 3, sx - 8, sy - 8);
          else pose(z.dip, sx - 1, sy + 6, sx - 6, sy + 5);
        }
      }
      if (surprise > 0) {
        wx = mix(wx, headX + side * 4.2, surprise);
        wy = mix(wy, headY - 2.1, surprise);
        ex = mix(ex, sx + side * 5.9, surprise);
        ey = mix(ey, sy + 2, surprise);
      }
      if (run || bend) {
        const moving = run + bend;
        ex = mix(ex, sx + side * shuffle * 5, moving);
        ey = mix(ey, sy + 4.5, moving);
        wx = mix(wx, ex + turn * 4, moving);
        wy = mix(wy, sy + 1 + side * shuffle * 3.4, moving);
      }
      if (i === 4 && light && prank.t < 2.28 && side < 0) {
        const touch = smooth(min(prank.t - 1.54, 2.28 - prank.t) * 8);
        wx = mix(wx, (light.x - x) / size, touch);
        wy = mix(wy, (light.y - y) / size, touch);
        ex = (wx + sx) * 0.5 + 1;
        ey = (wy + sy) * 0.5 + 1;
      }
      if (seated) {
        const crash =
          side > 0 &&
          easeBack < 0.63 &&
          (Math.floor(drumBeat) % 4 === 3 ||
            (kit.push > 0.65 && kit.fillAge > 0 && Math.floor(drumBeat) % 4 === 1));
        const answer = side > 0 ? d.reply || 0 : 0;
        const f = max(hit(side), answer * max(0, cos(drumBeat * TAU * 2)) ** 2),
          target = crash ? 14 : side * 8.6,
          height = crash ? -21 : side < 0 ? -14 : -12;
        const tip =
          height - (1 - f) * (1 - 0.5 * easeBack) * ((crash ? 6 : 10) + kit.push * (crash ? 2.25 : 3.5));
        const fan = kit.feature * (1 - f);
        const dx = mix(crash ? 5 - fan * 1.5 : side * (2.55 - 1.95 * fan), 0.64, answer);
        const dy = Math.sqrt(46 - dx * dx);
        pose(seated, sx + side * 5.4, sy + 3.8, target - dx, tip - dy);
        ctx.save();
        ctx.globalAlpha *= seated;
        ctx.strokeStyle = '#efd49d';
        line(wx, wy, wx + dx, wy + dy, 0.99);
        ctx.restore();
      }
      if (street) {
        const arm = street.arms[side > 0 ? 1 : 0];
        pose(blend, shoulderX + arm[0], sy + arm[1], shoulderX + arm[2], sy + arm[3]);
        if (street.tip && side !== turn) {
          // The palm stays planted while the legs go overhead.
          const hold = smooth((street.tip - 0.2) / 0.79);
          pose(hold, -turn * 1.93, -6.38, 0, -1);
        }
      }
      if (mic) {
        if (far) {
          // Sweep the free arm from hip height into an open upward reach.
          const { g, sweep, shift, accent } = steps;
          const reach =
            0.08 +
            (0.68 * sweep + 0.26 * accent) * (1 - 0.77 * settle) +
            0.12 * g * cast[2].cheer +
            0.13 * vocal.stage;
          const upper = mix(
            1.3 - 1.62 * reach + 0.4 * shift,
            -0.53 - 0.1 * sin(phase * 0.5) - 0.15 * vocal.belt,
            peak,
          );
          const lower = mix(
            1.93 - 3.93 * reach + 0.38 * shift - 0.18 * g * cos(phase),
            -1.12 - 0.18 * cos(phase * 0.5) - 0.19 * vocal.belt,
            peak,
          );
          const elbow = sx - 5.4 * cos(upper),
            ey0 = sy + 5.4 * sin(upper);
          pose(mic, elbow, ey0, elbow - 5.29 * cos(lower), ey0 + 5.29 * sin(lower));
        } else {
          const dx = stand.gripX - sx,
            dy = stand.gripY - sy,
            len = max(1, Math.hypot(dx, dy));
          const bend = Math.sqrt(max(0, 5.65 ** 2 - len ** 2 * 0.25)) / len;
          pose(mic, sx + dx * 0.5 - dy * bend, sy + dy * 0.5 + dx * bend, stand.gripX, stand.gripY);
        }
      }
      if (sit) {
        if (far) {
          // The rear hand props up the torso.
          pose(sit, sx - turn * 2.08, sy + 5.7, hipX - turn * 6.47, -1.09);
        } else {
          // Rest on a raised knee, then lift the forearm in an arc.
          const wave = sin(0.96 * time + i) * 1.22;
          const upper = 0.47 - 1.55 * arm,
            lower = 1.27 - 2.52 * arm;
          const elbow = sx + turn * 5.57 * cos(upper);
          const wrist = elbow + turn * 5.53 * cos(lower) + wave * arm;
          const elbowY = sy + 5.57 * sin(upper);
          pose(sit, elbow, elbowY, wrist, elbowY + 5.53 * sin(lower));
          if (arm > 0.04) {
            ctx.save();
            ctx.globalAlpha *= arm;
            ctx.fillStyle = '#926734';
            ctx.fillRect(wx - 0.94, wy - 3.02, 1.88, 2.71);
            ctx.fillStyle = '#ffe5ac';
            ctx.fillRect(wx - 0.96, wy - 3.25, 1.92, 0.8);
            flame(wx, wy - 3.2, smooth((arm - 0.64) / 0.32), time);
            ctx.restore();
          }
        }
      }
      if (grand) {
        const contact = max(0.5 + 0.5 * cos(bar + side * 1.55), side === keys.hand ? keys.hit : 0);
        const tx = side < 0 ? 8.36 + 0.72 * sin(bar * 0.5) : 12.47 + 1.22 * cos(bar * 0.25);
        const ty = -18.86 - (interlude ? 1.88 : 3.77) * (1 - contact);
        const dx = tx - sx,
          dy = ty - sy,
          len = max(1, Math.hypot(dx, dy));
        const bow = Math.sqrt(max(0, 5.86 ** 2 - 0.25 * len * len)) / len;
        pose(grand, sx + dx * 0.5 - dy * bow, sy + dy * 0.5 + dx * bow, tx, ty);
        if (far) pose(strut, sx - 4.18, sy - 3.35, sx - 7.41, sy - 7.8);
      }
      if (riff) {
        const fret = side === turn;
        const along = fret ? mix(10, riff.slide, powerLead) : -1.44;
        const across = fret ? 0 : mix(2.42 * sin(soloBeat * TAU), riff.pick, powerLead);
        const tx =
          hipX +
          turn * (along * cos(riff.angle) - across * sin(riff.angle)) * (d.axe && i === 1 ? 1.14 : 1);
        const ty =
          hipY - 3.66 + (0.94 + 0.06 * z.solo) * (along * sin(riff.angle) + across * cos(riff.angle));
        const dx = tx - sx,
          dy = ty - sy,
          len = max(1, Math.hypot(dx, dy));
        const bend = (turn * Math.sqrt(max(0, 5.82 ** 2 - 0.25 * len * len))) / len;
        pose(z.solo, sx + 0.5 * dx - dy * bend, sy + max(1.2, 0.5 * dy + dx * bend), tx, ty);
      }
      if (travel && !riff) {
        const sweep = side * d.walk.dir * cos(stride);
        pose(
          travel,
          sx - side * 3.44 * cos(stride),
          sy + 4.64,
          sx - side * 6.13 * cos(stride) + d.walk.dir * 2.65,
          sy + 6.27 + 2.4 * sweep,
        );
      }
      if (d.tap) {
        const hit = 0.5 + 0.5 * sin(kit.beat * TAU + side * 1.52);
        pose(d.tap, sx - 2.76, sy + 3.63, sx - 7.95 + side * 1.28, sy - 2.5 + hit * 8.46);
      }
      if (d.hi && side === d.hi.side) {
        const h = d.hi;
        // The two hands have one destination regardless of the performers' scale.
        const tx = (h.x - x) / size,
          ty = (h.y - y) / size;
        const xx = mix(sx + side * 4.2, tx, h.touch),
          yy = mix(sy - 9.64, ty, h.touch);
        const dx = xx - sx,
          dy = yy - sy,
          len = max(1, Math.hypot(dx, dy));
        const k = (side * Math.sqrt(max(0, 6.05 ** 2 - len * len * 0.25))) / len;
        pose(h.point, sx + dx * 0.5 - dy * k, sy + dy * 0.5 + dx * k, xx, yy);
        d.palm = { x: x + wx * size, y: y + wy * size };
      }
      if (d.present && far && !riff) {
        // June sends the next phrase toward the pair.
        pose(d.present, sx + turn * 3.7, sy + 3.2, sx + turn * 9.36, sy + 2.44);
      }
      if (d.rap) {
        const { raise, slap, share, shout, up, jump, slam, swing, call, kick, rush, drop } = d.rap;
        let tx, ty;
        if (far) {
          const m = handMic;
          tx = m.endX + 2.12 * m.dx;
          ty = m.endY + 2.12 * m.dy;
        } else {
          // A punch into the crowd or a shared clap right at the meeting point.
          const out = clamp(0.45 * shout + 0.18 * swing + 0.63 * slam + 0.44 * kick);
          const high = clamp(0.77 * (1 - shout) + jump + 0.36 * call + 0.26 * rush + 0.22 * raise);
          const angle = mix(0.76 - 1.04 * out, -1.28, high);
          tx = sx + turn * cos(angle) * (7.16 + out * 3);
          ty = sy + sin(angle) * (8.12 + 1.66 * drop);
          tx = mix(tx, (219 - x) / size, slap);
          ty = mix(ty, (11.25 - y) / size, slap);
          d.palm = { x: x + tx * size, y: y + ty * size };
        }
        const dx = tx - sx,
          dy = ty - sy,
          len = max(0.5, Math.hypot(dx, dy));
        const curve = (turn * Math.sqrt(max(0, 6.12 ** 2 - 0.25 * len * len))) / len;
        ex = sx + dx * 0.5 - dy * curve;
        ey = sy + dy * 0.5 + dx * curve;
        wx = tx;
        wy = ty;
      }
      line(sx, sy, ex, ey, 2.32);
      line(ex, ey, wx, wy, 1.77);
      oval(wx, wy, 1.02, 1.31, side * 0.24);
    }
    if (grand) rockGrand(grand, bar, hammer);
    limb(-turn, true);
    ctx.fillStyle = ctx.strokeStyle = ink;
    const w = [3.32, 4, 3.04, 4.2, 3.52][i];
    if (street?.tip) line(shoulderX, shoulderY, hipX, hipY, 2 * w);
    else
      poly(
        shoulderX - w,
        shoulderY + 0.28,
        shoulderX + w,
        shoulderY + 0.28,
        hipX + w * 0.82,
        hipY + 1.2,
        hipX - w * 0.91,
        hipY + 1.2,
      );
    oval(shoulderX, shoulderY + 0.75, w, 1.82);
    if (!sit && !street?.tip) {
      ctx.strokeStyle = '#f7d89d5f';
      line(shoulderX - w + 0.45, shoulderY + 0.5, shoulderX - 1.04, shoulderY - 0.72, 0.68);
      ctx.strokeStyle = ink;
    }
    line(shoulderX, shoulderY, headX, headY, 2.87);
    if (i === 2) {
      const drift = mix(
        rocking * 2 + slam * sin(p) + sin(z.turning) * 2.34 * z.spin,
        (steps ? 2.65 * steps.shift + steps.g * sin(phase * 0.5) * 0.85 : 0) - 1.14 * peak,
        mic,
      );
      if (sit > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-30, -54, 60, 54.08);
        ctx.clip();
      }
      poly(
        shoulderX - 2.7,
        shoulderY + 4,
        shoulderX + 2.5,
        shoulderY + 4,
        hipX + 6.6 - drift + z.spin * 5.7,
        hipY + 5 - z.spin * 3.64,
        hipX + 1 - drift,
        hipY + 6 - z.spin * 1.6,
        hipX - 6.8 - drift - z.spin * 5.68,
        hipY + 4.6 - z.spin * 3.64,
      );
      if (sit > 0) ctx.restore();
      if (mic && vocal.belt > 0.04) {
        ctx.save();
        ctx.globalAlpha *= vocal.belt;
        ctx.strokeStyle = '#e3b669';
        line(hipX - 6.55 - drift, hipY + 4.57, hipX + 1 - drift, hipY + 5.78, 0.68);
        ctx.restore();
      }
      if (z.spin > 0.2) {
        ctx.strokeStyle = '#b49355';
        line(hipX - 4, hipY - 1, hipX + 3, hipY - 1, 0.72);
      }
    }
    if (i === 3 || i === 4) oval(hipX, hipY - 2, w + 1, 3.8, lean * 0.15);
    if (z.solo > 0.012) guitar(hipX, hipY - 3.66, turn, z.solo, riff.angle, powerLead, d.axe && i === 1);
    if (handMic) {
      const { endX: mx, endY: my, dx, dy } = handMic;
      ctx.save();
      ctx.strokeStyle = '#04120e';
      line(mx, my, mx + dx * 5.43, my + dy * 5.43, 1.92);
      ctx.fillStyle = '#081912';
      oval(mx, my, 1.97, 1.93);
      ctx.fillStyle = '#f4d184';
      oval(mx, my - 0.38, 1.11, 1.14);
      ctx.restore();
    }
    if (stand) microphone(stand);
    limb(turn, false);
    if (seated) beatKit();
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(nod);
    ctx.scale(turn, 1);
    oval(0, 0, 2.8, 3.44);
    poly(2, -1, 3.38, 0.65, 2, 1.02);
    if (i === 0) {
      oval(-1.2, -0.45, 2.62, 3.84, 0.22);
      oval(-2.64, -3.1, 1.88, 2.16);
      oval(-3.4, 1.5, 1.4, 3.25, rocking * 0.47);
    }
    if (i === 0 && z.clap > 0.1) {
      ctx.fillStyle = '#dcc28a';
      oval(-2.22, -2.22, 0.76, 1.32, -0.51);
      ctx.fillStyle = ink;
    }
    if (i === 1) {
      oval(0.14, -2, 3.26, 1.84, -0.19);
      poly(-1, -2, 3.4, -4.57, 2.22, -1.36);
    }
    if (i === 2) {
      oval(-1, -0.65, 2.43, 3.36);
      oval(-3.39, 1.27, 1.9, 5.16, -0.47 + 0.62 * rocking - 0.67 * hardNod);
    }
    if (i === 3) {
      oval(-0.27, -1.7, 3.89, 3.47);
      oval(-2.35, 0.7, 2, 2.96);
      oval(2.45, -1.53, 1.62, 1.82);
    }
    const hat = scene?.act === 'hat',
      s = scene?.u || 0;
    if (i === 4 && (!hat || s < 1.06 || s > 6.69)) cap(0, -2, 1, z.shy * 0.22);
    if (i === 3 && hat && s >= 2.42 && s < 5.28) cap(0.31, -3.83, 1, -0.26, 1.18);
    ctx.restore();
    if (!sit && i !== 4) edgeLight(headX, headY, nod, i);
    ctx.restore();
  }
  // Advance the pose between 24 Hz decisions without calling the classifier,
  // running a second choreography clock or writing the projected pose to memory.
  let between = 0,
    attackGlow = 0,
    footPulse = 0;
  function present(gap, cue) {
    if (!ctx) return;
    const p = phase,
      b = kit.beat,
      h = keys.beat,
      a = kit.accent,
      side = kit.side;
    const kick = kickBack,
      beat = pulse,
      v = vocal.accent,
      key = keys.hit,
      hand = keys.hand;
    try {
      between = active ? (clamp(gap, 0, 0.05) * danceRate) / 60 : 0;
      phase += between * TAU;
      kit.beat += between;
      keys.beat += (between * tempo) / danceRate;
      if (cue && !park && (!vigil || vigil.stand === 1)) {
        // Land the leading edges on the audible sample. Keep the crowd's
        // second row delayed and the performer assignments stable.
        attackGlow = cue.air;
        footPulse = cue.glow || 0;
        pulse = max(beat * 0.7, cue.hit);
        if (cue.hit > 0.12) {
          kit.side = cue.side;
          kit.accent = cue.hit;
        }
        keys.hit = max(key, cue.hit);
        if (interlude) keys.hand = cue.side;
        vocal.accent = max(v, 0.78 * cue.hit);
        kickBack = max(kick, 0.86 * cue.hit);
      }
      render();
    } finally {
      between = footPulse = attackGlow = 0;
      phase = p;
      kit.beat = b;
      keys.beat = h;
      kit.side = side;
      kit.accent = a;
      pulse = beat;
      kickBack = kick;
      keys.hit = key;
      keys.hand = hand;
      vocal.accent = v;
    }
  }
  function render() {
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(canvas.width / 450, 0, 0, canvas.height / 54, 0, 0);
    ctx.clearRect(0, 0, 450, 54);
    ctx.lineCap = ctx.lineJoin = 'round';
    footlights();
    backline();
    boatRide();
    if (park) {
      parkBench();
      ctx.restore();
      return;
    }
    const people = positions(),
      light = trick();
    if ((breath > 0.01 || joy > 0.01) && !boat && !interlude) {
      const who = focus >= 0 ? focus : hero;
      const xx = who < 0 || who === 1 ? 225 : people[who].x;
      halo(xx, 31, 44 + 42 * joy, 29, 'rgba(255,203,125,' + (0.17 * breath + 0.14 * joy) + ')');
    }
    boards();
    apron(people);
    if (crew) houseLight(people);
    else {
      const { drums, guitar: soloLight, voice } = lights(people);
      kitLight(people[0], drums);
      limelight(people[2], voice);
      leadLight(people[3], soloLight);
      const shared = people[1].jam?.paired || 0;
      if (shared > 0.01)
        halo(people[1].x, 25, 25, 26, 'rgba(153,224,228,' + 0.3 * shared * soloLight + ')');
    }
    const climbing = letters?.away;
    for (const d of people) if (!climbing || d.i !== 4) castShadow(d);
    // Keep tap order fixed and sort only the paint order at a crossing.
    const order = pairs.some((p) => p.closeness > 0.02)
      ? people
      : people.slice().sort((a, b) => a.y - b.y);
    for (const d of order) if (!climbing || d.i !== 4) person(d, light);
    if (climbing) letters.draw(people[4], phase, pulse);
    const palms = people[1].hi;
    if (palms && palms.touch > 0.87 && people[1].palm && people[visit.partner].palm) {
      // One small reflection across their palms. No flash or extra particles.
      halo(
        palms.x,
        palms.y,
        5.4,
        5.4,
        'rgba(255,222,157,' + 0.33 * smooth((palms.touch - 0.87) / 0.13) + ')',
      );
    }
    stageBusiness(people);
    frontRow(people);
    ctx.restore();
  }
  function step(data, rate, dt, source, corner = false, fresh = false, playhead) {
    if (fresh || track !== source) reset(source);
    dt = clamp(dt, 0.001, 0.09);
    hear(data, rate, dt);
    if (vigil && !vigil.up && keys.fade) hearKeys(data, rate, dt);
    if (park) {
      if (active) elapsed += dt;
      breathe(dt, corner);
      return;
    }
    if (vigil && listenForLift(dt)) {
      crowdStep(dt, corner);
      lamp = claim = drive = voiceFloor = 0;
      front = false;
      visit = null;
      if (active) elapsed += dt;
      if (phrase.weight !== undefined) {
        listen = makeSoloEar();
        kit = newKit();
        phrase = {};
        if (!vocal.on) vocal = newVoice();
      }
      if (vocal.on) {
        leadVocal(data, rate, dt);
        followVoice(dt, corner);
        if (active && !corner) phase += (dt * TAU * tempo) / 60;
      }
      return;
    }
    phrase = listen(data, rate, dt);
    if (hipHop) phrase.kind = '';
    accompany(dt);
    // The bright, sustained opening of this recording trips the belt classifier.
    // A seek into a later section must not restart the arrangement.
    if (introLead && (playhead ?? elapsed) < 24) {
      if (vocal.on || vocal.attack) vocal = newVoice();
    } else leadVocal(data, rate, dt);
    // A featured part keeps the instrument through the spoken lines. The kit
    // has already consumed the actual percussion evidence above.
    // A known opening can use this frame's spectrum before the slow energy
    // envelope catches up. Silent lead-in and a lone low thump stay dark.
    if (
      bluesRoom &&
      !featuredRiff &&
      active &&
      phrase.leadTone &&
      energy > 0.24 &&
      !vocal.big &&
      !phrase.kind
    )
      phrase.kind = 'solo';
    if (featuredRiff && active && (riffHit() || energy > 0.22 || scene?.act === 'solo'))
      phrase.kind = 'solo';
    if (!vigil || vigil.up) hearKeys(data, rate, dt);
    if (!active && quiet > 1.7) {
      visit = null;
      if (scene?.byEar) scene = null;
    }
    if (active) {
      elapsed += dt;
      if (!corner) conduct(dt);
    } else if (quiet > 1.7) {
      intervals = [];
      confidence = 0;
      lastAttack = -1;
      energy = 0;
    }
    followLead(dt, corner);
    followVoice(dt, corner);
    feelSong(dt, playhead);
    if (!corner) cueShow(dt, playhead);
    if (corner) {
      kit.beam = 0;
      kit.ring = 0;
    }
    if (letters) {
      if (corner || !active || hipHop || vigil || boat) letters.stop();
      else {
        const featured =
          kit.beam > 0.49 || lamp > 0.72 || vocal.swell > 0.69 || breath > 0.19 || joy > 0.55;
        const free =
          !featured &&
          !prank &&
          visit?.partner !== 4 &&
          !exchange &&
          !choice &&
          (!scene || scene.byEar) &&
          !keys.fade &&
          !keys.on &&
          spot !== 4 &&
          mode !== 'slow' &&
          visible > 0.95 &&
          !pairs.some((p) => p.linked);
        letters.tick(dt, free, breath > 0.26 || keys.ready >= 3.6 || spot === 4);
      }
    }
    crowdStep(dt, corner);
  }
  reset(null);
  return {
    render,
    step,
    reset,
    cast,
    perform,
    cheer,
    present,
    nearest,
    clearLearning,
    detachCues,
    get style() {
      return lesson;
    },
    get boat() {
      return boat;
    },
    get motion() {
      return { pulse, energy, tempo, active };
    },
    get cue() {
      return phrase.kind;
    },
    get scene() {
      return scene;
    },
    point(i) {
      spot = i;
    },
    pairs,
    bars,
    get mode() {
      return vigil && !vigil.up && vigil.stand === 0 ? 'listening' : park ? 'park' : mode;
    },
    get prank() {
      return prank;
    },
    get tempo() {
      return tempo;
    },
  };
}
// A tiny detour for Spark. The text, focus order, controls and the stage's
// hit box stay intact. Measure the type at takeoff only, never on each beat.
export function makeLetterPlay(pane, stage) {
  const title = pane.querySelector('h2');
  const sheet = document.createElement('canvas'),
    g = sheet.getContext('2d');
  let trip = null,
    wait = 0,
    hover = 0,
    armed = false,
    rest = 0,
    number = 0;
  const { sin, cos, min, max, PI } = Math;
  const unit = (t) => min(1, max(0, t)),
    s = (t) => ((t = unit(t)), t * t * (3 - 2 * t));
  const mix = (a, b, t) => a + (b - a) * t;
  function stop() {
    if (trip) {
      sheet.hidden = true;
      g.clearRect(0, 0, sheet.width, sheet.height);
      trip = null;
    }
    armed = false;
    hover = 0;
  }
  function reset(seed) {
    stop();
    wait = 9 + seed * 2.3;
    rest = 0;
  }
  sheet.className = 'sparkLetters';
  sheet.setAttribute('aria-hidden', 'true');
  sheet.hidden = true;
  sheet.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:1;user-select:none';
  pane.style.position = 'relative';
  pane.append(sheet);
  title.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse' && !trip && rest <= 0) armed = true;
  });
  title.addEventListener('pointerleave', () => {
    armed = false;
    hover = 0;
  });
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => {
      if (trip) stop();
    });
    observer.observe(pane);
    observer.observe(title);
    observer.observe(stage);
  }
  function findGrip() {
    const frame = pane.getBoundingClientRect(),
      base = stage.getBoundingClientRect();
    if (base.width < 226 || frame.width < 155 || frame.height > 360 || base.height < 23) return;
    const holder = title.querySelector('button') || title,
      node = holder.firstChild;
    if (!g || !node || node.nodeType !== 3 || !node.length || node.length > 400) return;
    const style = getComputedStyle(holder);
    if (style.direction !== 'ltr' || !style.fontSize) return;
    const range = document.createRange(),
      size = parseFloat(style.fontSize);
    g.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    // Find the outermost right serif, even if the first line is the wider one.
    // Look only at the main name. An edition and the next-song link are obstacles.
    const glyphs = [];
    let edge = null;
    for (let n = 0; n < node.length;) {
      const ch = String.fromCodePoint(node.data.codePointAt(n));
      range.setStart(node, n);
      n += ch.length;
      range.setEnd(node, n);
      if (!/\S/.test(ch)) continue;
      const r = range.getBoundingClientRect();
      if (r.width) glyphs.push({ r, ch });
      if (!r.width || (edge && r.right <= edge.r.right)) continue;
      edge = { r, ch };
    }
    if (!edge) return;
    const { r, ch } = edge,
      m = g.measureText(ch);
    if (
      !m.actualBoundingBoxAscent ||
      r.right > frame.right - 20 ||
      r.left < frame.left ||
      r.top < frame.top ||
      r.bottom > frame.bottom
    )
      return;
    const baseline =
      (r.top + r.bottom + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent || size * 0.56)) * 0.5;
    const x = min(r.right, r.left + m.actualBoundingBoxRight) - frame.left - 1;
    const y = baseline - m.actualBoundingBoxAscent - frame.top + 0.7;
    const low = baseline + max(0, m.actualBoundingBoxDescent) - frame.top - 0.7;
    const scale = min(1, max(0.69, base.width / 450)),
      floor = base.top - frame.top;
    if (y < 18 * scale || low - y < 7 || floor - y < 18 || floor < 0 || floor + base.height > 480) return;
    // The roof belongs to the first line. Never run between two lines,
    // through a byline or over a suffix. The final serif is still a safe perch.
    range.selectNodeContents(node);
    const row = Array.from(range.getClientRects()).find((rect) => rect.height && rect.width);
    const roof =
      baseline - max(m.actualBoundingBoxAscent, g.measureText('H').actualBoundingBoxAscent) - frame.top;
    // Cache the ink heights. The cap line leaves shoes hovering over lowercase letters.
    const ledges = glyphs
      .filter((b) => Math.abs(b.r.top - r.top) < 1 && b.r.right > frame.left + x - 80)
      .map((b) => ({
        l: b.r.left - frame.left,
        r: b.r.right - frame.left,
        h: baseline - frame.top - max(size * 0.38, g.measureText(b.ch).actualBoundingBoxAscent),
      }));
    let run =
      row && Math.abs(row.top - r.top) < 1 && roof > 20 * scale
        ? min(61 * scale, x + frame.left - row.left - 9 * scale)
        : 0;
    // When 'Next' is wider than the title, go around the outside of
    // the line. Stay inside the listening pane's existing right padding.
    const margin = max(0, min(17, pane.parentElement.getBoundingClientRect().right - frame.right - 2));
    let wing = 0;
    for (const el of pane.querySelectorAll('p,h2 span,.cpState')) {
      if (el.hidden) continue;
      range.selectNodeContents(el);
      for (const b of range.getClientRects()) {
        if (
          b.height &&
          b.bottom > frame.top + roof - 21 * scale &&
          b.left < frame.left + x + 6 * scale &&
          b.top < frame.top + y
        ) {
          run = min(run, x + frame.left - b.right - 8 * scale);
        }
        if (!b.height || b.right <= frame.left + x - 4 * scale || b.left >= frame.left + x + 17 * scale)
          continue;
        if (b.top >= baseline + 3 && el.matches('p')) {
          wing = max(wing, min(frame.width, b.right - frame.left) + 10 * scale);
        } else if (b.bottom > frame.top + y - 17 * scale) return;
      }
    }
    const height = Math.ceil(floor + base.height);
    if (wing > frame.width + margin - 9 * scale) return;
    const sheetWidth = frame.width + (wing ? margin : 0);
    sheet.width = Math.ceil(sheetWidth * 3);
    sheet.height = height * 3;
    sheet.style.width = sheetWidth + 'px';
    sheet.style.height = height + 'px';
    sheet.hidden = false;
    const extra = run >= 14 && !armed && number % 3 !== 1 ? 2.6 : 0;
    return {
      x,
      y,
      roof,
      run,
      wing,
      ledges,
      extra,
      low,
      scale,
      floor,
      ratio: base.width / 450,
      dx: base.left - frame.left,
      node,
      word: node.data,
      time: 0,
      side: ++number % 2 ? 1 : -1,
    };
  }
  function tick(dt, allowed, retreat) {
    rest = max(0, rest - dt);
    if (trip) {
      if (!trip.node.isConnected || trip.node.data !== trip.word) {
        stop();
        return;
      }
      trip.time += dt;
      if (retreat) trip.leaving = true;
      if (trip.leaving) trip.time += dt * 1.65;
      if (trip.time >= 5.3 + trip.extra) stop();
      return;
    }
    wait -= dt;
    if (armed) hover += dt;
    if (!allowed || rest > 0 || (wait > 0 && hover < 0.55)) return;
    trip = findGrip();
    armed = false;
    hover = 0;
    rest = trip ? 15 : 3;
    wait = trip ? 24 + Math.random() * 17 : 8;
  }
  function draw(d, beat, pulse) {
    if (!trip) return;
    const { time: now, x, y, low, scale: k, ratio, dx, floor, side, extra, run, roof } = trip;
    const u = min(extra, max(0, now - 2.91)),
      t = now - u;
    // Plant the supporting foot, hop an ascender, glance over the brim, dash back.
    const dash = s(u / 0.25) * s((extra - u) / 0.26),
      out = s((u - 0.17) / 0.95),
      back = s((u - 1.44) / 0.96);
    const flight = out - back,
      turn = u > 1.36 ? -1 : 1;
    const rhythm = (flight * run) / (k * 2.23),
      stride = sin(rhythm);
    const skip = sin(PI * unit((u - 0.49) / 0.35)),
      peek = sin(PI * unit((u - 1.07) / 0.41));
    const bounce = 0.63 * stride * stride + 3.5 * skip + peek * (1 + pulse);
    const home = dx + d.x * ratio,
      ground = floor + d.y * ratio;
    // Arms catch the foot of the last letter, stagger up to its cap,
    // then let go one at a time. The line itself never moves.
    const leap = unit((t - 0.26) / 0.69),
      up = s((t - 1.05) / 1.17),
      hoist = s((t - 2.18) / 0.71);
    const letGo = s((t - 3.82) / 0.26),
      drop = unit((t - 3.86) / 0.96);
    const settle = sin(PI * unit((t - 4.82) / 0.48)),
      wind = sin(PI * unit(t / 0.26));
    const hang = s((t - 0.72) / 0.26) * (1 - letGo),
      grip = mix(low, y, up);
    const rock = sin((t - 0.96) * 5.6) * hang;
    const rise = leap * (2 - leap),
      travel = s(leap) * (1 - s(drop));
    const sway = (3 * rock + sin(beat) * 0.75) * hang;
    const perched = hoist * (1 - letGo),
      tip = sin(PI * unit((t - 2.89) / 0.82)) ** 2;
    let px = mix(home, x + (9.6 + sway - 6.2 * perched) * k, travel) + side * 5 * k * sin(PI * drop);
    let py =
      mix(
        ground - 10.6 * ratio,
        grip + (14 - 14.5 * hoist + 1.45 * rock + 0.75 * sin(beat)) * k,
        rise * (1 - drop * drop),
      ) +
      k * (4 * wind + 3.6 * settle - 9 * sin(PI * drop));
    const a = mix(mix(ratio / 0.94, k, travel), k * 0.78, dash);
    if (trip.wing && (t < 0.95 || t > 3.86)) {
      const v = t < 0.95 ? leap : 1 - drop;
      const approach = s(v / 0.32),
        climb = unit((v - 0.29) / 0.47),
        swing = s((v - 0.71) / 0.29);
      px = mix(mix(home, trip.wing, approach), x + (9.6 + sway - 6.2 * perched) * k, swing);
      py =
        mix(
          ground - 10.6 * ratio + 4 * k * wind + 3.6 * k * settle,
          grip + (14 - 14.5 * hoist + 1.45 * rock + 0.75 * sin(beat)) * k,
          climb * (2 - climb),
        ) -
        k * (2.1 * sin(PI * approach) + 4 * sin(PI * swing));
    }
    px = mix(px, x - 3 * k - run * flight, dash);
    if (dash) {
      let ledge = roof + 12 * k;
      for (const step of trip.ledges) {
        const gap = max(0, step.l - px, px - step.r);
        ledge = min(ledge, step.h + (12 * k + Math.abs(step.h - roof)) * s(gap / (9 * k)));
      }
      py = mix(py, ledge - (10.2 + bounce) * a, dash);
    }
    const ink = '#061512',
      gold = '#f2ce82';
    g.setTransform(3, 0, 0, 3, 0, 0);
    g.clearRect(0, 0, sheet.width / 3, sheet.height / 3);
    g.save();
    g.translate(px, py);
    g.scale(turn * a, a);
    const glint = g.createRadialGradient(0, -4, 0, 0, -4, 24);
    glint.addColorStop(0, 'rgba(255,224,146,.24)');
    glint.addColorStop(1, 'rgba(255,224,146,0)');
    g.fillStyle = glint;
    g.fillRect(-24, -28, 48, 48);
    g.lineCap = g.lineJoin = 'round';
    function line(x0, y0, x1, y1, w, c = ink) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    }
    function disk(cx, cy, w, h, c = ink) {
      g.beginPath();
      g.ellipse(cx, cy, w, h, 0, 0, 2 * PI);
      g.fillStyle = c;
      g.fill();
    }
    const shoulder = -1.2 - 0.48 * sway - 0.85 * perched,
      neck = -7 + 1.4 * (wind + settle);
    // Swing the legs off the edge and tuck them in for the landing.
    for (const j of [-1, 1]) {
      const swing = sin(t * 6.1 + j * 1.7) * hang,
        fold = 3.3 * (wind + settle) + 3.7 * sin(PI * drop);
      const heel = mix(3.65 * j + hang * (4.2 + 3 * swing) + fold * 0.5, j * (2.2 + 5.6 * stride), dash);
      const sole = mix(
        9.55 - fold - hang * (2.72 + 2.55 * swing),
        9.55 - 3.4 * max(0, j * cos(rhythm)) - skip * 2.5,
        dash,
      );
      line(0, 0, -2.8 + j * 2.9, sole * 0.45, 2.85);
      line(-2.8 + j * 2.9, sole * 0.45, heel, sole, 1.97);
      line(heel, sole, heel - 2.13, sole + 0.1, 2.18);
    }
    line(0.2, 0, shoulder, neck, 5.4);
    line(0.8, -1, shoulder + 0.8, neck, 2.75);
    for (const j of [-1, 1]) {
      const sx = shoulder + j * 1.64,
        sy = neck + 0.85;
      const gripTime =
        (1 - dash) *
        s((t - (j === -1 ? 0.67 : 0.81)) / 0.23) *
        (1 - s((t - (j === -1 ? 3.65 : 2.49)) / 0.27));
      const step = s((t - (j === -1 ? 1.26 : 1.02)) / 0.95);
      const wave = j === 1 ? tip : 0;
      let hx = mix(
        mix(sx + j * (4.3 + sin(beat)), (x - px) / a + j * 0.95, gripTime),
        shoulder + 1.72,
        wave,
      );
      let hy = mix(
        mix(
          sy + 5.8 - perched * (11.4 + 2.4 * sin(beat) + pulse * 2) - 9 * sin(PI * drop),
          (mix(low, y, step) - py) / a,
          gripTime,
        ),
        neck - 5.55,
        wave,
      );
      hx = mix(hx, sx - j * 5.4 * stride - 2.3 - 1.6 * peek, dash);
      hy = mix(hy, sy + 2.4 - 2 * stride * stride - (j === -1 ? peek * 8.5 : 2.2 * skip), dash);
      const ex = (hx + sx) * 0.5 + j * 2.4,
        ey = (hy + sy) * 0.5 + 2.4;
      line(sx, sy, ex, ey, 2.47);
      line(ex, ey, hx, hy, 1.84);
      disk(hx, hy, 1.35, 1.36);
      if (gripTime > 0.84) line(hx - 0.44, hy - 0.9, hx + 0.7, hy - 0.78, 0.68, gold);
    }
    g.translate(shoulder - 0.75, neck - 3.55);
    g.rotate(0.16 + 0.3 * hang - 0.36 * perched + 0.12 * sin(beat));
    disk(0, 0, 2.8, 3.2);
    disk(-2.5, 0.4, 1, 1);
    g.rotate(-0.47 * tip);
    g.translate(0, -tip * 0.69);
    disk(0, -2, 3.55, 2.32);
    line(0.1, -2.1, -5.21, -2.62, 1.28);
    line(-1.2, -2.36, 2.6, -2.02, 1.03, gold);
    g.restore();
  }
  return {
    get away() {
      return !!trip;
    },
    reset,
    stop,
    tick,
    draw,
  };
}

// Taps and keyboard cheers never reach the player transport.
export function audience(canvas, band, enabled) {
  let which = 0,
    focus = false,
    isOn = false;
  function label() {
    const a = band.cast[which];
    canvas.setAttribute(
      'aria-label',
      'Cheer for ' + a.name + '. Left or right chooses a dancer. Enter cheers.',
    );
    canvas.title = 'Cheer for ' + a.name + (a.showing ? ' · Help them remember this move' : '');
  }
  function select(i) {
    band.point(i);
    if (which === i) return;
    which = i;
    label();
  }
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    return band.nearest((450 * (e.clientX - r.left)) / Math.max(1, r.width));
  }
  canvas.addEventListener('pointermove', (e) => {
    if (isOn && enabled() && e.pointerType !== 'touch') select(hit(e));
  });
  canvas.addEventListener('pointerleave', () => {
    if (!focus) band.point(-1);
  });
  canvas.addEventListener('focus', () => {
    focus = canvas.matches(':focus-visible');
    if (focus) select(which);
  });
  canvas.addEventListener('blur', () => {
    focus = false;
    band.point(-1);
  });
  canvas.addEventListener('click', (e) => {
    if (!isOn || !enabled()) return;
    e.stopPropagation();
    if (e.detail) select(hit(e));
    band.cheer(which);
    if (!focus) band.point(-1);
  });
  canvas.addEventListener('keydown', (e) => {
    if (!isOn || !enabled() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key.startsWith('Arrow')) select((which + (e.key === 'ArrowRight' ? 1 : 4)) % 5);
    else if (!e.repeat) band.cheer(which);
  });
  return (on) => {
    if (isOn === on) return;
    isOn = on;
    if (on) {
      canvas.removeAttribute('aria-hidden');
      canvas.tabIndex = 0;
      canvas.setAttribute('role', 'button');
      label();
    } else {
      canvas.removeAttribute('role');
      canvas.removeAttribute('tabindex');
      canvas.removeAttribute('title');
      canvas.removeAttribute('aria-label');
      canvas.setAttribute('aria-hidden', 'true');
      band.point(-1);
      focus = false;
    }
  };
}
