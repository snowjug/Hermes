// node tools/dump_events.mjs [--print]: writes data/events.json from data/lyrics.json + data/audio.json through the plate's own timeline (rcp_time.ts),
// so sfx_cues.py and the plate use exactly the same times. Needs Node >= 22.18 (type stripping).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { makeTimes } from '../rcp_time.ts';

const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ly = JSON.parse(readFileSync(path.join(EP, 'data/lyrics.json'), 'utf8'));
const au = JSON.parse(readFileSync(path.join(EP, 'data/audio.json'), 'utf8'));
const tm = makeTimes(ly.lines, au.beats, au.duration);
const r3 = (x) => Math.round(x * 1000) / 1000;
const out = {
  E: tm.E, P: tm.P,
  T: Object.fromEntries(Object.entries(tm.T).map(([k, v]) => [k, r3(v)])),
  tickets: tm.tickets.map((t) => ({ k: t.k, id: t.id, t0: t.t0 < -1e6 ? -1 : r3(t.t0), len: t.len })),
  rows: tm.rows.map((r) => ({ id: r.id, k: r.k, y: r.y, h: r.h, f0: r3(r.f0), f1: r3(r.f1), a: r3(r.a) })),
  shots: tm.shots.map((s) => ({ id: s.id, t0: r3(s.t0), t1: r3(s.t1) })),
  tears: tm.tears.map(r3), floods: tm.floods.map((f) => ({ t: r3(f.t), kind: f.kind })),
  type1: tm.type1.map(r3), type2: tm.type2.map(r3),
};
writeFileSync(path.join(EP, 'data/events.json'), JSON.stringify(out, null, 1));
if (process.argv.includes('--print')) {
  console.log('tears:', out.tears.join(' '), '| floods:', out.floods.map((f) => `${f.kind}@${f.t}`).join(' '));
  console.log('T:', JSON.stringify(out.T));
  for (const t of out.tickets) console.log('ticket', t.k, t.id.padEnd(8), 't0', String(t.t0).padStart(6), 'len', t.len);
  for (const r of out.rows) console.log(`t${r.k}`, String(r.id).padEnd(10), 'y', String(r.y).padStart(5), 'h', String(r.h).padStart(3), 'feed', r.f0.toFixed(2), '->', r.f1.toFixed(2));
  for (const s of out.shots) console.log('shot', s.id.padEnd(8), s.t0.toFixed(2), '->', s.t1.toFixed(2));
}
