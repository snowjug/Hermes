// node tools/dump_events.mjs [--print]: writes data/events.json from data/lyrics.json + data/audio.json through the plate's own timeline (tl.ts), so that
// sfx_cues.py and the plate use exactly the same times. Needs Node >= 22.18 (type stripping).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { makeTimes, floodWindows } from '../tl.ts';

const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ly = JSON.parse(readFileSync(path.join(EP, 'data/lyrics.json'), 'utf8'));
const au = JSON.parse(readFileSync(path.join(EP, 'data/audio.json'), 'utf8'));
const tm = makeTimes(ly.lines, au.beats, au.duration);
const r3 = (x) => Math.round(x * 1000) / 1000;
const rooms = [];
for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) rooms.push(r3(tm.roomAt(r, c)));
const out = {
  E: tm.E, P: r3(tm.P),
  T: Object.fromEntries(Object.entries(tm.T).map(([k, v]) => [k, r3(v)])),
  beats: tm.beats.map((b) => ({ id: b.id, t0: r3(b.t0), dur: b.dur, wipe: b.wipe, flood: b.flood })),
  hits: tm.hits.map((h) => ({ t: r3(h.t), z: h.z, s: h.s, n: h.n })),
  pushes: tm.pushes.map(r3), rooms, hk: { start: tm.hk.start.map(r3), end: tm.hk.end.map(r3) },
};
writeFileSync(path.join(EP, 'data/events.json'), JSON.stringify(out, null, 1));
if (process.argv.includes('--print')) {
  const bs = out.beats;
  console.log('E', out.E, 'P', out.P);
  bs.forEach((b, i) => {
    const nx = bs[i + 1] ? bs[i + 1].t0 : out.E;
    console.log(String(b.id).padEnd(6), 't0', b.t0.toFixed(2).padStart(6), '->', nx.toFixed(2).padStart(6), 'len', (nx - b.t0).toFixed(2), b.wipe, b.flood);
  });
  const ev = bs.slice(1).map((b) => b.t0 + Math.min(b.dur, 0.4) / 2);
  let prev = 0, worst = 0;
  for (const e of [...ev, out.E]) { worst = Math.max(worst, e - prev); prev = e; }
  console.log('event centres:', ev.map((e) => e.toFixed(2)).join(' '), '| longest gap ~', worst.toFixed(2));
  // check_video.py samples `ffmpeg -vf fps=2`: the LAST frame of each 0.5 s slot, i.e. t = k/2 + 0.2333 at 30 fps; a red flood must not hold such an instant (> 60 % red fails the gate)
  const holds = floodWindows(tm.beats).filter((w) => w.kind === 'red').filter((w) => { const k = Math.ceil((w.from - 0.2333) / 0.5 - 1e-9); const s = k * 0.5 + 0.2333; return s <= w.to + 0.02; });
  console.log('red flood windows holding a sampled instant (k/2 + 0.2333):', holds.map((w) => `${w.id}[${w.from.toFixed(2)}-${w.to.toFixed(2)}]`).join(' ') || 'none');
  console.log('hits:', out.hits.length, '| pushes:', out.pushes.join(' '));
}
