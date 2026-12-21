// dump_events.mjs: writes data/events.json (the non-word timeline of the video, from tl.ts) for the SFX cue sheet.
// Run from anywhere: node episodes/2026-12-21-magnitude/tools/dump_events.mjs   (Node >= 22.18 strips the types of tl.ts)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url)), ep = path.resolve(here, '..');
const { events } = await import(path.join(ep, 'tl.ts'));
const ly = JSON.parse(readFileSync(path.join(ep, 'data/lyrics.json'), 'utf-8'));
const au = JSON.parse(readFileSync(path.join(ep, 'data/audio.json'), 'utf-8'));
const ev = events(ly.lines, au.bpm, au.beats);
writeFileSync(path.join(ep, 'data/events.json'), JSON.stringify(ev, null, 1));
const r = (x) => Math.round(x * 100) / 100;
console.log('org', r(ev.org), 'orgCart', r(ev.orgCart), 'cartRoll', ev.cartRoll.map(r), 'fetch', r(ev.fetch), 'pulseA', ev.pulseA.map(r), 'fetchTokens', ev.fetchTokens.map(r));
console.log('deskLand', r(ev.deskLand[0]), '..', r(ev.deskLand.at(-1)), 'cartLand', r(ev.cartLand[0]), '..', r(ev.cartLand.at(-1)));
