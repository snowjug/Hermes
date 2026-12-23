// Sequences an episode's scenes on the voice timeline and renders any frame: scene + stamp + captions, with transitions.
'use strict';

const SCENES = [];
/** An episode's scenes.js calls scene({...}) in playing order. */
function scene(def) { SCENES.push(def); }

const R = { data: null, ctx: null, canvas: null, a: null, b: null, scenes: [], pages: {}, ready: false };

function lineById(id) { return R.data.lines.find((l) => l.id === id); }
/** Global start time of word i (negative counts from the end) of a line. */
function wordAt(id, i = 0) { const w = lineById(id).words; return w[(i + w.length) % w.length].s; }
/** Start of the first word of line `id` containing `q`, in either script (throws if there is none, so a script edit cannot desync art silently). */
function cueWord(id, q) {
  const w = lineById(id).words.find((x) => x.w.includes(q) || (x.cap && x.cap.toLowerCase().includes(q.toLowerCase())));
  if (!w) throw new Error(`no word containing ${q} in line ${id}`);
  return w.s;
}

async function setup(data) {
  R.data = data;
  R.canvas = document.getElementById('stage');
  R.ctx = R.canvas.getContext('2d', { alpha: false });
  R.a = new OffscreenCanvas(W, H);
  R.b = new OffscreenCanvas(W, H);
  const faces = [
    new FontFace('Teko', "url('/fonts/Teko[wght].ttf')", { weight: '300 700' }),
    new FontFace('Baloo2', "url('/fonts/Baloo2[wght].ttf')", { weight: '400 800' }),
    new FontFace('Mukta', "url('/fonts/Mukta-Regular.ttf')", { weight: '400' }),
    new FontFace('Mukta', "url('/fonts/Mukta-SemiBold.ttf')", { weight: '600' }),
    new FontFace('Mukta', "url('/fonts/Mukta-Bold.ttf')", { weight: '700' }),
    new FontFace('Mukta', "url('/fonts/Mukta-ExtraBold.ttf')", { weight: '800' }),
    new FontFace('NotoDeva', "url('/fonts/NotoSansDevanagari[wdth,wght].ttf')", { weight: '100 900' }),
  ];
  for (const f of faces) { document.fonts.add(await f.load()); }
  R.globe = await Globe.load('/assets/');
  data.lines.forEach((line, i) => {
    line.words.forEach((w, k) => { w.next = line.words[k + 1]?.s; });
    const next = data.lines[i + 1];
    R.pages[line.id] = captionPages(line, next ? next.words[0].s - 0.06 : data.duration);
  });
  R.allPages = data.lines.flatMap((l) => R.pages[l.id].map((p) => Object.assign(p, { line: l.id, lineWords: l.words.length, hi: l.hi || [] })));
  holdPages(R.allPages, data.duration);
  // scene boundaries: each scene starts a little before its first word
  const starts = SCENES.map((s, i) => {
    if (i === 0) return 0;
    const [lid, q] = Array.isArray(s.from) ? s.from : [s.from, null];
    const t = q == null ? lineById(lid).start : typeof q === 'number' ? wordAt(lid, q) : cueWord(lid, q);
    return t - (s.lead ?? 0.22);
  });
  R.scenes = SCENES.map((s, i) => ({ ...s, start: starts[i], end: i + 1 < SCENES.length ? starts[i + 1] : data.duration }));
  R.scenes.forEach((s) => { if (s.end <= s.start) throw new Error(`scene ${s.id} has no time`); });
  placeCaptions();
  R.ready = true;
  return R.scenes.map((s) => ({ id: s.id, start: s.start, end: s.end }));
}

/** Every page stays up CAP.hold or more: into the gap after it first, else by showing it a little early or keeping it a
 *  little late, taking only time its neighbour can spare. */
function holdPages(pages, duration) {
  pages.forEach((p, i) => {
    const next = pages[i + 1], prev = pages[i - 1];
    const short = () => Math.max(0, CAP.hold - (p.end - p.start));
    p.end = Math.min(p.end + short(), next ? next.start : duration);
    if (short() && prev) {
      const d = Math.min(short(), Math.max(0, prev.end - prev.start - CAP.hold) + Math.max(0, p.start - prev.end));
      p.start -= d;
      prev.end = Math.min(prev.end, p.start);
    }
    if (short() && next) {
      const d = Math.min(short(), Math.max(0, next.end - next.start - CAP.hold));
      p.end += d;
      next.start = Math.max(next.start, p.end);
    }
  });
}

/** Every face box on screen at time T. */
function facesAt(T) {
  R.f ||= new OffscreenCanvas(W, H);
  FACE_LOG.boxes = [];
  FACE_LOG.on = true;
  composite(R.f.getContext('2d'), sceneIndex(T), T);
  FACE_LOG.on = false;
  return FACE_LOG.boxes;
}

/** The share of the most covered face that the plate hides. */
function coverOf(box, faces) {
  return faces.reduce((worst, [x0, y0, x1, y1]) => {
    const w = Math.min(box.x1, x1) - Math.max(box.x0, x0), h = Math.min(box.y1, y1) - Math.max(box.y0, y0);
    return w > 0 && h > 0 ? Math.max(worst, (w * h) / Math.max(1, (x1 - x0) * (y1 - y0))) : worst;
  }, 0);
}

/** A scene may turn captions off (captions: false), or from a moment on when a card takes over the words (capUntil);
 *  a page that would only flash before such a moment is not shown. While a new scene comes in over the last one,
 *  words from before it still follow the last scene's rules (its card is still on screen). */
function captionsShown(p, T = p.start + 0.06) {
  const i = sceneIndex(T), s = R.scenes[i];
  const off = (x) => x.captions === false || (x.capUntil && T >= x.capUntil());
  if (off(s)) return false;
  const fadingOut = i && p.words[0].s < s.start && !['cut', 'flash'].includes(s.trans) && T < s.start + (s.transDur ?? TRANS);
  if (fadingOut && off(R.scenes[i - 1])) return false;
  return !R.scenes.some((x) => x.capUntil && x.capUntil() > p.start && x.capUntil() - p.start < CAP.hold - 0.05);
}

/** Each page keeps one height for its whole time: the scene's capY if it is in the band, else the first height in
 *  CAP.ys that covers no face while the page is up (or the least). */
function placeCaptions() {
  for (const p of R.allPages) {
    if (!captionsShown(p)) continue;
    const faces = [];
    for (let t = p.start + 0.05; t < p.end; t += 0.35) faces.push(...facesAt(t));
    faces.push(...facesAt(p.end - 0.05));
    const capY = R.scenes[sceneIndex(p.start + 0.06)].capY;
    const order = capY >= CAP.band[0] && capY <= CAP.band[1] ? [capY, ...CAP.ys] : CAP.ys;
    let best = null;
    for (const y of order) {
      const cover = coverOf(captionBox(R.ctx, p.words, y), faces);
      if (!best || cover < best.cover - 0.001) best = { y, cover };
      if (cover === 0) break;
    }
    p.y = best.y;
    p.cover = best.cover;
  }
}

function sceneArgs(s, T) {
  const t = T - s.start, dur = s.end - s.start;
  return { T, t, dur, p: clamp(t / dur), at: (globalT) => globalT - s.start, w: (lid, q) => (typeof q === 'number' ? wordAt(lid, q) : cueWord(lid, q)) - s.start };
}

function drawScene(c, i, T) {
  const s = R.scenes[i];
  const a = sceneArgs(s, T);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  s.draw(c, a);
  c.restore();
  if (s.stamp) stampCard(c, a.t - (s.stamp.delay ?? 0.2), s.stamp.title, s.stamp.sub, s.stamp);
  // titles and cards belong to their scene, so they leave and arrive with its transition
  if (s.over) { c.save(); s.over(c, a); c.restore(); }
}

const TRANS = 0.3; // episode 1's transitions (owner, addendum 4), the flash a little softer; a short fade if unset

function composite(c, i, T) {
  const s = R.scenes[i];
  const kind = s.trans || 'fade';
  const u = (T - s.start) / (s.transDur ?? TRANS);
  if (i === 0 || kind === 'cut' || u >= 1) { drawScene(c, i, T); return; }
  const k = E.io(clamp(u));
  if (kind === 'flash') {
    drawScene(c, i, T);
    c.fillStyle = `rgba(255,250,235,${0.6 * (1 - clamp(u)) ** 1.6})`; c.fillRect(0, 0, W, H);
    return;
  }
  if (kind === 'dip') {
    if (u < 0.5) { drawScene(c, i - 1, T); c.fillStyle = `rgba(0,0,0,${u * 2})`; } else { drawScene(c, i, T); c.fillStyle = `rgba(0,0,0,${(1 - u) * 2})`; }
    c.fillRect(0, 0, W, H);
    return;
  }
  const A = R.a.getContext('2d'), B = R.b.getContext('2d');
  drawScene(A, i - 1, T);
  drawScene(B, i, T);
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  if (kind === 'whip' || kind === 'up') {
    const dx = kind === 'whip' ? -W : 0, dy = kind === 'up' ? -H : 0;
    const blur = Math.sin(Math.PI * clamp(u));
    for (let n = 3; n >= 0; n--) {
      const off = k - n * 0.035 * blur;
      c.globalAlpha = n ? 0.25 : 1;
      c.drawImage(R.a, dx * off, dy * off);
      c.drawImage(R.b, dx * (off - 1), dy * (off - 1));
    }
    c.globalAlpha = 1;
  } else if (kind === 'zoom') {
    xform(c, { x: W / 2, y: H / 2, s: 1 + 0.3 * k }, () => c.drawImage(R.a, -W / 2, -H / 2));
    c.globalAlpha = smooth(clamp(u * 1.3));
    xform(c, { x: W / 2, y: H / 2, s: 1.15 - 0.15 * k }, () => c.drawImage(R.b, -W / 2, -H / 2));
    c.globalAlpha = 1;
  } else { // fade
    c.drawImage(R.a, 0, 0);
    c.globalAlpha = k; c.drawImage(R.b, 0, 0); c.globalAlpha = 1;
  }
}

/** Every caption page with its size, place and how long it stays up, for build.py's check. */
function captionReport() {
  return R.allPages.filter((p) => captionsShown(p)).map((p) => {
    const fit = captionLayout(R.ctx, p.words), box = captionBox(R.ctx, p.words, p.y, fit);
    return { line: p.line, words: p.words.length, lineWords: p.lineWords, rows: fit.rows.length, size: fit.size,
      text: p.words.map(shown).join(' '), start: +p.start.toFixed(2), hold: +(p.end - p.start).toFixed(2),
      y: Math.round(p.y), left: Math.round(box.x0), right: Math.round(box.x1), cover: +p.cover.toFixed(3) };
  });
}

/** The biggest non-caption text each scene draws (px on screen), for build.py's "no giant headlines" check. */
function textReport() {
  const g = R.a.getContext('2d');
  TEXT_LOG.on = true;
  const out = R.scenes.map((s, i) => {
    TEXT_LOG.seen = [];
    for (const f of [0.25, 0.5, 0.75, 0.97]) drawScene(g, i, s.start + f * (s.end - s.start));
    const big = TEXT_LOG.seen.sort((a, b) => b.px - a.px)[0];
    return { scene: s.id, px: big?.px ?? 0, text: big?.text ?? '' };
  });
  TEXT_LOG.on = false;
  return out;
}

/** The ambience bed under each scene (scene.amb, "wind" unless set), for sfx.py. */
function getAmbience() {
  return R.scenes.map((s) => ({ scene: s.id, kind: s.amb ?? 'wind', start: s.start, end: s.end }));
}

function sceneIndex(T) {
  let i = 0;
  while (i + 1 < R.scenes.length && R.scenes[i + 1].start <= T) i++;
  return i;
}

function paintFrame(T) {
  const c = R.ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  const i = sceneIndex(T);
  composite(c, i, T);
  const page = R.allPages.filter((p) => p.start <= T).at(-1);
  if (page && T < page.end && captionsShown(page, T)) captions(c, [page], T, page.end, { hi: page.hi });
}

/** One frame as base64 JPEG (the renderer pipes these to ffmpeg). */
function renderFrame(T, quality = 0.95) {
  paintFrame(T);
  return R.canvas.toDataURL('image/jpeg', quality).slice(23);
}

/** The sound-effect cue sheet: every scene's own cues (each matching something on screen) plus a whoosh on the moving
 *  transitions; build.py wants 20 to 28. */
function getCues() {
  const cues = [];
  R.scenes.forEach((s, i) => {
    if (i && s.sfxTrans !== false && ['whip', 'zoom', 'up'].includes(s.trans)) cues.push({ t: s.start, sfx: 'whoosh', scene: s.id });
    for (const q of s.cues ? s.cues(sceneArgs(s, s.start)) : []) cues.push({ t: s.start + q.t, sfx: q.sfx, scene: s.id, gain: q.gain, dur: q.dur });
  });
  return cues.filter((q) => q.sfx).sort((a, b) => a.t - b.t);
}
