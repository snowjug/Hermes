// On-screen text: word-by-word captions, the place/date stamp card, huge year numbers. Devanagari is split by grapheme
// cluster whenever text is revealed letter by letter, so a matra never appears without its consonant.
'use strict';

const YELLOW = '#ffd23f';
const GRAPHEMES = new Intl.Segmenter('hi', { granularity: 'grapheme' });
const graphemes = (s) => Array.from(GRAPHEMES.segment(s), (x) => x.segment);
const shown = (w) => w.cap ?? w.w; // Hinglish episodes show the Latin word; the timing is the spoken word's
// Captions (owner, 23 Dec: the ones at the top were distracting): lower-middle, about 62-72 % of the height, above the
// Shorts UI; 56-64 px, one line when it fits, at most two; 3 to 5 words held 1.2 s or more; no bouncing; a soft plate.
// player.js picks each page's height inside the band so that it covers no face (logFace); build.py checks all of it.
const CAP = { size: 60, min: 56, max: 64, maxW: 760, words: [3, 5], hold: 1.2, band: [1190, 1382],
  ys: [1290, 1330, 1250, 1360, 1215], padX: 30, padY: 14 };

/** A line's words as caption pages of 3 to 5 words, each up 1.2 s or more where the line allows; breaks at the
 *  caption's own "/" and at punctuation are preferred. `until` is when the next line's captions start. */
function captionPages(line, until) {
  const ws = line.words, n = ws.length;
  const lineEnd = line.end ?? ws[n - 1].e;
  const last = Math.min(until ?? lineEnd + 0.5, Math.max(lineEnd + 0.3, ws[0].s - 0.06 + CAP.hold));
  const start = (i) => ws[i].s - 0.06;
  const stop = (j) => (j < n ? start(j) : Math.max(last, ws[n - 1].s + 0.3));
  const minWords = Math.min(CAP.words[0], n);
  const cost = (i, j) => {
    const len = j - i, hold = stop(j) - start(i), prev = shown(ws[j - 1]);
    let c = 0;
    if (len < minWords) c += 12 * (minWords - len);
    if (len > CAP.words[1]) c += 100 * (len - CAP.words[1]);
    if (hold < CAP.hold) c += 10 * (CAP.hold - hold);
    c += Math.max(0, ws.slice(i, j).map(shown).join(' ').length - 32) * 0.4;
    if (j < n) c += ws[j - 1].brk ? -1.5 : /[।,.?!…—]$/.test(prev) ? -1 : 0.6;
    return c + 0.4; // fewer pages read better
  };
  const best = [0], from = [0];
  for (let j = 1; j <= n; j++) {
    best[j] = Infinity;
    for (let i = Math.max(0, j - 7); i < j; i++) {
      const v = best[i] + cost(i, j);
      if (v < best[j]) { best[j] = v; from[j] = i; }
    }
  }
  const pages = [];
  for (let j = n; j > 0; j = from[j]) pages.unshift({ words: ws.slice(from[j], j), start: start(from[j]), end: stop(j) });
  return pages;
}

function measure(c, words, size) {
  c.save(); c.font = FONT.cap(size);
  const items = words.map((w) => ({ w, width: c.measureText(shown(w)).width }));
  c.restore();
  return items;
}
const rowWidth = (row, size) => row.reduce((a, it) => a + it.width, 0) + size * 0.27 * (row.length - 1);

/** One line if it fits at 56-64 px, else two balanced lines. */
function captionLayout(c, words) {
  const sizes = [CAP.size, 58, CAP.min];
  for (const size of sizes) {
    const items = measure(c, words, size);
    if (rowWidth(items, size) <= CAP.maxW) return { rows: [items], size };
  }
  for (const size of sizes) {
    const items = measure(c, words, size);
    let best = null;
    for (let k = 1; k < items.length; k++) {
      const rows = [items.slice(0, k), items.slice(k)];
      const widest = Math.max(rowWidth(rows[0], size), rowWidth(rows[1], size));
      if (!best || widest < best.widest) best = { rows, size, widest };
    }
    if (best && best.widest <= CAP.maxW) return best;
  }
  const items = measure(c, words, CAP.min), rows = [[]];
  for (const it of items) {
    if (rows.at(-1).length && rowWidth([...rows.at(-1), it], CAP.min) > CAP.maxW) rows.push([]);
    rows.at(-1).push(it);
  }
  return { rows, size: CAP.min };
}

/** The plate of a page centred at height y. */
function captionBox(c, words, y, layout = captionLayout(c, words)) {
  const { rows, size } = layout;
  const w = Math.max(...rows.map((r) => rowWidth(r, size))) + 2 * CAP.padX;
  const h = rows.length * size * 1.22 + 2 * CAP.padY;
  return { x0: W / 2 - w / 2, y0: y - h / 2, x1: W / 2 + w / 2, y1: y + h / 2 };
}

/** The caption page on screen at time T: the whole page at once on a soft plate, the spoken word in yellow. */
function captions(c, pages, T, lineEnd, { y = CAP.ys[0], hi = [] } = {}) {
  let k = -1;
  for (let i = 0; i < pages.length; i++) if (pages[i].start <= T) k = i;
  if (k < 0) return;
  const page = pages[k];
  if (T >= (page.end ?? pages[k + 1]?.start ?? lineEnd + 0.25)) return;
  const mid = clamp(page.y ?? y, Math.min(...CAP.ys), Math.max(...CAP.ys));
  const fit = captionLayout(c, page.words);
  const { rows, size } = fit, font = FONT.cap(size), lh = size * 1.22, gap = size * 0.27;
  const box = captionBox(c, page.words, mid, fit);
  const spoken = page.words.filter((w) => w.s - 0.05 <= T).at(-1);
  const quiet = TEXT_LOG.quiet;
  TEXT_LOG.quiet = true;
  c.save();
  c.globalAlpha *= E.out(prog(T, page.start, page.start + 0.16));
  c.save();
  c.shadowColor = 'rgba(6,4,14,0.5)'; c.shadowBlur = 26;
  rrect(c, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, 28);
  c.fillStyle = 'rgba(14,10,26,0.62)'; c.fill();
  c.restore();
  const top = mid - ((rows.length - 1) * lh) / 2;
  rows.forEach((row, r) => {
    let x = W / 2 - rowWidth(row, size) / 2;
    for (const it of row) {
      const w = it.w;
      const fill = w === spoken && T < (w.next ?? w.e + 0.2) ? YELLOW : hi.includes(w.w) || hi.includes(w.cap) ? '#ffe9a0' : '#ffffff';
      otext(c, shown(w), x + it.width / 2, top + r * lh, { font, fill, sw: size * 0.09, shadow: 0.25, base: 'middle' });
      x += it.width + gap;
    }
  });
  c.restore();
  TEXT_LOG.quiet = quiet;
}

/** Place + date card, top left, typed in. */
function stampCard(c, t, title, sub, { x = 44, y = 176 } = {}) {
  if (t < 0 || !title) return;
  const k = E.out(prog(t, 0, 0.3));
  c.save();
  c.globalAlpha *= k;
  c.translate(x - (1 - k) * 60, y);
  const tw = textWidth(c, title, FONT.body(46, 800)), sw = sub ? textWidth(c, sub, FONT.body(34, 700)) : 0;
  const w = Math.max(tw, sw) + 56, h = sub ? 126 : 84;
  rrect(c, 0, 0, w, h, 10); paint(c, 'rgba(14,10,20,0.80)', null);
  c.fillStyle = YELLOW; c.fillRect(0, 0, 10, h);
  const n = Math.floor(prog(t, 0.08, 0.7) * graphemes(title).length + 0.001);
  otext(c, graphemes(title).slice(0, n).join(''), 30, 56, { font: FONT.body(46, 800), align: 'left', sw: 0, shadow: 0 });
  if (sub) {
    const m = Math.floor(prog(t, 0.45, 1.0) * graphemes(sub).length + 0.001);
    otext(c, graphemes(sub).slice(0, m).join(''), 30, 104, { font: FONT.body(34, 700), fill: YELLOW, align: 'left', sw: 0, shadow: 0 });
  }
  c.restore();
}

/** A big year (or number), slammed in softly; once per episode at most. */
function bigNumber(c, t, text, { y = 430, size = 200, fill = YELLOW, x = W / 2 } = {}) {
  if (t < 0) return;
  const k = E.out(prog(t, 0, 0.3));
  xform(c, { x, y, s: 1.35 - 0.35 * k, a: k }, () => {
    otext(c, text, 0, 0, { font: FONT.title(size), fill, sw: size * 0.065, base: 'middle' });
  });
}

function pill(c, x, y, text, { font = FONT.body(40, 800), fill = YELLOW, color = '#1a1206', pad = 30, h = 70 } = {}) {
  const w = textWidth(c, text, font) + pad * 2;
  rrect(c, x - w / 2, y - h / 2, w, h, h / 2); paint(c, fill, '#140c06', 6);
  otext(c, text, x, y + 2, { font, fill: color, sw: 0, shadow: 0, base: 'middle' });
}

/** A short label with a leader line pointing at (px, py). */
function tag(c, t, x, y, px, py, text, { color = YELLOW, size = 56 } = {}) {
  const k = pop(t, 0);
  if (!k) return;
  c.save();
  c.strokeStyle = color; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + 26); c.lineTo(px, py); c.stroke();
  circle(c, px, py, 9); c.fillStyle = color; c.fill();
  c.restore();
  xform(c, { x, y, s: k }, () => otext(c, text, 0, 0, { font: FONT.cap(size), fill: color, sw: size * 0.22, base: 'middle' }));
}
