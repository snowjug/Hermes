// node tools/dump_events.mjs: the plate's beat table (tl.ts) on the current word timings -> data/events.json, which sfx_cues.py
// reads, so every sound sits on the picture event it marks. Re-run after any change to the voice or to tl.ts.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { beats } from '../tl.ts';

const ep = new URL('..', import.meta.url);
const read = (...names) => {
  for (const n of names) if (existsSync(new URL(n, ep))) return [n, JSON.parse(readFileSync(new URL(n, ep), 'utf8'))];
  throw new Error(`none of ${names.join(', ')}`);
};
const [lyName, ly] = read('data/lyrics.json', 'data/lyrics.approx.json');
const [, au] = read('data/audio.json', 'data/audio.approx.json');
const tl = beats(ly.lines, au.duration);
writeFileSync(new URL('data/events.json', ep), JSON.stringify(tl, null, 1));
console.log(`data/events.json from ${lyName}, ${au.duration.toFixed(2)} s`);
console.log(tl.panels.map((p) => `${p.kind}@${p.swap < 0 ? 0 : p.swap.toFixed(2)}${p.press === null ? '' : ` (press ${p.press.toFixed(2)})`}`).join('\n'));
