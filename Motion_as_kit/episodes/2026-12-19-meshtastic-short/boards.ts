// The Meshtastic Short: the boards. A transit service notice (the docs' warning), the roundel bar ("REALLY, 3 IS FINE."), the catch (a key plate, a padlock, a red banner).
import { font, measure } from '@engine/type';
import {
  INK, GRAPH, ASH, CARD, SIGNAL, EMBER, BLOOD, BLUE, DISP, HEAD, HEADM, MONO,
  clamp, ease, lerp, TAU, rr, obs as ob, kinetic, stamped, smooth,
} from '@ep/transit';

type C = CanvasRenderingContext2D;

// ------------------------------------------------------------------ the service notice
export interface QWord { s: string; t: number; t1: number; line: number; x: number; w: number }
/** wrap the quoted words into lines of at most maxW (first line indented by `indent`) */
export function wrapQuote(words: { s: string; t: number; t1: number }[], fam: string, size: number, maxW: number, indent: number): { words: QWord[]; lines: number } {
  const out: QWord[] = [];
  const space = measure(' ', fam, size) + 4;
  let line = 0, x = indent;
  for (const w of words) {
    const ww = measure(w.s, fam, size);
    if (x > (line === 0 ? indent : 0) && x + ww > maxW) { line++; x = 0; }
    out.push({ ...w, line, x, w: ww });
    x += ww + space;
  }
  return { words: out, lines: line + 1 };
}
export function warnTriangle(c: C, x: number, y: number, s: number, fill = INK, mark = EMBER) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = fill; c.lineJoin = 'round'; c.lineWidth = 10; c.strokeStyle = fill;
  c.beginPath(); c.moveTo(0, -30); c.lineTo(34, 28); c.lineTo(-34, 28); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = mark; rr(c, -4.5, -10, 9, 22, 4); c.fill(); c.beginPath(); c.arc(0, 19, 5, 0, TAU); c.fill();
  c.restore();
}
export interface NoticeOpts { x: number; y: number; w: number; h: number; rot?: number; a?: number; t: number; qw: QWord[]; size: number; lineH: number; indent: number }
export function drawNotice(c: C, o: NoticeOpts) {
  const { w, h, t } = o, hb = 92;
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.translate(o.x, o.y); if (o.rot) c.rotate(o.rot);
  // shadow
  c.fillStyle = 'rgba(16,22,36,0.09)'; rr(c, 8, 20, w, h, 24); c.fill();
  c.fillStyle = 'rgba(16,22,36,0.12)'; rr(c, 4, 10, w, h, 24); c.fill();
  c.fillStyle = 'rgba(16,22,36,0.17)'; rr(c, 2, 5, w - 1, h - 1, 24); c.fill();
  // body, header
  c.fillStyle = CARD; rr(c, 0, 0, w, h, 24); c.fill();
  c.save(); rr(c, 0, 0, w, h, 24); c.clip(); c.fillStyle = EMBER; c.fillRect(0, 0, w, hb); c.restore();
  c.lineWidth = 8; c.strokeStyle = INK; rr(c, 4, 4, w - 8, h - 8, 21); c.stroke();
  c.fillStyle = INK; c.fillRect(8, hb, w - 16, 7);
  warnTriangle(c, 66, hb / 2 + 2, 0.95);
  c.font = font(HEAD, 46); c.letterSpacing = '4px'; c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText('SERVICE NOTICE', 122, hb / 2 + 17); c.letterSpacing = '0px';
  for (const [sx, sy] of [[28, hb + 28], [w - 28, hb + 28], [28, h - 28], [w - 28, h - 28]] as const) {
    c.fillStyle = ASH; c.beginPath(); c.arc(sx, sy, 8, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.moveTo(sx - 4, sy - 4); c.lineTo(sx + 4, sy + 4); c.stroke();
  }
  // the quotation: a hanging opening mark in the margin, a blue slab that glides from word to word, the words dim until spoken, the spoken one underlined in blue, a closing mark
  const x0 = 88, y0 = hb + 30 + o.size * 0.98;
  c.font = font(HEAD, 120); c.fillStyle = BLUE; c.textAlign = 'left'; c.fillText('\u201C', 20, y0 + 38);
  let act = -1; o.qw.forEach((q, i) => { if (t >= q.t) act = i; });
  if (act >= 0) {
    const q = o.qw[act]!, p = act > 0 ? o.qw[act - 1]! : q, u = ease.outCubic(clamp((t - q.t) / 0.09)), same = p.line === q.line;
    const sx = same ? lerp(p.x, q.x, u) : q.x, sw = same ? lerp(p.w, q.w, u) : q.w * u, sy = same ? lerp(p.line, q.line, u) : q.line;
    c.fillStyle = 'rgba(30,99,255,0.16)'; rr(c, x0 + sx - 9, y0 + sy * o.lineH - o.size * 0.86, sw + 18, o.size * 1.08, 12); c.fill();
  }
  c.font = font(HEAD, o.size); c.textAlign = 'left';
  for (const q of o.qw) {
    const bx = x0 + q.x, by = y0 + q.line * o.lineH;
    const spoken = t >= q.t, on = spoken && t < q.t1 + 0.08;
    c.fillStyle = spoken ? (on ? BLUE : INK) : 'rgba(86,96,116,0.72)';
    c.fillText(q.s, bx, by);
    if (spoken) {
      const k = ease.outCubic(clamp((t - q.t) / Math.max(0.12, q.t1 - q.t)));
      c.fillStyle = on ? BLUE : 'rgba(30,99,255,0.35)'; rr(c, bx, by + 12, q.w * k, 8, 4); c.fill();
    }
  }
  const last = o.qw[o.qw.length - 1];
  if (last) { c.font = font(HEAD, o.size); c.fillStyle = t >= last.t ? BLUE : 'rgba(86,96,116,0.72)'; c.fillText('\u201D', x0 + last.x + last.w + 4, y0 + last.line * o.lineH); }
  // the source tab, straddling the bottom edge
  drawSourceTab(c, 44, h - 4, 'DOCS \u00B7 CONFIGURATION TIPS');
  c.restore();
}
/** a blue tab naming where a quote comes from (the docs page), centred vertically on y, left edge at x */
export function drawSourceTab(c: C, x: number, y: number, lab: string, k = 1) {
  const sz = 34, sp = 1.5, tw = measure(lab, MONO, sz, sp) + 44, hh = 64;
  c.save(); c.translate(x + tw / 2, y); c.scale(k, k); c.translate(-(x + tw / 2), -y);
  c.fillStyle = 'rgba(16,22,36,0.18)'; rr(c, x + 4, y - hh / 2 + 9, tw, hh, hh / 2); c.fill();
  c.fillStyle = BLUE; rr(c, x, y - hh / 2, tw, hh, hh / 2); c.fill();
  c.lineWidth = 5; c.strokeStyle = INK; rr(c, x + 2, y - hh / 2 + 2, tw - 4, hh - 4, hh / 2 - 2); c.stroke();
  c.font = font(MONO, sz); c.letterSpacing = `${sp}px`; c.fillStyle = CARD; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(lab, x + 22, y + 12); c.letterSpacing = '0px';
  c.restore();
}

// ------------------------------------------------------------------ the roundel bar
/** a bar across the frame carrying "REALLY, / 3 IS FINE." on two lines (the 3 in the line's orange, big) */
export function drawRoundelBar(c: C, o: { cx: number; cy: number; w: number; h: number; t: number; tIn: number; tReally: number; tThree: number; tIsFine: number; tOut: number; tFine: number; a?: number }) {
  const { w, h, t } = o, k = ob(clamp((t - o.tIn) / 0.34), 1.1);
  if (k <= 0.01) return;
  const out = ease.inCubic(clamp((t - o.tOut) / 0.3)), pop = 1 + 0.06 * Math.exp(-Math.max(0, t - o.tFine) / 0.09) * (t >= o.tFine ? 1 : 0);
  const ox = (1 - k) * 900 - out * 1100, x0 = o.cx - w / 2 + ox, y0 = o.cy - h / 2;
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.translate(o.cx + ox, o.cy); c.scale(pop, pop); c.translate(-(o.cx + ox), -o.cy);
  c.fillStyle = 'rgba(16,22,36,0.14)'; rr(c, x0 + 7, y0 + 16, w, h, 26); c.fill();
  c.fillStyle = 'rgba(16,22,36,0.18)'; rr(c, x0 + 3, y0 + 7, w, h, 26); c.fill();
  c.fillStyle = INK; rr(c, x0, y0, w, h, 26); c.fill();
  c.lineWidth = 4; c.strokeStyle = CARD; rr(c, x0 + 12, y0 + 12, w - 24, h - 24, 17); c.stroke();
  const s1 = 96, s3 = 130, g = 26, base1 = y0 + 108, base2 = y0 + 226, cx = o.cx + ox;
  const wr = measure('REALLY,', HEAD, s1), w3 = measure('3', DISP, s3), wf = measure('IS FINE.', HEAD, s1), tot = w3 + g + wf;
  kinetic(c, 'REALLY,', cx - wr / 2, base1, s1, HEAD, CARD, t, o.tReally, { stag: 0.03, dur: 0.26, rise: 120 });
  kinetic(c, '3', cx - tot / 2, base2, s3, DISP, SIGNAL, t, o.tThree, { stag: 0.03, dur: 0.3, rise: 150, over: 2.2 });
  kinetic(c, 'IS FINE.', cx - tot / 2 + w3 + g, base2, s1, HEAD, CARD, t, o.tIsFine, { stag: 0.03, dur: 0.26, rise: 120 });
  // where the quote is from (the docs page "LoRa Configuration")
  drawSourceTab(c, x0 + 34, y0 + h + 2, 'DOCS \u00B7 LORA CONFIGURATION', ob(clamp((t - o.tReally) / 0.3), 1.6));
  c.restore();
}

// ------------------------------------------------------------------ the catch
/** the padlock on the coin's red face: cream body, red keyhole, a shackle that swings open (k: 0 closed, 1 open) */
export function drawPadlock(c: C, k: number) {
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  // shackle: pivots about its left foot
  c.save(); c.translate(-66, -22);
  const rot = -0.62 * k, lift = -26 * k;
  c.rotate(rot); c.translate(0, lift);
  c.strokeStyle = CARD; c.lineWidth = 36;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -56); c.arc(66, -56, 66, Math.PI, 0); c.lineTo(132, k > 0.01 ? -20 : 0); c.stroke();
  c.restore();
  // body
  c.fillStyle = 'rgba(16,22,36,0.22)'; rr(c, -112 + 5, -26 + 9, 224, 172, 30); c.fill();
  c.fillStyle = CARD; rr(c, -112, -26, 224, 172, 30); c.fill();
  c.fillStyle = BLOOD; c.beginPath(); c.arc(0, 50, 24, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(-12, 56); c.lineTo(12, 56); c.lineTo(18, 112); c.lineTo(-18, 112); c.closePath(); c.fill();
  c.restore();
}
/** hazard stripes along a bar's top and bottom edge (off = how far they have scrolled, px) */
export function hazard(c: C, x: number, y: number, w: number, h: number, a = 1, off = 0) {
  c.save(); c.globalAlpha *= a; c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = EMBER; c.fillRect(x, y, w, h);
  c.fillStyle = INK; for (let d = -h - 38 + (((off % 38) + 38) % 38); d < w + h; d += 38) { c.beginPath(); c.moveTo(x + d, y + h); c.lineTo(x + d + 19, y + h); c.lineTo(x + d + 19 + h, y); c.lineTo(x + d + h, y); c.closePath(); c.fill(); }
  c.restore();
}
/** the outline of a ticket (a notch on each short side) */
export function ticketPath(x0: number, y0: number, w: number, h: number, r = 24, nr = 30) {
  const p = new Path2D();
  p.moveTo(x0 + r, y0); p.lineTo(x0 + w - r, y0); p.arcTo(x0 + w, y0, x0 + w, y0 + r, r);
  p.lineTo(x0 + w, y0 + h / 2 - nr); p.arc(x0 + w, y0 + h / 2, nr, -Math.PI / 2, Math.PI / 2, true);
  p.lineTo(x0 + w, y0 + h - r); p.arcTo(x0 + w, y0 + h, x0 + w - r, y0 + h, r);
  p.lineTo(x0 + r, y0 + h); p.arcTo(x0, y0 + h, x0, y0 + h - r, r);
  p.lineTo(x0, y0 + h / 2 + nr); p.arc(x0, y0 + h / 2, nr, Math.PI / 2, -Math.PI / 2, true);
  p.lineTo(x0, y0 + r); p.arcTo(x0, y0, x0 + r, y0, r); p.closePath();
  return p;
}
/** the key plate: an ink ticket carrying the default key in big mono, a character at a time */
export function drawKeyPlate(c: C, o: { x: number; y: number; w: number; h: number; t: number; tIn: number; chars: number[]; a?: number; hot?: number }) {
  const { w, h, t } = o, k = ob(clamp((t - o.tIn) / 0.32), 1.2);
  if (k <= 0.01) return;
  const x0 = o.x - w / 2, y0 = o.y + (1 - k) * 1250;
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  const outline = ticketPath(x0, y0, w, h);
  for (const [dx, dy, al] of [[10, 22, 0.09], [5, 11, 0.12], [2, 5, 0.17]] as const) { c.save(); c.translate(dx, dy); c.fillStyle = `rgba(16,22,36,${al})`; c.fill(outline); c.restore(); }
  c.fillStyle = INK; c.fill(outline);
  c.save(); c.clip(outline);
  c.fillStyle = BLOOD; c.fillRect(x0, y0 + h - 14, w, 14);
  c.restore();
  c.strokeStyle = 'rgba(255,251,241,0.34)'; c.lineWidth = 3; c.setLineDash([9, 8]); rr(c, x0 + 22, y0 + 20, w - 44, h - 48, 14); c.stroke(); c.setLineDash([]);
  c.font = font(MONO, 34); c.letterSpacing = '3px'; c.fillStyle = ASH; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText('DEFAULT CHANNEL KEY', o.x, y0 + 82); c.letterSpacing = '0px';
  const key = 'AQ==', size = 156, tr = 6;
  c.font = font(MONO, size); c.letterSpacing = `${tr}px`;
  const tw = measure(key, MONO, size, tr), gx = o.x - tw / 2 + tr / 2;
  let px = gx;
  for (let i = 0; i < key.length; i++) {
    const ch = key[i]!, cw = measure(ch, MONO, size) + tr, u = clamp((t - o.chars[i]!) / 0.22);
    if (u > 0) {
      const s = ob(u, 2.2), pulse = 1 + 0.12 * Math.exp(-Math.max(0, t - o.chars[i]!) / 0.09);
      c.save(); c.translate(px + cw / 2, y0 + h - 68); c.scale(s * pulse, s * pulse); c.fillStyle = CARD; c.textAlign = 'center'; c.letterSpacing = '0px'; c.font = font(MONO, size);
      c.fillText(ch, 0, 0); c.restore();
    }
    px += cw;
  }
  c.letterSpacing = '0px';
  c.restore();
}
/** the red banner: "ANYONE CAN" / "READ YOUR TEXTS", stamped a word at a time; it slams in (outExpo, no overshoot), the hazard stripes scroll along its edges and a message bubble pops on "texts" */
export function drawBanner(c: C, o: { x: number; y: number; w: number; h: number; t: number; tIn: number; tAnyone: number; tCan: number; tRead: number; tYour: number; tTexts: number; tOut: number; a?: number }) {
  const { w, h, t } = o, k = ease.outExpo(clamp((t - o.tIn) / 0.22));
  if (k <= 0.005) return;
  const out = ease.inCubic(clamp((t - o.tOut) / 0.34));
  const x0 = o.x - w / 2 - (1 - k) * 1000 + out * 1100, y0 = o.y;
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.fillStyle = 'rgba(16,22,36,0.14)'; rr(c, x0 + 8, y0 + 18, w, h, 22); c.fill();
  c.fillStyle = 'rgba(16,22,36,0.18)'; rr(c, x0 + 3, y0 + 8, w, h, 22); c.fill();
  c.save(); rr(c, x0, y0, w, h, 22); c.clip();
  c.fillStyle = BLOOD; c.fillRect(x0, y0, w, h);
  hazard(c, x0, y0, w, 22, 1, t * 40); hazard(c, x0, y0 + h - 22, w, 22, 1, t * 40);
  c.restore();
  c.lineWidth = 8; c.strokeStyle = INK; rr(c, x0 + 4, y0 + 4, w - 8, h - 8, 19); c.stroke();
  const sa = t - (o.tIn + 0.2);   // the slam sends a ring out from the banner's edge
  if (sa > 0 && sa < 0.3) { const u = ease.outCubic(sa / 0.3), g2 = 8 + 70 * u; c.save(); c.globalAlpha *= 0.4 * (1 - u); c.lineWidth = 6; c.strokeStyle = INK; rr(c, x0 - g2, y0 - g2, w + 2 * g2, h + 2 * g2, 22 + g2); c.stroke(); c.restore(); }
  const cx = x0 + w / 2, base1 = y0 + 122, base2 = y0 + 201, d = 0.09;
  const row = (ws: string[], ts: number[], base: number, size: number, fam: string, g: number, pad = 0) => {
    const wd = ws.map((s) => measure(s, fam, size)), tot = wd.reduce((a, b) => a + b, 0) + g * (ws.length - 1) + pad;
    let x = cx - tot / 2;
    ws.forEach((s, i) => {
      const last = pad > 0 && i === ws.length - 1;
      if (last) {   // the last word sits in a speech bubble: the message
        const a = t - ts[i]!, k = ob(clamp(a / 0.3), 1.8);
        if (a > 0) {
          const bw = wd[i]! + pad, bh = size * 1.28, bx = x - 4, by = base - size * 0.98;
          c.save(); c.translate(bx + bw / 2, by + bh / 2); c.rotate(-0.04 * Math.exp(-a * 7) * Math.cos(a * 26)); c.scale(k, k); c.translate(-(bx + bw / 2), -(by + bh / 2));
          c.fillStyle = INK; rr(c, bx + 4, by + 6, bw, bh, 22); c.fill();
          c.fillStyle = CARD; rr(c, bx, by, bw, bh, 22); c.fill();
          c.beginPath(); c.moveTo(bx + 26, by + bh - 4); c.lineTo(bx + 14, by + bh + 9); c.lineTo(bx + 52, by + bh - 4); c.closePath(); c.fill();
          c.restore();
        }
        stamped(c, s, x + pad / 2 - 4, base, size, fam, BLOOD, t, ts[i]! - d);
      } else stamped(c, s, x, base, size, fam, CARD, t, ts[i]! - d);
      x += wd[i]! + g + (last ? pad : 0);
    });
  };
  row(['ANYONE', 'CAN'], [o.tAnyone, o.tCan], base1, 82, DISP, 28);
  row(['READ', 'YOUR', 'TEXTS'], [o.tRead, o.tYour, o.tTexts], base2, 64, HEAD, 22, 36);
  drawSourceTab(c, x0 + 34, y0 + h + 2, 'DOCS \u00B7 ENCRYPTION \u00B7 DEFAULT KEY', ob(clamp((t - o.tAnyone) / 0.3), 1.6));
  c.restore();
}

// ------------------------------------------------------------------ the end card
/** a big punched ticket: the full video */
export function drawCtaTicket(c: C, o: { x: number; y: number; w: number; h: number; t: number; tIn: number; tOut: number }) {
  const { w, h, t } = o, k = ob(clamp((t - o.tIn) / 0.34), 1.6), out = ease.inCubic(clamp((t - o.tOut) / 0.25)), sc = k * (1 - out);
  if (sc <= 0.01) return;
  c.save(); c.translate(o.x, o.y); c.rotate(-0.03 * (1 - clamp((t - o.tIn) / 0.45))); c.scale(sc, sc);
  const p = ticketPath(-w / 2, -h / 2, w, h, 22, 28);
  for (const [dx, dy, al] of [[10, 20, 0.09], [5, 10, 0.12], [2, 5, 0.17]] as const) { c.save(); c.translate(dx, dy); c.fillStyle = `rgba(16,22,36,${al})`; c.fill(p); c.restore(); }
  c.fillStyle = EMBER; c.fill(p);
  c.save(); c.clip(p); c.fillStyle = SIGNAL; c.fillRect(-w / 2, h / 2 - 22, w, 22); c.fillStyle = 'rgba(255,255,255,0.30)'; c.fillRect(-w / 2, -h / 2, w, 14); c.restore();
  for (const s0 of [0.55, 1.95]) {   // two glints sweep across the ticket (the name plate's vocabulary): the end card is alive for its whole hold
    const sw = clamp((t - (o.tIn + s0)) / 0.55);
    if (sw > 0 && sw < 1) { c.save(); c.clip(p); const bx = -w / 2 - 120 + (w + 240) * ease.inOutCubic(sw); c.fillStyle = 'rgba(255,255,255,0.34)'; c.beginPath(); c.moveTo(bx, -h / 2); c.lineTo(bx + 64, -h / 2); c.lineTo(bx + 14, h / 2); c.lineTo(bx - 50, h / 2); c.closePath(); c.fill(); c.restore(); }
  }
  c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = INK; c.stroke(p);
  c.fillStyle = 'rgba(16,22,36,0.55)'; for (let j = -3; j <= 3; j++) { c.beginPath(); c.arc(-w / 2 + 84, j * 17, 4, 0, TAU); c.fill(); }
  const cx = 44, t1 = measure('FULL VIDEO', DISP, 84), t2 = measure('HOW FAR IT REACHES', HEAD, 38, 3);
  kinetic(c, 'FULL VIDEO', cx - t1 / 2, -h / 2 + 100, 84, DISP, INK, t, o.tIn + 0.1, { stag: 0.025, dur: 0.26, rise: 110, over: 1.6 });
  kinetic(c, 'HOW FAR IT REACHES', cx - t2 / 2, -h / 2 + 146, 38, HEAD, INK, t, o.tIn + 0.2, { stag: 0.015, dur: 0.24, rise: 50, over: 1.5, track: 3 });
  c.restore();
}
void [GRAPH, HEADM, smooth];
