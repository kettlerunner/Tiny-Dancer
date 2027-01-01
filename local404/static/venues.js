// Tiny Dancer • sets for the same 450-unit stage. Only the lights redraw on a beat.
const venues = ['gym', 'garage', 'arena', 'park', 'club'];
export function venueFor(track) {
  if (!track) return 'club';
  if (venues.includes(track.scene)) return track.scene;
  const title = (track.title || '').trim(),
    artist = (track.artist || '').trim();
  if (/^teenage dirtbag\b/i.test(title)) return 'gym';
  if (/^liam lynch$/i.test(artist) && /^united states of whatever\b/i.test(title)) return 'garage';
  if (/^bon jovi$/i.test(artist) && /^livin['’]?\s+on\s+a\s+prayer\b/i.test(title)) return 'arena';
  if (/\b(high school|prom night|school dance|homecoming dance)\b/i.test(title)) return 'gym';
  if (/\b(garage rock|garage punk)\b/i.test(track.genre || '')) return 'garage';
  if (/\b(arena rock|stadium rock|power ballad)\b/i.test(track.genre || '')) return 'arena';
  if (
    /piano|nocturne|pianist|comptine|ludovico einaudi|yann tiersen/i.test(
      [title, artist, track.genre].join(' '),
    ) &&
    !/rock|metal|punk/i.test(track.genre || '') &&
    (track.energy ?? 0) < 0.65
  )
    return 'park';
  return 'club';
}

function paintSet(c, room) {
  const box = (color, x, y, w, h) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function path(pts) {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  }
  function stroke(color, width, ...pts) {
    path(pts);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function shape(color, ...pts) {
    path(pts);
    c.fillStyle = color;
    c.fill();
  }
  function dot(color, x, y, r) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  function fade(y, h, ...colors) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    box(g, 0, y, 450, h);
  }
  function pair(draw) {
    c.save();
    draw();
    c.translate(450, 0);
    c.scale(-1, 1);
    draw();
    c.restore();
  }
  c.lineJoin = 'round';
  const gold = '#fabd6c',
    red = '#be5542',
    ink = '#0c2027',
    ivory = '#fff1c0';
  if (room === 'gym') {
    // Dusk through clerestory windows. The backboards and sloping bleachers frame the cast.
    fade(0, 72, '#132534', '#37616b', '#344b4d', '#183130');
    for (let i = 0; i < 24; i++) {
      const x = i * 19 - 2;
      box('#182f3b', x, 3, 18.4, 19.5);
      box('#508496', x + 1, 4, 16, 17);
      box('#db926b', x + 1, 14, 16, 7);
      for (let j = 0; j < 3; j++) box('#173541', x + 4.8 + 4.15 * j, 4, 0.65, 17);
      box('#112f3d', x, 10, 18, 0.7);
      box('#193846', x, 16, 18, 0.6);
    }
    fade(2, 20, '#0c2738b0', '#97b4bc10', '#fdab7370');
    box('#263036', 0, 0, 450, 4);
    box(ink, 0, 22, 450, 2);
    box('#ffc08955', 0, 24, 450, 0.8);
    for (let x = 0; x < 456; x += 38) {
      box('#172f37', x - 2, 0, 3.8, 54);
      box('#c4ae8740', x + 1, 2, 0.6, 52);
    }
    box('#973e37', 0, 39, 450, 3);
    box('#e8ac6a', 0, 42, 450, 1);
    for (let i = 0; i < 15; i++) {
      const x = 7 + i * 30;
      box('#1e3d44', x, 46, 28, 22);
      box('#355257', x + 1, 47, 26, 21);
    }
    pair(() => {
      for (let j = 0; j < 6; j++) {
        box('#663b2c', 0, 46 + j * 4, 100 + j * 7, 3.5);
        box('#cb8151', 0, 45 + j * 4, 100 + j * 7, 1);
      }
      // Score banners and foil stars.
      for (let i = 0; i < 3; i++) {
        const x = 98 + i * 27,
          y = 5 + i * 1.3;
        shape('#15262f55', x - 10, y + 1, x + 12, y + 1, x + 12, y + 26, x + 1, y + 31, x - 10, y + 26);
        shape(
          i === 1 ? '#173b4e' : '#9e4036',
          x - 10,
          y,
          x + 10,
          y,
          x + 10,
          y + 24,
          x,
          y + 29,
          x - 10,
          y + 24,
        );
        stroke(gold, 0.8, x - 9, y, x - 9, y + 23, x, y + 27, x + 9, y + 23, x + 9, y);
        box(gold, x - 9, y + 2, 18, 1.3);
        const points = [];
        for (let n = 0; n < 10; n++) {
          const a = (n * Math.PI) / 5 - Math.PI / 2,
            r = n % 2 ? 2.35 : 5.65;
          points.push(x + r * Math.cos(a), y + 13 + r * Math.sin(a));
        }
        shape(ivory, ...points);
        box(gold, x - 6, y + 21, 12, 0.8);
      }
      // Hoop, glass, box, rim and a woven net.
      for (const x of [37, 55]) stroke(ink, 1.4, x, 0, x, 25);
      box('#12222c88', 27, 20, 42, 24);
      box('#c0d0bd', 25, 18, 42, 24);
      box('#4b6670', 26, 19, 40, 22);
      box('#c9d9c633', 28, 21, 36, 18);
      stroke(ivory, 1.1, 38, 38, 38, 28, 54, 28, 54, 38);
      for (let j = 0; j < 7; j++) {
        const x = 37 + 3 * j;
        stroke('#f7e3b6cf', 0.48, x, 38, 46 + (x - 46) * 0.59, 49);
        stroke('#f7e3b6ae', 0.45, x, 38, 46 + (x - 46) * 0.59 + (j < 3 ? 4 : -4), 49);
      }
      box('#783127', 35.5, 37, 21, 2);
      box('#ff8042', 35, 36, 22, 1.6);
      // Two strings of pennants, sagging under their own weight.
      for (let i = 0; i < 18; i++) {
        const x = i * 11,
          y = 1 + 8.5 * Math.sin((i * Math.PI) / 18);
        stroke('#0d252d', 0.6, x, y, x + 11, 1 + 8.5 * Math.sin(((i + 1) * Math.PI) / 18));
        shape([red, '#eac284', '#307e83'][i % 3], x + 0.5, y, x + 10, y + 0.8, x + 5.9, y + 7 + (i % 2));
      }
    });
    // Home and away are tied. The school mascot may have lost the manual.
    box('#121d25a0', 190, 4, 72, 28);
    box('#b3784c', 189, 2, 72, 28);
    box(ink, 190, 3, 70, 26);
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.font = 'bold 5.2px sans-serif';
    for (const [x, label] of [
      [203, 'HOME'],
      [247, 'AWAY'],
    ]) {
      c.fillStyle = ivory;
      c.fillText(label, x, 8);
      box('#070f17', x - 10, 12, 20, 14);
      c.save();
      c.font = 'bold 13px monospace';
      c.fillStyle = '#ff9960';
      c.fillText('04', x, 19.7);
      c.restore();
    }
    box('#060e16', 214, 6, 22, 10);
    c.fillStyle = '#ffe085';
    c.font = 'bold 7.4px monospace';
    c.fillText('4:04', 225, 11.7);
    c.fillStyle = '#9ab3a9';
    c.font = 'bold 4px sans-serif';
    c.fillText('PERIOD', 225, 20);
    dot(gold, 221, 24.5, 0.95);
    dot(gold, 225, 24.5, 0.95);
    dot('#516768', 229, 24.5, 0.95);
    fade(64, 20, '#835434', '#533b2e', '#16282a');
    for (let i = -12; i <= 12; i++) stroke('#36292096', 0.42, 225 + i * 18, 64, 225 + i * 26, 84);
    for (let i = 0; i < 4; i++) box('#f3b77452', 0, 64 + i * i * 1.25, 450, 0.4);
    stroke('#efbe85a6', 0.6, 21, 84, 79, 65, 371, 65, 429, 84);
    c.strokeStyle = '#f2daa892';
    c.lineWidth = 0.6;
    c.beginPath();
    c.ellipse(225, 72, 52, 5, 0, 0, Math.PI * 2);
    c.stroke();
  } else if (room === 'garage') {
    fade(0, 84, '#251f29', '#924c38', '#593238', '#171d26');
    for (let y = 0; y < 65; y += 5)
      for (let i = -1; i < 29; i++) box('#241d2447', i * 16 + ((y / 5) % 2) * 8, y, 15.25, 4.2);
    box('#1b222a', 83, 5, 284, 61);
    for (let i = 0; i < 12; i++) {
      box('#5f5c57', 86, 8 + i * 4.6, 278, 4.1);
      box('#b89e7e65', 86, 8 + i * 4.6, 278, 0.6);
    }
    pair(() => {
      for (let j = 0; j < 2; j++) {
        const y = 21 + j * 23;
        box('#17191b', 17, y, 40, 22);
        box('#44403a', 19, y + 2, 36, 18);
        for (const x of [29, 45]) {
          dot('#252425', x, y + 11, 8);
          dot('#13191e', x, y + 11, 6);
          dot('#766149', x, y + 11, 2.4);
        }
        for (let n = 0; n < 17; n++) box('#d3bf8560', 19 + 2 * n, y + 2, 0.25, 18);
      }
      box(ink, 20, 14, 34, 7);
      box(gold, 22, 16, 26, 2);
      dot('#eb6f4b', 51, 17, 1);
      stroke(ink, 1.2, 0, 8, 28, 5, 53, 9, 87, 1);
    });
    for (let i = 0; i < 21; i++) {
      const x = 84 + i * 14,
        y = 1 + 12 * Math.sin((i * Math.PI) / 20);
      stroke('#131e23', 0.7, x, y, x + 14, 1 + 12 * Math.sin(((i + 1) * Math.PI) / 20));
      dot(i % 2 ? gold : ivory, x, y + 2, 1.25);
    }
    fade(64, 20, '#342c32', '#1b232a');
  } else {
    fade(0, 84, '#0a1528', '#383456', '#48606a', '#1a2435');
    for (let row = 0; row < 5; row++) {
      for (let x = 0; x < 450; x += 3.8) {
        const y = 19 + row * 5.2 - 15 * ((x - 225) / 225) ** 2;
        box('#111c30aa', x, y, 4, 4);
        const n = Math.sin(row + 43 * x);
        dot(n > 0.72 ? ivory : n > 0 ? '#e28969' : '#83abaa', x, y + 2, n > 0.72 ? 0.72 : 0.41);
      }
    }
    pair(() => {
      for (let j = 0; j < 2; j++) box('#142132', 28 + j * 14, 6, 1, 63);
      for (let j = 0; j < 6; j++)
        stroke('#111828', 0.9, 28, 6 + j * 10, 42, 16 + j * 10, 28, 26 + j * 10);
      box(ink, 19, 1, 33, 14);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) dot(ivory, 23 + i * 6, 5 + j * 6, 2.2);
    });
  }
  fade(24, 44, '#101e2500', '#172b3157', '#10212899');
  fade(66, 18, '#15242a00', '#081a22c0');
}

// Keep the band, hit targets, depth, and floor in the same coordinate system.
// Give a themed set headroom above the action rather than shrinking the cast.
export function makeSet(canvas) {
  let room, plate;
  const lamps = [];
  return {
    reset(name) {
      const tall = ['gym', 'arena', 'garage'].includes(name);
      const h = Math.round((canvas.width * (tall ? 84 : 54)) / 450);
      if (name === room && h === canvas.height && (!plate || plate.width === canvas.width)) return;
      room = name;
      canvas.dataset.venue = room;
      if (canvas.height !== h) canvas.height = h;
      plate = null;
      lamps.length = 0;
      if (!tall) return;
      plate = document.createElement('canvas');
      plate.width = canvas.width;
      plate.height = h;
      const base = plate.getContext('2d');
      base.scale(plate.width / 450, h / 84);
      paintSet(base, room);
      for (const x of room === 'arena' ? [35, 415] : [78, 177, 273, 372]) {
        const g = base.createRadialGradient(x, 18, 0, x, 18, 41);
        g.addColorStop(0, room === 'arena' ? '#bfd9ff' : '#ffca79');
        g.addColorStop(1, '#fedc9c00');
        lamps.push([x, g]);
      }
    },
    draw(c, time, pulse, energy) {
      const lift = plate ? 30 : 0;
      c.setTransform(canvas.width / 450, 0, 0, canvas.height / (54 + lift), 0, 0);
      c.clearRect(0, 0, 450, 54 + lift);
      if (!plate) return;
      c.drawImage(plate, 0, 0, 450, 84);
      c.save();
      for (const [x, g] of lamps) {
        c.globalAlpha = 0.095 + 0.055 * Math.sin(time * 0.86 + x) + 0.1 * energy + 0.11 * pulse;
        c.fillStyle = g;
        c.fillRect(x - 42, 0, 84, 60);
      }
      c.restore();
      c.translate(0, lift);
    },
  };
}
