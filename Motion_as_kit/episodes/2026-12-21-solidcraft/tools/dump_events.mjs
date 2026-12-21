// Writes data/events.json: every picture event time of the SolidCraft video (sc_tl.ts is shared with the plate), read by sfx_cues.py. Run: node tools/dump_events.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { makeTimes } from '../sc_tl.ts';
const ly = JSON.parse(readFileSync(new URL('../data/lyrics.json', import.meta.url), 'utf8'));
const T = makeTimes(ly.lines);
writeFileSync(new URL('../data/events.json', import.meta.url), JSON.stringify(T, null, 1));
console.log(JSON.stringify(T));
