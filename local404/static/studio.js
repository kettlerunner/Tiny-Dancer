import { $, el, button, option, api, toast, ask, save, pulse, pressed } from './ui.js';
import { makeEnsemble } from './stage.js';

export function studio(boot, stage, current, view) {
  const prefs = boot.prefs;
  let library = prefs.moves || [],
    examples = prefs.coach || [],
    following = prefs.following || [],
    posts = [];
  let steps = [0, 18, 27, 42],
    parent = 0,
    page = 0,
    only = false,
    onStage = false,
    previewing = true;
  const rehearsal = makeEnsemble($('preview')),
    signal = new Uint8Array(1024);
  const demo = { genre: 'groove', bpm: 120, title: 'Union break' };
  rehearsal.reset(demo);
  let last = 0,
    t = 0;
  function frame(now, reduce) {
    if (!previewing || now - last < (reduce ? 1200 : 32)) return;
    const dt = Math.min(0.08, (now - last) / 1000);
    t += dt;
    last = now;
    pulse(signal, t);
    rehearsal.step(signal, 48000, dt, demo);
    rehearsal.render();
  }
  function names() {
    const list = $('performer'),
      prior = list.value;
    list.length = 1;
    stage.cast.forEach((a, i) => option(list, a.name, i));
    list.value = prior || '-1';
  }
  const menus = [
    ['feet', ['Rock', 'Slide', 'Bounce', 'Tiptoe']],
    ['hands', ['Wrist roll', 'Scoop', 'Low swing', 'Snap', 'Point']],
    ['timing', ['On beat', 'Offbeat', 'Elastic']],
  ];
  for (const [name, items] of menus) {
    items.forEach((x, i) => option($(name), x, i));
    $(name).onchange = () => {
      steps[page] = +$('feet').value + 4 * $('hands').value + 20 * $('timing').value;
      render();
    };
  }
  const move = () => ({ v: 1, name: $('moveName').value.trim(), steps: [...steps], parent });
  function update() {
    const who = +$('performer').value;
    rehearsal.perform(steps, who);
    stage.perform(onStage ? steps : null, who);
    $('perform').textContent = onStage ? 'Let them improvise' : 'Try on stage';
  }
  function render() {
    const buttons = steps.map((n, i) => {
      const b = button(
        i + 1 + ' · ' + String(n).padStart(2, '0'),
        () => {
          page = i;
          render();
        },
        page === i ? 'sel' : '',
      );
      b.title = 'Beats ' + (i * 4 + 1) + '–' + (i * 4 + 4);
      return b;
    });
    if (steps.length < 8)
      buttons.push(
        button('+ 4 beats', () => {
          steps.push(steps[page]);
          page = steps.length - 1;
          render();
        }),
      );
    if (steps.length > 1)
      buttons.push(
        button('Remove', () => {
          steps.splice(page, 1);
          page = Math.min(page, steps.length - 1);
          render();
        }),
      );
    $('sequence').replaceChildren(...buttons);
    const n = steps[page];
    $('feet').value = n % 4;
    $('hands').value = Math.floor(n / 4) % 5;
    $('timing').value = Math.floor(n / 20);
    update();
  }
  function load(packet, source = packet.parent) {
    steps = [...packet.steps];
    parent = source;
    page = 0;
    $('moveName').value = packet.name;
    onStage = false;
    render();
  }
  function open() {
    const song = current();
    $('rehearse').disabled = !song?.id;
    const n = song?.sections?.length;
    $('training').textContent =
      (n
        ? n + ' loud sections learned. '
        : song?.id
          ? 'Rehearse the current recording to anticipate its changes. '
          : '') + 'Each step lasts four beats. The preview is silent.';
    $('examples').textContent =
      examples.length +
      ' examples on this device. Rate a routine or cheer a dancer mid-move. Learn a mix tries new combinations for this style, tempo and energy.';
    if (!examples.length) $('examples').textContent += ' Until then, it improvises.';
    $('guest').hidden = !boot.model;
    saved();
    names();
  }
  function saved() {
    $('saved').replaceChildren();
    if (!library.length) $('saved').append(el('p', 'Save a routine here, or import one from Community.'));
    library.forEach((m, i) => {
      const row = el('div', null, 'row');
      row.append(
        button(m.name, () => {
          load(m);
          $('moveName').focus();
        }),
        button('Forget', () => {
          library.splice(i, 1);
          save('moves', library);
          saved();
        }),
      );
      $('saved').append(row);
    });
  }
  $('performer').onchange = update;
  $('previewPlay').onclick = () => {
    previewing = !previewing;
    $('previewPlay').textContent = previewing ? 'Pause preview' : 'Resume preview';
  };
  $('perform').onclick = () => {
    onStage = !onStage;
    update();
    if (onStage) toast('Routine cued for free dancers. Instrument solos and the park take priority.');
  };
  $('keep').onclick = async () => {
    const packet = move();
    await api('encode', packet);
    if (library.length >= 200) throw Error('The locker holds 200 moves. Forget one to make room.');
    library.unshift(packet);
    await save('moves', library);
    saved();
    toast('Saved on this device');
  };
  $('copy').onclick = async () => {
    const { code } = await api('encode', move());
    try {
      await navigator.clipboard.writeText(code);
      toast('Dance code copied');
    } catch {
      $('code').value = code;
      $('code').select();
      toast(navigator.maxTouchPoints ? 'Touch and hold the code to copy it.' : 'Press Ctrl+C to copy the selected code.');
    }
  };
  $('import').onclick = async () => {
    load(await api('decode', { code: $('code').value }));
    $('moveName').focus();
    toast('Preview loaded. Save to keep it.');
  };
  $('share').onclick = async () => {
    const packet = move();
    await api('encode', packet);
    if (
      await ask(
        'Share “' + packet.name + '”?',
        'Open a public GitHub draft with the name, steps and remix credit. Anyone can reuse posted moves under MIT. No audio, song information or training history is included. Review it on GitHub before you post.',
      )
    ) {
      await api('share', packet);
    }
  };
  function context() {
    return {
      style: stage.style,
      tempo: Math.min(400, Math.round(stage.tempo || 110)),
      energy: Math.max(0, Math.min(1, stage.motion.energy || current()?.energy || 0.45)),
    };
  }
  async function suggest(guest) {
    const button = $(guest ? 'guest' : 'coach');
    button.disabled = true;
    try {
      const r = await api('train', { ...context(), model: guest });
      load({ name: guest ? 'Guest list' : 'Collective bargaining', steps: r.steps, parent });
      toast(r.n ? 'Learned from ' + r.n + ' examples' : 'First improvisation. Give it a vote.');
    } finally {
      button.disabled = false;
    }
  }
  $('coach').onclick = () => suggest(false);
  $('guest').onclick = () => suggest(true);
  function teach(ids, style, tempo, energy, score) {
    const styles = ['flamenco', 'salsa', 'reggae', 'swing', 'blues', 'disco', 'street', 'rock', 'groove'];
    const ctx = [styles.indexOf(style), Math.round(tempo / 30), Math.round(energy * 4)];
    examples.push(...ids.map((id) => [id, ctx, score]));
    examples = examples.slice(-512);
    save('coach', examples);
    open();
  }
  for (const [id, score] of [
    ['approve', 1],
    ['reject', -1],
  ])
    $(id).onclick = () => {
      const { style, tempo, energy } = context();
      teach(steps, style, tempo, energy, score);
      toast('Coach updated · ' + style);
    };
  $('resetLearn').onclick = async () => {
    if (
      await ask(
        'Forget the training?',
        'Clear dance votes and remembered song peaks. Saved moves, track rehearsals and song likes stay.',
      )
    ) {
      examples = [];
      stage.clearLearning();
      await save('coach', []);
      open();
    }
  };
  $('rehearse').onclick = async () => {
    const track = current();
    if (!track?.id) return;
    $('rehearse').disabled = true;
    $('training').textContent = 'Listening locally for changes in energy…';
    try {
      const { sections } = await api('rehearse', { id: track.id });
      track.sections = sections;
      toast(
        sections.length
          ? sections.length + ' loud sections learned for this recording'
          : 'No distinct changes found. The band will follow the live beat.',
      );
    } finally {
      open();
    }
  };
  function show() {
    const list = posts.filter((r) => !only || following.includes(r.author));
    $('network').textContent = list.length
      ? list.length + ' routines · Reactions and comments open on GitHub.'
      : only
        ? 'Follow a choreographer on the board to see their work here.'
        : 'No moves on the latest page yet. The floor is yours.';
    $('feed').replaceChildren();
    for (const r of list) {
      const item = el('div', null, 'post'),
        actions = el('div', null, 'row wrap');
      item.append(
        el('h2', r.move.name),
        el(
          'small',
          '@' +
            r.author +
            ' · ' +
            r.move.steps.length * 4 +
            ' beats · ' +
            r.applause +
            ' cheers · ' +
            r.comments +
            ' comments',
        ),
      );
      actions.append(
        button(
          'Preview & remix',
          () => {
            load(r.move, r.number);
            view('moves');
          },
          'pill',
        ),
        button(following.includes(r.author) ? 'Unfollow' : 'Follow', () => {
          following = following.includes(r.author)
            ? following.filter((x) => x !== r.author)
            : [...following, r.author];
          save('following', following);
          show();
        }),
        button('Discuss ↗', () => api('thread', { number: r.number })),
      );
      if (r.move.parent)
        actions.append(
          button('Original #' + r.move.parent, () => api('thread', { number: r.move.parent })),
        );
      item.append(actions);
      $('feed').append(item);
    }
  }
  $('board').onclick = async () => {
    $('board').disabled = true;
    $('network').textContent = 'Checking the public board…';
    try {
      posts = await api('community', {});
      $('board').textContent = 'Refresh board';
      show();
    } catch {
      $('network').textContent =
        'Cannot load GitHub right now. Try Discussions or paste a dance code in Moves.';
    } finally {
      $('board').disabled = false;
    }
  };
  $('following').onclick = () => {
    only = !only;
    pressed($('following'), only);
    show();
  };
  $('browse').onclick = () => api('thread', { number: 0 });
  render();
  open();
  return {
    frame,
    open,
    names,
    cheer: (id, style, tempo, energy) => teach([id], style, tempo, energy, 1),
  };
}
