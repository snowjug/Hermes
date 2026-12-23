// Reusable scene templates: with these, a new hero is mostly data. Every T.* call registers one scene (player.js) with a
// music part and its sound cues. All words on screen are passed in (Hinglish). Cue words ("at") can be the spoken
// Devanagari word or the Hinglish caption word of the scene's line; a number means seconds after the scene starts.
// Keep text out of the Shorts UI: below y=1536, and right of x=950 between y=864 and y=1536.
'use strict';

const T = (() => {
  // ------------------------------------------------------------ helpers
  /** Seconds after the scene starts for a cue: a number, a word of `line`, or nothing (fallback). */
  const when = (s, line, at, fallback = 0) => (at == null ? fallback : typeof at === 'number' ? at : s.w(line, at));
  const lineOf = (from, line) => line ?? (Array.isArray(from) ? from[0] : from);

  /** One camera move per scene (episode 1's range: up to a 16 % push and a 120 px drift). */
  function camera(c, s, { z0 = 1, z1 = 1.08, fx = W / 2, fy = H * 0.62, dx = 0, dy = 0 } = {}, fn) {
    const z = lerp(z0, z0 + clamp(z1 - z0, -0.16, 0.16), s.p);
    c.save(); c.translate(fx + clamp(dx, -120, 120) * s.p, fy + clamp(dy, -120, 120) * s.p); c.scale(z, z); c.translate(-fx, -fy); fn(); c.restore();
  }
  function ground(c, y, color, edge) {
    c.beginPath(); c.moveTo(-100, y + 20);
    c.quadraticCurveTo(W * 0.3, y - 30, W * 0.62, y + 6);
    c.quadraticCurveTo(W * 0.86, y + 26, W + 100, y - 6);
    c.lineTo(W + 100, H + 100); c.lineTo(-100, H + 100); c.closePath();
    c.fillStyle = color; c.fill();
    if (edge) { c.strokeStyle = edge; c.lineWidth = 6; c.stroke(); }
  }
  function grassTufts(c, seed, y0, y1, color, n = 60) {
    const r = rng(seed);
    c.strokeStyle = color; c.lineWidth = 4; c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = lerp(y0, y1, r());
      c.beginPath(); c.moveTo(x - 9, y - 12); c.lineTo(x, y); c.lineTo(x + 2, y - 18); c.moveTo(x, y); c.lineTo(x + 11, y - 11); c.stroke();
    }
  }
  const face = (extra, seed, t) => ({ blink: idle(t, seed).blink, ...extra });
  const salute = (extra = {}) => ({
    arms: [{ elbow: [-98, -20], hand: [-30, -146] }, null], hands: [null, [30, 170]], elbows: [-1, -0.6],
    handKinds: ['flat', 'relaxed'], handAngles: [-0.5, undefined], front: [true, false], ...extra,
  });

  const SKIES = {
    night: [[0, '#04081c'], [0.6, '#16224a'], [1, '#2a3158']],
    dusk: [[0, '#2c2a5a'], [0.42, '#8a4a72'], [0.62, '#f08a5d'], [0.74, '#ffd08a']],
    dawn: [[0, '#33458a'], [0.35, '#c4618a'], [0.56, '#ff9e57'], [0.7, '#ffe29a']],
    day: [[0, '#6fb7ea'], [0.45, '#bfe1f4'], [0.7, '#ffe0b8']],
    winter: [[0, '#5d7fae'], [0.45, '#a9c2dd'], [0.7, '#e7ecf3']],
    storm: [[0, '#1b2238'], [0.5, '#4c5670'], [0.72, '#9a9fae']],
    royal: [[0, '#0c0718'], [0.5, '#241238'], [1, '#0c0718']],
    memory: [[0, '#04040f'], [0.5, '#131a45'], [0.75, '#4a2f62'], [0.86, '#c9704a']],
  };
  const skyOf = (c, name) => sky(c, SKIES[name] || name);

  const BADGES = {
    fact: { fill: YELLOW, ink: '#1a1206' },
    tradition: { fill: '#ffb347', ink: '#2a1400' },
    legend: { fill: '#f3e2bd', ink: '#4a2c12', dashed: true },
    record: { fill: '#e8f0ff', ink: '#0d1b3a' },
  };
  /** A small label: fact, tradition (parampara), legend (lok-katha) or record. */
  function badge(c, x, y, text, kind = 'fact', k = 1) {
    if (!k) return;
    const st = BADGES[kind] || BADGES.fact, font = FONT.body(44, 800);
    const w = Math.min(980, textWidth(c, text, font) + 64), h = 82;
    xform(c, { x, y, s: k, a: k < 1 ? fadeOf(k) : 1 }, () => {
      rrect(c, -w / 2, -h / 2, w, h, 18); paint(c, st.fill, st.ink, 5);
      if (st.dashed) { c.setLineDash([14, 10]); rrect(c, -w / 2 + 9, -h / 2 + 9, w - 18, h - 18, 11); paint(c, null, st.ink, 3); c.setLineDash([]); }
      otext(c, text, 0, 3, { font, fill: st.ink, sw: 0, shadow: 0, base: 'middle' });
    });
  }

  /** A headline, never larger than 92 px (owner, addendum 4: no giant text over scenes; a year goes through bigNumber). */
  function headline(c, text, x, y, { size = 92, fill = '#fff', maxW = 900, k = 1, tilt = 0 } = {}) {
    if (!k) return;
    size = Math.min(size, 92);
    const w = textWidth(c, text, FONT.title(size));
    const fit = w > maxW ? maxW / w : 1;
    xform(c, { x, y, s: k * fit, r: tilt, a: k < 1 ? fadeOf(k) : 1 }, () => otext(c, text, 0, 0, { font: FONT.title(size), fill, sw: Math.round(size * 0.11), base: 'middle' }));
  }

  /** Big text rows fading in at their cue words; rows without `at` are there from the very first frame. */
  function rows(c, s, line, list) {
    for (const r of list) {
      const k = r.at == null ? 1 + 0.03 * (1 - E.out(prog(s.t, 0, 0.8))) : pop(s.t, when(s, line, r.at) - 0.1);
      headline(c, r.text, r.x ?? W / 2, r.y, { size: r.size ?? 170, fill: r.fill ?? '#fff', k, tilt: r.tilt ?? 0 });
    }
  }

  const rowCues = (s, line, list) => list.filter((r) => r.at != null && r.sfx !== null).map((r) => ({ t: when(s, line, r.at) - 0.04, sfx: r.sfx || 'pop' }));

  // ------------------------------------------------------------ generic scene
  /**
   * A custom beat: a sky, your drawing under a slow camera, optional big text rows, a badge and a stamp card.
   * o: { id, from, line, part, sky, cam, art(c, s), over(c, s), big: [{text, y, size, fill, at, sfx}],
   *      badge: {text, kind, y, at}, stamp: {title, sub}, capY, cues(s, at), trans, captions, capUntil }
   */
  function view({ id, from, line, part, sky: skyName = 'day', cam, art, over, big = [], badge: tag, cues, ...rest }) {
    const ln = lineOf(from, line);
    scene({
      id, from, part, ...rest,
      draw(c, s) {
        if (skyName) skyOf(c, skyName);
        if (art) camera(c, s, cam || {}, () => art(c, s));
      },
      over(c, s) {
        rows(c, s, ln, big);
        if (tag) badge(c, tag.x ?? W / 2, tag.y ?? 250, tag.text, tag.kind, tag.at === 0 ? 1 : pop(s.t, when(s, ln, tag.at, 0.15)));
        if (over) over(c, s);
      },
      cues: (s) => (cues ? cues(s, (at, fb) => when(s, ln, at, fb)) : []), // words and elements make no sound
    });
  }

  /** The cold open: big words from frame 0 over your picture (a surprising true fact or a question). */
  function hook({ cues, ...o }) {
    view({ part: 'intro', ...o, cues: (s, at) => [{ t: 0.02, sfx: 'impact' }, ...(cues ? cues(s, at) : [])] });
  }

  /** The hero's name early: saluting silhouette before the flag, series line, name (a string, or one per line), pills. */
  function nameCard({ id, from, line, part = 'groove', series, name, pills = [], years, sky: skyName = 'night', capY = 1420, at, trans = 'whip', cues, ...rest }) {
    const ln = lineOf(from, line);
    const names = [].concat(name), top = 545 + (names.length - 1) * 180;
    view({
      id, from, line: ln, part, sky: skyName, capY, trans, ...rest,
      cam: { z0: 1.02, z1: 1.1, fy: 1100 },
      art(c, s) {
        stars(c, s.T, 4, 170, 1300);
        glow(c, 60, 700, 700, '#ff9933', 0.3); glow(c, 1040, 1500, 760, '#138808', 0.3);
        flag(c, 40, 880, 660, s.T, { amp: 0.04, pole: false, speed: 2.6 }); // left of the figure, so the chakra stays whole
        c.fillStyle = radgrad(c, 540, 1040, 150, 760, [[0, 'rgba(8,6,20,0)'], [1, 'rgba(8,6,20,0.86)']]); c.fillRect(-100, -100, W + 200, H + 200);
        glow(c, 700, 1100, 460, '#ffd36b', 0.25);
        silhouette(c, (g) => soldierShape(g, 800, 1980 + (1 - E.out(prog(s.t, 0, 0.7))) * 80, 1180));
      },
      over(c, s) {
        const k = pop(s.t, when(s, ln, at, 0.05), 0.35);
        if (series) headline(c, series, W / 2, 232, { size: 74, fill: '#fff', k: 1 });
        names.forEach((n, i) => headline(c, n, W / 2, 400 + i * 180, { size: 190, fill: YELLOW, k }));
        pills.forEach((p, i) => {
          const j = pop(s.t, when(s, ln, p.at, 0.3 + i * 0.25), 0.3);
          if (j) xform(c, { x: W / 2, y: top + i * 96, s: j }, () => pill(c, 0, 0, p.text, { font: FONT.body(46, 800), h: 80, pad: 36, fill: i ? '#fff3d6' : YELLOW }));
        });
        if (years) headline(c, years, W / 2, top + pills.length * 96 + 16, { size: 80, k });
      },
      cues: (s, w) => (cues ? cues(s, w) : []),
    });
  }

  /** Spinning Earth zooming into India (or anywhere), a pin, a big year. */
  function globe({ id, from, line, part = 'groove', lat, lon, pin, year, stamp, capY = 1430, ...rest }) {
    scene({
      id, from, part, capY, stamp, ...rest,
      draw(c, s) {
        const dur = s.dur;
        const spin = E.io(prog(s.t, 0, dur * 0.8)), zoom = E.io(prog(s.t, dur * 0.2, dur));
        const v = { cx: 540, cy: lerp(960, 1000, zoom), R: lerp(430, 1900, zoom), lat: lerp(6, lat - 2.6, spin), lon: lerp(lon - 70, lon, spin) };
        sky(c, [[0, '#02030a'], [1, '#0a0d1f']]);
        stars(c, s.T, 9, 220, H);
        R.globe.draw(c, v);
        const p = Globe.project(v, lat, lon);
        mapPin(c, p.x, p.y, s.t, pin, dur * 0.66);
      },
      over(c, s) { if (year) bigNumber(c, s.t - 0.3, year, { y: stamp ? 600 : 420, size: 300 }); }, // below the stamp card
    });
  }

  /** The payoff: a big reveal that lands on the music's drop (one of the two reveal sounds). Words before it are captioned. */
  function reveal({ id, from, line, part = 'drop', sky: skyName = 'dawn', art, big, cam, capY = 560, cues, ...rest }) {
    const ln = lineOf(from, line);
    const first = big[0].at;
    view({
      id, from, line: ln, part, sky: skyName, captions: false, ...rest,
      cam: cam || { z0: 1.0, z1: 1.07, fy: 1250 },
      art,
      over(c, s) {
        const t0 = when(s, ln, first);
        if (s.t >= t0 - 0.1) return;
        const before = lineById(ln).words.filter((w) => w.s < t0 + (s.T - s.t) - 0.05);
        if (before.length) captions(c, captionPages({ words: before }), s.T, before.at(-1).e, { y: capY });
      },
      big,
      cues: (s, w) => [{ t: w(first) - 0.04, sfx: 'drop_hit' }, ...(cues ? cues(s, w) : [])],
    });
  }

  /** Gallantry medal: kind PVC, MVC, VrC, AC, KC or SC. `pill` e.g. "Marnoparant" (posthumous). The second reveal sound.
   *  Its words sit where captions go, so captions stop as the first of them appears. */
  function medalReveal({ id, from, line, part = 'honour', kind = 'PVC', name, pill: pillText, pillAt, sub, at, extra = [], capY = 300, cues, ...rest }) {
    const ln = lineOf(from, line);
    scene({
      id, from, part, capY,
      capUntil() { // the first of name and pill; as in when(), a number is seconds into the scene
        return Math.min(...[at, pillAt ?? at].map((q) => (typeof q === 'string' ? cueWord(ln, q) : this.start + (q ?? 0)))) - 0.12;
      },
      ...rest,
      draw(c, s) {
        skyOf(c, 'royal');
        rays(c, W / 2, 880, s.T * 0.5, '#ffcf6a', 24, 1700, 0.12);
        glow(c, W / 2, 900, 560, '#ffb347', 0.45);
        const k = E.out(prog(s.t, 0.1, 1.2));
        const swing = Math.sin(s.t * 1.8) * 0.06 * Math.exp(-s.t * 0.7);
        c.save(); c.translate(W / 2, 500); c.rotate(swing); c.globalAlpha = prog(s.t, 0.1, 0.6); medal(c, 0, lerp(230, 352, k), 1.08, kind, s.t); c.restore();
        motes(c, s.T, 66, 60, '#ffdf9a');
      },
      over(c, s) {
        if (pillText) {
          const j = pop(s.t, when(s, ln, pillAt ?? at) - 0.1);
          if (j) xform(c, { x: W / 2, y: 1300, s: j, a: fadeOf(j) }, () => pill(c, 0, 0, pillText, { font: FONT.body(50, 800), fill: '#fff3d6', h: 80, pad: 36 }));
        }
        const t = when(s, ln, at);
        headline(c, name, W / 2, 1170, { size: 176, fill: YELLOW, k: pop(s.t, t - 0.1), maxW: 820 }); // clear of the UI column
        if (sub && s.t >= t - 0.1) { c.save(); c.globalAlpha = prog(s.t, t - 0.1, t + 0.4); otext(c, sub, W / 2, 1390, { font: FONT.body(46, 700), fill: '#fff3d6', sw: 10, base: 'middle' }); c.restore(); }
        extra.forEach((x, i) => {
          const j = pop(s.t, when(s, ln, x.at, t + 0.6 + i * 0.3));
          if (j) xform(c, { x: W / 2, y: 1446 + i * 56, s: j, a: fadeOf(j) }, () => otext(c, x.text, 0, 0, { font: FONT.body(x.size ?? 40, 800), fill: x.fill ?? '#ffffff', sw: 9, base: 'middle' }));
        });
      },
      cues: (s) => [{ t: Math.max(0.05, when(s, ln, at) - 0.1), sfx: 'medal' }, ...(cues ? cues(s) : [])],
    });
  }

  /** A quiet symbolic moment (no violence): a silhouette on a crest, light rising into a star, the date. */
  function star({ id, from, line, part = 'mourn', at, date, sub, capY = 1330, shape, trans = 'fade', transDur = 0.7, lead = 0.3, ...rest }) {
    const ln = lineOf(from, line);
    scene({
      id, from, part, capY, trans, transDur, lead, ...rest,
      draw(c, s) {
        const day = when(s, ln, at, s.dur * 0.4);
        skyOf(c, 'memory');
        stars(c, s.T, 51, 240, 1300);
        const rise = E.io(prog(s.t, day, s.dur));
        camera(c, s, { z0: 1, z1: 1.08, fy: 1100 }, () => {
          mountains(c, { seed: 95, baseY: 1500, height: 420, color: '#171334', snow: '#3e376a', bottom: H + 200 });
          const crest = [[-200, 2200], [-200, 1700], [200, 1560], [430, 1420], [560, 1360], [700, 1430], [900, 1600], [1300, 1680], [1300, 2200]];
          poly(c, crest); paint(c, '#07060f', null);
          glow(c, 560, 1180, 420, '#ffcf77', 0.38 * (1 - rise * 0.5));
          c.save(); c.globalAlpha = 1 - E.in(prog(s.t, day + 0.2, s.dur - 0.1)) * 0.92;
          silhouette(c, (g) => (shape ? shape(g, s) : soldierShape(g, 560, 1376, 420, { salute: false })), { rimW: 5 });
          c.restore();
          const r = rng(77);
          for (let i = 0; i < 90; i++) {
            const born = day + 0.2 + r() * Math.max(0.4, s.dur - day - 1.0), u = prog(s.t, born, born + 1.3);
            const x0 = 560 + (r() - 0.5) * 200, y0 = 1360 - r() * 500;
            if (u <= 0 || u >= 1) continue;
            const x = lerp(x0, 540, E.in(u)) + Math.sin(u * 9 + i) * 20, y = lerp(y0, 470, E.in(u));
            c.fillStyle = `rgba(255,215,130,${Math.sin(u * Math.PI) * 0.9})`; circle(c, x, y, 5 * (1 - u * 0.5)); c.fill();
          }
          const st = E.out(prog(s.t, day + 0.5, s.dur));
          if (st > 0) {
            glow(c, 540, 470, 90 + 250 * st, '#ffe3a0', 0.8 * st);
            const R1 = 46 * st * (1 + 0.08 * Math.sin(s.T * 5));
            c.save(); c.translate(540, 470); c.fillStyle = '#fff8e4';
            for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); poly(c, [[0, -R1 * 2.4], [R1 * 0.22, 0], [-R1 * 0.22, 0]]); c.fill(); }
            circle(c, 0, 0, R1 * 0.42); c.fill(); c.restore();
          }
        });
        motes(c, s.T, 61, 40);
      },
      over(c, s) {
        const day = when(s, ln, at, s.dur * 0.4);
        const k = E.out(prog(s.t, day - 0.05, day + 0.6));
        if (k > 0) {
          c.save(); c.globalAlpha *= k;
          headline(c, date, W / 2, 690, { size: 132 });
          if (sub) otext(c, sub, W / 2, 800, { font: FONT.body(52, 800), fill: '#ffd9a0', sw: 10, base: 'middle' });
          c.restore();
        }
      },
    });
  }

  /** A memorial or a place named after the hero: sign board on a summit under the flag. */
  function sign({ id, from, line, part = 'hope', title, sub, at, stamp, capY = 600, trans = 'fade', transDur = 0.45, sky: skyName = 'winter', ...rest }) {
    const ln = lineOf(from, line);
    view({
      id, from, line: ln, part, sky: skyName, stamp, capY, trans, transDur, ...rest,
      cam: { z0: 1.04, z1: 1.16, fx: 560, fy: 1100 },
      art(c, s) {
        glow(c, 200, 900, 500, '#fff2c0', 0.8); rays(c, 200, 900, s.T, '#fff6d0', 18, 1500, 0.1);
        cloud(c, 830 - s.t * 30, 830, 1.0);
        mountains(c, { seed: 101, baseY: 1360, height: 420, color: '#7089b3', shadow: 'rgba(30,45,90,0.3)', snow: '#f2f6ff' });
        const peak = [[-200, 2200], [-200, 1850], [180, 1640], [390, 1360], [480, 1290], [590, 1262], [700, 1300], [820, 1420], [1010, 1650], [1300, 1760], [1300, 2200]];
        cliff(c, peak, lingrad(c, 0, 1200, 0, 2100, [[0, '#8a8196'], [1, '#43405a']]), 9);
        poly(c, [[390, 1360], [480, 1290], [590, 1262], [700, 1300], [820, 1420], [720, 1392], [660, 1440], [590, 1376], [520, 1420], [462, 1372]]); paint(c, '#f7f9ff', 'rgba(40,40,70,0.5)', 4);
        flag(c, 636, 760, 260, s.T, { pole: true, poleH: 520, amp: 0.055 });
        const k = pop(s.t, when(s, ln, at, 0.4) - 0.12);
        if (k) xform(c, { x: 420, y: 1430, s: 0.92 * k, a: fadeOf(k) }, () => signBoard(c, 0, 0, 1, title, sub));
        snowfall(c, s.T, 71, 60, 90, 30, 3);
      },
    });
  }

  /** The return: the flag, a saluting silhouette, the name and years. */
  function tribute({ id, from, line, part = 'mourn', name, years, at, capY = 1240, trans = 'fade', transDur = 0.6, ...rest }) {
    const ln = lineOf(from, line);
    scene({
      id, from, part, capY, trans, transDur, ...rest,
      draw(c, s) {
        sky(c, [[0, '#120b24'], [0.6, '#3a1d3a'], [1, '#7a3b2e']]);
        stars(c, s.T, 88, 90, 600);
        camera(c, s, { z0: 1, z1: 1.08, fy: 900 }, () => {
          const lift = E.io(prog(s.t, 0, when(s, ln, at, 1) + 0.4));
          flag(c, 90, lerp(330, 240, lift), 900, s.T, { pole: false, amp: 0.045, speed: 2.2 });
          c.fillStyle = lingrad(c, 0, 640, 0, 1100, [[0, 'rgba(18,11,36,0)'], [1, 'rgba(18,11,36,0.75)']]); c.fillRect(-100, 640, W + 200, 1500);
          glow(c, W / 2, 860, 520, '#ffd98a', 0.3 * lift);
          silhouette(c, (g) => soldierShape(g, 575, 1960, 1240), { color: '#110a18', rim: '#ffd48a', rimW: 8 });
        });
        petals(c, s.T, 9, 46);
      },
      over(c, s) {
        const t = when(s, ln, at, 1);
        const k = E.out(prog(s.t, t - 0.1, t + 0.45));
        if (k > 0) {
          c.save(); c.globalAlpha *= k;
          logFace(c, W / 2, 1435, 460, 95); // captions stay off the name card
          c.fillStyle = 'rgba(14,8,26,0.72)'; rrect(c, 80, 1340, 920, 190, 24); c.fill();
          headline(c, name, W / 2, 1402, { size: 92, maxW: 880 });
          headline(c, years, W / 2, 1482, { size: 70, fill: YELLOW });
          c.restore();
        }
      },
    });
  }

  /** A story told as legend: an old storybook page in sepia, clearly badged. The documented facts never go here. */
  function legend({ id, from, line, part = 'quiet', badge: label = 'KAHA JATA HAI...', note = 'Lok-katha · official record mein nahi', art, big = [], capY = 560, trans = 'fade', transDur = 0.5, cues, ...rest }) {
    const ln = lineOf(from, line);
    scene({
      id, from, part, capY, trans, transDur, ...rest,
      draw(c, s) {
        sky(c, [[0, '#d9c39a'], [0.5, '#e8d7b0'], [1, '#c6a877']]);
        const [cv, g] = offscreen('legend', W, H);
        g.save(); art(g, s); g.restore();
        c.save(); c.filter = 'sepia(0.82) saturate(0.75) contrast(0.95)'; c.drawImage(cv, 0, 0); c.restore();
        c.fillStyle = radgrad(c, W / 2, H * 0.55, 500, 1200, [[0, 'rgba(60,34,10,0)'], [1, 'rgba(60,34,10,0.55)']]); c.fillRect(0, 0, W, H);
        rrect(c, 26, 26, W - 52, H - 52, 30); paint(c, null, '#6b4a22', 10);
        rrect(c, 46, 46, W - 92, H - 92, 22); paint(c, null, 'rgba(107,74,34,0.6)', 4);
      },
      over(c, s) {
        badge(c, W / 2, 250, label, 'legend', pop(s.t, 0.1));
        badge(c, W / 2, 352, note, 'record', pop(s.t, 0.5));
        rows(c, s, ln, big);
      },
      cues: (s) => (cues ? cues(s, (at, fb) => when(s, ln, at, fb)) : []),
    });
  }

  /** The end card: the question for comments, then subscribe. `art(c, s)` replaces the "next hero?" silhouettes. */
  function next({ id, from, line, part = 'finale', series = 'BHARAT KE ASLI HEROES', title = ['Agla hero', 'kaun?'], comment = 'Comment mein likho', big, cta = 'Subscribe karein', at, art, cues, ...rest }) {
    const ln = lineOf(from, line);
    scene({
      id, from, part, captions: false, ...rest,
      draw(c, s) {
        sky(c, [[0, '#060a20'], [0.6, '#141a44'], [1, '#2a1436']]);
        stars(c, s.T, 99, 220, H);
        glow(c, 80, 1500, 700, '#ff9933', 0.3); glow(c, 1000, 500, 700, '#138808', 0.28);
        if (art) { art(c, s); return; }
        const heroes = [(g, x, y, h) => womanShape(g, x, y, h), (g, x, y, h) => soldierShape(g, x + 20, y, h), (g, x, y, h) => scholarShape(g, x, y, h)];
        heroes.forEach((shape, i) => {
          const k = prog(s.t, 0.3 + i * 0.2, 1.1 + i * 0.2);
          if (!k) return;
          const x = 220 + i * 320, h = i === 1 ? 440 : 400;
          c.save(); c.globalAlpha = E.out(k);
          glow(c, x, 1340, 220, '#ffd36b', 0.3);
          silhouette(c, (g) => shape(g, x, 1600, h), { color: '#0d1030', rim: '#ffd36b', rimW: 7 });
          otext(c, '?', x, 1350, { font: FONT.title(96), fill: YELLOW, sw: 12, base: 'middle' });
          c.restore();
        });
      },
      over(c, s) {
        headline(c, series, W / 2, 250, { size: 80 });
        headline(c, title[0], W / 2, 440, { size: 200, k: pop(s.t, 0.05) });
        headline(c, title[1], W / 2, 640, { size: 220, fill: YELLOW, k: pop(s.t, 0.3) });
        const t = when(s, ln, at, 0.8);
        const j = pop(s.t, t - 0.1);
        if (j) {
          headline(c, comment, W / 2, 800, { size: 92, k: j });
          if (big) headline(c, big, W / 2, 940, { size: 180, fill: '#ff9933', k: pop(s.t, t + 0.2) });
          const bob = Math.abs(Math.sin(s.T * 3)) * 10, y0 = big ? 1040 : 870;
          for (let i = 0; i < 2 && !art; i++) { c.beginPath(); c.moveTo(W / 2 - 46, y0 + i * 34 + bob); c.lineTo(W / 2, y0 + 30 + i * 34 + bob); c.lineTo(W / 2 + 46, y0 + i * 34 + bob); paint(c, null, YELLOW, 13); }
        }
        const q = pop(s.t, t + 0.6);
        if (q) xform(c, { x: W / 2, y: 1470, s: q, a: fadeOf(q) }, () => pill(c, 0, 0, cta, { font: FONT.cap(60), fill: '#d92d20', color: '#ffffff', h: 108, pad: 52 }));
      },
      cues: (s) => [{ t: when(s, ln, at, 0.8) - 0.1, sfx: 'impact_soft' }, ...(cues ? cues(s) : [])], // the end
    });
  }

  return { when, camera, ground, grassTufts, face, salute, skyOf, badge, headline, rows, view, hook, nameCard, globe, reveal, medalReveal, star, sign, tribute, legend, next };
})();
