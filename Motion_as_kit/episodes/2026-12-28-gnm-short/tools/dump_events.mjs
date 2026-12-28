// node tools/dump_events.mjs: the plate's beat table (tl.ts) on the current word timings -> data/events.json, which sfx_cues.py
// reads, so every sound sits on the picture event it marks. Re-run after any change to the voice or to tl.ts.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { beats } from '../tl.ts';

const ep = new URL('..', import.meta.url);
const read = (n) => {
  if (!existsSync(new URL(n, ep))) throw new Error(`no ${n}`);
  return JSON.parse(readFileSync(new URL(n, ep), 'utf8'));
};
const ly = read('data/lyrics.json');
const au = read('data/audio.json');
const tl = beats(ly.lines, au.duration);
writeFileSync(new URL('data/events.json', ep), JSON.stringify(tl, null, 1));
console.log(`data/events.json from ${ly.source}, ${au.duration.toFixed(2)} s`);
console.log(tl.parts.map((p) => `${p.kind}@${p.t.toFixed(2)}`).join('  '));
