// node tools/dump_events.mjs: writes data/events.json from data/lyrics.json through the plate's own timetable (tl.ts), so
// sfx_cues.py places every sound on the picture event it belongs to. Prints the pace table.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { makeTimes } from '../tl.ts';

const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ly = JSON.parse(readFileSync(path.join(EP, 'data/lyrics.json'), 'utf8'));
const au = JSON.parse(readFileSync(path.join(EP, 'data/audio.json'), 'utf8'));
const tm = makeTimes(ly.lines, au.duration);
const r3 = (x) => Math.round(x * 1000) / 1000;
const out = { E: tm.E, hookAge: tm.hookAge, T: Object.fromEntries(Object.entries(tm.T).map(([k, v]) => [k, r3(v)])), visuals: tm.visuals.map(r3) };
writeFileSync(path.join(EP, 'data/events.json'), JSON.stringify(out, null, 1));
const gaps = out.visuals.slice(1).map((v, i) => r3(v - out.visuals[i]));
console.log(`E ${tm.E.toFixed(2)} s | ${out.visuals.length} visual events | longest planned gap ${Math.max(...gaps).toFixed(2)} s`);
console.log(JSON.stringify(out.T));
