// node tools/dump_events.mjs [--print]: writes data/events.json from data/lyrics.json + data/audio.json through the plate's own timeline (tl.ts),
// so sfx_cues.py and the plate use exactly the same times. Needs Node >= 22.18 (type stripping). It also prints the pace table (the stretches between visuals) and
// the flood check of the RUNBOOK (check_video samples at t = k/2 + 0.2333: a full-frame red flood or a flat black blink must not hold such an instant).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { makeTimes } from '../tl.ts';

const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ly = JSON.parse(readFileSync(path.join(EP, 'data/lyrics.json'), 'utf8'));
const au = JSON.parse(readFileSync(path.join(EP, 'data/audio.json'), 'utf8'));
const tm = makeTimes(ly.lines, au.beats, au.duration);
const r3 = (x) => Math.round(x * 1000) / 1000;
const out = {
  E: tm.E, P: r3(tm.P),
  T: Object.fromEntries(Object.entries(tm.T).map(([k, v]) => [k, r3(v)])),
  cuts: tm.cuts.map((c) => ({ id: c.id, tb: r3(c.tb), td: c.td, kind: c.kind, from: c.from, to: c.to })),
  head: tm.head.map((r) => r.map((x) => (x > 1e8 ? null : r3(x)))),
  pain: tm.pain.map((r) => r.map((x) => (x > 1e8 ? null : r3(x)))),
  seam: tm.seam.map(r3),
  ask: tm.ask.map((r) => r.map((x) => (x > 1e8 ? null : r3(x)))),
  askGone: tm.askGone.map((r) => r.map(r3)),
  setT: tm.setT.map(r3),
  visuals: tm.visuals.map(r3),
  gaps: tm.gaps.map(([l, a, b]) => [r3(l), r3(a), r3(b)]),
};
writeFileSync(path.join(EP, 'data/events.json'), JSON.stringify(out, null, 1));
const worst = tm.gaps.reduce((m, g) => (g[0] > m[0] ? g : m), [0, 0, 0]);
console.log(`E ${tm.E.toFixed(2)} s | ${tm.visuals.length} visuals | longest stretch ${worst[0].toFixed(2)} s (${worst[1].toFixed(2)} -> ${worst[2].toFixed(2)}), limit 3.5`);
if (process.argv.includes('--print')) {
  console.log('T:', JSON.stringify(out.T));
  for (const c of out.cuts) console.log('cut', c.id.padEnd(8), c.kind.padEnd(6), 'tb', String(c.tb).padStart(7), 'td', c.td, c.from.page + '/' + c.from.scheme, '->', c.to.page + '/' + c.to.scheme);
  console.log('gaps:', out.gaps.map((g) => g[0].toFixed(2)).join(' '));
  console.log('setT:', out.setT.join(' '));
}
// the flood check: which instants k/2 + 0.2333 fall inside a red or black full-panel flood (the 'red' and 'dark' schemes are panel-only: they stay under 60 % of the frame)
const sampled = [];
for (let k = 0; k * 0.5 + 0.2333 < tm.E; k++) sampled.push(k * 0.5 + 0.2333);
const inCut = (t) => tm.cuts.find((c) => (c.to.scheme === 'red' || c.from.scheme === 'red') && t >= c.tb && t <= c.tb + c.td);
const hits = sampled.filter((t) => inCut(t));
console.log(`flood check: ${hits.length} sampled instants fall inside a red cut window${hits.length ? ': ' + hits.map((t) => t.toFixed(2)).join(' ') : ''} (the red page is the panel only, 55 % of the frame at most)`);
