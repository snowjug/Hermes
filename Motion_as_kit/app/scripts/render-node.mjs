#!/usr/bin/env node
// Offline renderer for Node (the Bun one, scripts/render.ts, cannot drive Chrome on Windows: Playwright's
// pipe and WebSocket transports both hang under Bun there). Same modes and flags as render.ts:
//   stills: node scripts/render-node.mjs stills --t 1.5,23 [--only id1,id2] [--out dir] [--samples 4]
//   sheet:  node scripts/render-node.mjs sheet --times a,b,c [--cols 4] [--out file.png]
//   video:  node scripts/render-node.mjs video [--from 0] [--to 90] [--fps 60] [--samples 4] [--shutter 0.5] [--crf 17] [--preset medium] [--tune grain|none] [--out ../out/video.mp4] [--noaudio]
//   parts:  node scripts/render-node.mjs parts --fps 30 --part-sec 10 --samples 4 --noaudio   (one browser, resumable parts, joined at the end)
//   fanout: node scripts/render-node.mjs fanout --workers 3 --fps 30 --part-sec 5 --samples 4 --noaudio [--crf 18 --preset veryfast]
//           one Vite server, a pool of --workers browsers each rendering one part at a time (dynamic: a free worker takes the next part),
//           then the join. Resumable (finished parts are kept); parts.json remembers the settings and a hash of the episode's sources, and a
//           run with other settings or after a plate edit starts from scratch; an edit DURING a run stops it. `join` = only the join step.
//           Graceful stop (the render queue uses it to let a more urgent job in): create <out dir>/picture_parts/.drain and the parts that are rendering
//           finish, no new part starts, the process exits with code 75 and the finished parts are kept (remove the file before the next start).
//           After a plate fix: `--adopt --redo "12-30,55-60"` keeps the finished parts, deletes only the parts overlapping those time ranges
//           (seconds) and renders them again under the new source hash. `--samples-map "6-12:8,30-36:6"` raises the motion-blur samples of the
//           parts overlapping a range (a part whose recorded samples differ from the wanted ones is rendered again).
//   perf:   node scripts/render-node.mjs perf --from 0 --to 3 --samples 4        (ms per frame, one browser)
// Every mode takes --url http://localhost:PORT to use a Vite server that is already running for THIS episode instead of starting one.
// Without --url a private server is started with --bypass-lock and its own dependency cache, so it does not clash with a preview server
// or another render of a different episode.
// Frames reach ffmpeg over HTTP: the page POSTs each raw frame, the reply comes once ffmpeg took it.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { createHash } from 'node:crypto';
import { mkdirSync, existsSync, writeFileSync, renameSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashablePalette } from './palette-hash.mjs';
import { partition } from './partition.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(APP, '..');
// the episode (same rule as vite.config.ts): EPISODE, or the newest folder in episodes/ with an episode.json
const EPISODE = process.env.EPISODE ?? readdirSync(path.join(ROOT, 'episodes')).filter((d) => existsSync(path.join(ROOT, 'episodes', d, 'episode.json'))).sort().pop();
process.env.EPISODE = EPISODE;
const EP = path.join(ROOT, 'episodes', EPISODE);
let OW = 1920, OH = 1080; // set from the page once it boots
const argv = process.argv.slice(2);
const mode = argv[0] ?? 'stills';
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes(`--${k}`);
const SAMPLES = opt('samples', '1') === 'auto'
  ? { min: +opt('min-samples', '4'), max: +opt('max-samples', '36'), tol: +opt('tol', '3') }
  : +opt('samples', '1');
const SHUTTER = +opt('shutter', '0.5');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ensureDir = (d) => { if (!existsSync(d)) mkdirSync(d, { recursive: true }); };

async function reachable(url) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; }
}

const freePort = () => new Promise((res, rej) => {
  const srv = createNetServer();
  srv.once('error', rej);
  srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => res(port)); });
});

async function startVite() {
  if (opt('url')) return { url: opt('url'), stop: () => {} };
  const port = await freePort();
  const cache = path.join(tmpdir(), `vite-cache-${EPISODE}-${process.pid}`);
  const proc = spawn(process.execPath, [path.join(APP, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: APP, stdio: 'ignore', env: { ...process.env, PDOOM_NO_HMR: '1', VITE_CACHE_DIR: cache } });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 3000 && !(await reachable(url)); i++) await sleep(100);  // 5 minutes: under render load vite takes well over 1 (M172; 4 vCPU since 27 Dec)
  if (!(await reachable(url))) { proc.kill(); throw new Error(`vite did not start on ${url}`); }
  return { url, stop: () => { proc.kill(); try { rmSync(cache, { recursive: true, force: true }); } catch {} } };
}

async function openPage(url) {
  // WebGL through Direct3D 11 on Windows; elsewhere (a GPU-less Linux server) through SwiftShader on the CPU.
  // CHROME_ANGLE overrides the backend (d3d11, metal, vulkan, swiftshader...).
  const angle = process.env.CHROME_ANGLE ?? (process.platform === 'win32' ? 'd3d11' : 'swiftshader');
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL ?? 'chrome', headless: !flag('headed'),
    args: [`--use-angle=${angle}`, ...(angle === 'swiftshader' ? ['--enable-unsafe-swiftshader'] : []), '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1920 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  const only = opt('only');
  await page.goto(`${url}/?export=1${only ? `&only=${only}` : ''}`);
  await page.waitForFunction(() => window.__pdoom?.ready || window.__pdoom?.error, null, { timeout: 300000 });
  const err = await page.evaluate(() => window.__pdoom.error);
  if (err) throw new Error(`app failed to boot:\n${err}\n${logs.join('\n')}`);
  [OW, OH] = await page.evaluate(() => [window.__pdoom.width, window.__pdoom.height]);
  console.log(`episode ${EPISODE}: ${OW}x${OH}`);
  const sceneErrors = await page.evaluate(() => window.__pdoom.errors);
  if (sceneErrors.length) console.error('SCENE ERRORS:\n' + sceneErrors.join('\n'));
  return { browser, page, logs };
}

async function stills(page, times, outDir) {
  ensureDir(outDir);
  const files = [];
  for (const t of times) {
    await page.evaluate(([t, s, sh]) => window.__pdoom.still(t, s, sh), [t, SAMPLES, SHUTTER]);
    const f = path.join(outDir, `f_${t.toFixed(2).padStart(7, '0')}.png`);
    await page.screenshot({ path: f, clip: { x: 0, y: 0, width: OW, height: OH } });
    files.push(f);
  }
  return files;
}

async function sheet(page, times, cols, out) {
  const dataUrl = await page.evaluate(async ({ times, cols }) => {
    const P = window.__pdoom;
    const src0 = document.getElementById('c');
    const cw = src0.width > src0.height ? 640 : 270, ch = Math.round((cw * src0.height) / src0.width), pad = 4, lab = 18;
    const rows = Math.ceil(times.length / cols);
    const cv = document.createElement('canvas');
    cv.width = cols * (cw + pad) + pad; cv.height = rows * (ch + lab + pad) + pad;
    const c = cv.getContext('2d');
    c.fillStyle = '#222'; c.fillRect(0, 0, cv.width, cv.height);
    const src = document.getElementById('c');
    times.forEach((t, i) => {
      P.still(t);
      const x = pad + (i % cols) * (cw + pad), y = pad + Math.floor(i / cols) * (ch + lab + pad);
      c.drawImage(src, x, y + lab, cw, ch);
      c.fillStyle = '#ddd'; c.font = '13px monospace'; c.fillText(`${t.toFixed(2)}s`, x + 2, y + 13);
    });
    return cv.toDataURL('image/png');
  }, { times, cols });
  ensureDir(path.dirname(out));
  writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function video(page, from, to, fps, out) {
  ensureDir(path.dirname(out));
  const args = ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${OW}x${OH}`, '-r', String(fps), '-i', 'pipe:0'];
  const audio = path.join(EP, 'audio/voiceover.mp3');
  if (!flag('noaudio')) args.push('-ss', String(from), '-t', String(to - from), '-i', audio);
  args.push('-vf', 'vflip,scale=out_color_matrix=bt709,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709', '-c:v', 'libx264', '-preset', opt('preset', 'medium'), '-crf', opt('crf', '17'), '-pix_fmt', 'yuv420p', ...(opt('tune', 'grain') === 'none' ? [] : ['-tune', opt('tune', 'grain')]), '-x264-params', opt('x264', 'aq-mode=3'));
  if (!flag('noaudio')) args.push('-c:a', 'aac', '-b:a', '256k', '-shortest');
  args.push('-movflags', '+faststart', out);
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(to * fps) - Math.round(from * fps);
  let frames = 0;
  const t0 = performance.now();
  // frames arrive on several connections: hold them until they can go to ffmpeg in order
  const pending = new Map();
  let next = Math.round(from * fps);
  let writing = Promise.resolve();
  const flush = () => {
    writing = writing.then(async () => {
      while (pending.has(next)) {
        const buf = pending.get(next);
        pending.delete(next);
        next++;
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
        frames++;
        if (frames % 30 === 0 || frames === total) {
          const el = (performance.now() - t0) / 1000;
          process.stdout.write(`\r${frames}/${total} frames  ${(frames / el).toFixed(2)} fps  eta ${((total - frames) / (frames / el)).toFixed(0)}s   `);
        }
      }
    });
    return writing;
  };
  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'POST'); res.end(); return; }
    const n = +new URL(req.url, 'http://x').searchParams.get('n');
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      pending.set(n, Buffer.concat(chunks));
      flush().then(() => res.end('ok'));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const used = await page.evaluate((o) => window.__pdoom.streamHttp(o), { from, to, fps, url: `http://127.0.0.1:${port}/frame`, samples: SAMPLES, shutter: SHUTTER });
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  server.close();
  console.log(`\nwrote ${out} (${frames} frames in ${((performance.now() - t0) / 1000).toFixed(1)}s)`);
  console.log(`sub-frames per frame: ${JSON.stringify(used)}`);
}

// ------------------------------------------------------------------ fanout: several browsers, one server
/**
 * A hash of everything that decides how the episode looks: the files its plates import (followed through the @ep, @kit and @engine
 * aliases and relative paths), its config and its data. A file nobody imports (a new kit module for the next episode) does not count.
 * engine/palette.ts lists the themes of every episode: only this episode's theme block counts (see palette-hash.mjs), so another builder
 * registering a theme never stops a render in flight. `legacy` = the older rule (the whole file), to recognise parts made before it.
 */
function sourceHash(legacy = false) {
  const h = createHash('sha1');
  const roots = { '@ep': EP, '@kit': path.join(APP, 'src/scenes'), '@engine': path.join(APP, 'src/engine'), '@root': ROOT };
  const seen = new Set();
  const resolve = (spec, from) => {
    let base = null;
    for (const [k, dir] of Object.entries(roots)) if (spec === k || spec.startsWith(k + '/')) base = path.join(dir, spec.slice(k.length));
    if (!base && spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
    if (!base) return null;
    for (const c of [base, base + '.ts', path.join(base, 'index.ts')]) if (existsSync(c) && statSync(c).isFile()) return c;
    return null;
  };
  const visit = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) { const r = resolve(m[1], f); if (r) visit(r); }
    if (f.startsWith(EP) && /import\.meta\.glob/.test(src)) {
      const sc = path.join(EP, 'scenes');
      if (existsSync(sc)) for (const n of readdirSync(sc)) if (n.endsWith('.ts')) visit(path.join(sc, n));
    }
  };
  for (const n of ['timeline.ts', 'main.ts']) if (existsSync(path.join(APP, 'src', n))) visit(path.join(APP, 'src', n));
  visit(path.join(EP, 'timeline.ts'));
  const files = [...seen, path.join(EP, 'episode.json'), path.join(EP, 'data/lyrics.json'), path.join(EP, 'data/audio.json'), path.join(APP, 'vite.config.ts')].filter((f) => existsSync(f)).sort();
  const palette = path.join(APP, 'src/engine/palette.ts');
  let theme;
  try { theme = JSON.parse(readFileSync(path.join(EP, 'episode.json'), 'utf8')).theme; } catch { /* no theme: the fallback block only */ }
  for (const f of files) { h.update(path.relative(ROOT, f)); h.update(!legacy && f === palette ? hashablePalette(readFileSync(f, 'utf8'), theme) : readFileSync(f)); }
  const vo = path.join(EP, 'audio', 'voiceover.mp3');
  if (existsSync(vo)) h.update(String(statSync(vo).size));
  return h.digest('hex').slice(0, 16);
}

function joinParts(dir, out) {
  const files = readdirSync(dir).filter((n) => /^part_\d+\.mp4$/.test(n)).sort().map((n) => path.join(dir, n));
  if (!files.length) throw new Error(`no parts in ${dir}`);
  writeFileSync(path.join(dir, 'list.txt'), files.map((f) => `file '${f.replace(/\\/g, '/')}'`).join('\n'));
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c', 'copy', '-movflags', '+faststart', out], { stdio: 'inherit' });
    p.on('close', (code) => (code === 0 ? res(files.length) : rej(new Error(`concat failed (${code})`))));
  });
}

async function fanout() {
  const workers = +opt('workers', '3'), fps = +opt('fps', '30'), partSec = +opt('part-sec', '5');
  const dur = Math.min(JSON.parse(readFileSync(path.join(EP, 'data/audio.json'), 'utf8')).duration, +opt('to', '1e9')); // --to: a short trial run
  const total = Math.round(dur * fps), per = Math.max(1, Math.round(partSec * fps));
  const out = path.resolve(opt('out', path.join(EP, 'out/picture.mp4')));
  const dir = out.replace(/\.mp4$/, '_parts');
  const settings = { fps, per, total, shutter: SHUTTER, crf: opt('crf', '17'), preset: opt('preset', 'medium'), tune: opt('tune', 'grain'), x264: opt('x264', 'aq-mode=3'), only: opt('only', '') };
  // --samples N is the default; --samples-map "6-12:8,30-36:6" raises the samples of every part that overlaps a range (whip pans, fast sections)
  const sMap = opt('samples-map', '').split(',').filter(Boolean).map((r) => { const m = r.match(/^([\d.]+)-([\d.]+):(\d+)$/); if (!m) throw new Error(`bad --samples-map entry ${r}`); return { a: +m[1], b: +m[2], s: +m[3] }; });
  const baseSamples = opt('samples', '1');
  const samplesFor = (p) => (baseSamples === 'auto' ? 'auto' : String(Math.max(+baseSamples, ...sMap.filter((r) => r.a < p.n1 / fps && r.b > p.n0 / fps).map((r) => r.s))));
  // --redo "12-30,55-60": delete the finished parts that overlap these time ranges (seconds) so they are rendered again
  const redo = opt('redo', '').split(',').filter(Boolean).map((r) => { const m = r.match(/^([\d.]+)-([\d.]+)$/); if (!m) throw new Error(`bad --redo entry ${r}`); return { a: +m[1], b: +m[2] }; });
  const hash = sourceHash(), legacyHash = sourceHash(true); // parts made under the older whole-palette rule still count when the sources are unchanged
  const metaFile = path.join(dir, 'parts.json');
  ensureDir(dir);
  let meta = { hash, settings, parts: {}, started: new Date().toISOString() };
  if (existsSync(metaFile)) {
    const old = JSON.parse(readFileSync(metaFile, 'utf8'));
    const sameSettings = JSON.stringify(old.settings) === JSON.stringify(settings);
    const srcChanged = old.hash !== hash && old.hash !== legacyHash;
    if (flag('force') || !sameSettings || (srcChanged && !flag('adopt'))) {
      console.log(flag('force') ? 'forced: starting from scratch' : !sameSettings ? `render settings changed since the parts in ${dir} were made: starting from scratch` : `sources changed since the parts in ${dir} were made (${old.hash} -> ${hash}): starting from scratch (use --adopt --redo <ranges> to keep the unaffected parts)`);
      for (const n of readdirSync(dir)) rmSync(path.join(dir, n), { recursive: true, force: true });
    } else {
      meta = { ...old, hash, parts: old.parts ?? {} };
      if (srcChanged) console.log(`--adopt: sources changed (${old.hash} -> ${hash}); keeping the finished parts that are not in --redo`);
    }
  }
  for (const n of readdirSync(dir)) if (n.endsWith('.tmp.mp4')) rmSync(path.join(dir, n));
  const parts = partition(total, per, fps).map((p) => ({ ...p, f: path.join(dir, `part_${String(p.k).padStart(3, '0')}.mp4`), tries: 0 }));
  // parts of an older cut (more of them than now) must not be joined in
  for (const n of readdirSync(dir)) { const m = n.match(/^part_(\d+)\.mp4$/); if (m && +m[1] >= parts.length) { rmSync(path.join(dir, n)); delete meta.parts[+m[1]]; } }
  for (const p of parts) {
    p.samples = samplesFor(p);
    if (!existsSync(p.f)) continue;
    const rec = meta.parts[p.k];
    const hit = redo.some((r) => r.a < p.n1 / fps && r.b > p.n0 / fps);
    const moved = (rec?.n1 ?? Math.min(total, p.n0 + per)) !== p.n1; // made before the tail joined it: it ends early
    if (hit || moved || (rec && rec.samples !== p.samples)) { rmSync(p.f); delete meta.parts[p.k]; console.log(`part ${p.k}: ${hit ? 'in --redo' : moved ? 'cut changed' : 'samples changed'}, will be rendered again`); }
  }
  writeFileSync(metaFile, JSON.stringify(meta));
  const todo = parts.filter((p) => !existsSync(p.f));
  console.log(`episode ${EPISODE}: ${total} frames at ${fps} fps in ${parts.length} parts of ${per} frames (${parts.length - todo.length} done already), ${workers} workers, samples ${baseSamples}${sMap.length ? ` (map ${opt('samples-map')})` : ''}, source hash ${hash}`);
  const { url, stop } = await startVite();
  const t0 = performance.now();
  let done = 0, doneFrames = 0, failed = null, changed = false;
  const queue = [...todo];
  const childArgs = (p) => ['video', '--from', String(p.n0 / fps), '--to', String(p.n1 / fps), '--fps', String(fps), '--samples', p.samples, '--shutter', String(SHUTTER), '--crf', settings.crf, '--preset', settings.preset, '--tune', settings.tune, '--x264', settings.x264, '--noaudio', '--url', url, '--out', p.f.replace(/\.mp4$/, '.tmp.mp4'), ...(settings.only ? ['--only', settings.only] : [])];
  const runPart = (p, w) => new Promise((res) => {
    const ts = performance.now();
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...childArgs(p)], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    let tail = '';
    for (const st of [child.stdout, child.stderr]) st.on('data', (d) => { tail = (tail + d.toString()).slice(-1500); });
    child.on('close', (code) => {
      const tmp = p.f.replace(/\.mp4$/, '.tmp.mp4');
      if (code === 0 && existsSync(tmp)) {
        renameSync(tmp, p.f);
        meta.parts[p.k] = { samples: p.samples, hash, n1: p.n1 }; writeFileSync(metaFile, JSON.stringify(meta));
        done++; doneFrames += p.n1 - p.n0;
        const el = (performance.now() - t0) / 1000, rate = doneFrames / el, left = queue.length + [...running].length;
        console.log(`part ${p.k} (frames ${p.n0}-${p.n1 - 1}) done by worker ${w} in ${((performance.now() - ts) / 1000).toFixed(0)}s; ${done}/${todo.length} parts, ${rate.toFixed(2)} fps overall, eta ${(((todo.length - done) * per) / Math.max(rate, 1e-6) / 60).toFixed(0)} min`);
        if (sourceHash() !== hash) { changed = true; console.error('!! the episode sources changed during the render: stopping (parts made so far are inconsistent; start again)'); }
      } else {
        p.tries++;
        console.error(`part ${p.k} failed (exit ${code}), try ${p.tries}:\n${tail}`);
        if (p.tries < 3) queue.unshift(p); else failed = p;
      }
      res();
    });
  });
  const running = new Set();
  const drainFile = path.join(dir, '.drain'); // rq asks for a graceful stop by creating this file: the parts that are rendering finish, no new part starts, exit code 75 (the finished parts are kept)
  const draining = () => existsSync(drainFile);
  await new Promise((resolve) => {
    const pump = () => {
      while (!failed && !changed && !draining() && running.size < workers && queue.length) {
        const p = queue.shift(), w = [...Array(workers).keys()].find((i) => ![...running].some((r) => r.w === i));
        const rec = { w };
        running.add(rec);
        runPart(p, w).then(() => { running.delete(rec); pump(); });
      }
      if (!running.size && (failed || changed || draining() || !queue.length)) resolve();
    };
    pump();
  });
  stop();
  if (failed || changed) throw new Error(failed ? `part ${failed.k} failed 3 times` : 'sources changed during the render');
  if (queue.length) { console.log(`drain: stopped with ${queue.length} of ${todo.length} parts still to render (${done} finished in this run, the finished parts are kept)`); process.exit(75); }
  const n = await joinParts(dir, out);
  console.log(`joined ${n} parts into ${out} (${((performance.now() - t0) / 60000).toFixed(1)} min)`);
}

if (mode === 'hash') { console.log(JSON.stringify({ episode: EPISODE, hash: sourceHash(), legacy: sourceHash(true) })); process.exit(0); } // what fanout compares (no browser)
if (mode === 'fanout') { await fanout(); process.exit(0); }
if (mode === 'join') {
  const out = path.resolve(opt('out', path.join(EP, 'out/picture.mp4')));
  console.log(`joined ${await joinParts(out.replace(/\.mp4$/, '_parts'), out)} parts into ${out}`);
  process.exit(0);
}

const { url, stop } = await startVite();
const { browser, page, logs } = await openPage(url);
try {
  if (mode === 'stills') {
    const files = await stills(page, (opt('t') ?? '0').split(',').map(Number), path.resolve(opt('out', path.join(EP, 'out/stills'))));
    console.log(files.join('\n'));
  } else if (mode === 'sheet') {
    const out = path.resolve(opt('out', path.join(EP, 'out/sheet.png')));
    await sheet(page, opt('times').split(',').map(Number), +opt('cols', '4'), out);
    console.log(out);
  } else if (mode === 'video') {
    const dur = await page.evaluate(() => window.__pdoom.duration);
    await video(page, +opt('from', '0'), +opt('to', String(dur)), +opt('fps', '60'), path.resolve(opt('out', path.join(EP, 'out/picture.mp4'))));
  } else if (mode === 'parts') {
    // Resumable: the video in parts of --part-sec seconds, each a finished file (parts already on disk
    // are skipped), then joined without re-encoding. A run that gets cut off loses one part at most.
    const dur = await page.evaluate(() => window.__pdoom.duration);
    const fps = +opt('fps', '30'), per = Math.round(+opt('part-sec', '10') * fps);
    const total = Math.round(dur * fps);
    const out = path.resolve(opt('out', path.join(EP, 'out/picture.mp4')));
    const dir = out.replace(/\.mp4$/, '_parts');
    ensureDir(dir);
    const files = [];
    for (let n0 = 0, k = 0; n0 < total; n0 += per, k++) {
      const n1 = Math.min(total, n0 + per);
      const f = path.join(dir, `part_${String(k).padStart(2, '0')}.mp4`);
      files.push(f);
      if (existsSync(f)) { console.log(`part ${k} done already`); continue; }
      const tmp = f.replace(/\.mp4$/, '.tmp.mp4');
      console.log(`part ${k}: frames ${n0}-${n1 - 1}`);
      await video(page, n0 / fps, n1 / fps, fps, tmp);
      renameSync(tmp, f);
    }
    writeFileSync(path.join(dir, 'list.txt'), files.map((f) => `file '${f.replace(/\\/g, '/')}'`).join('\n'));
    await new Promise((res, rej) => {
      const p = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c', 'copy', '-movflags', '+faststart', out], { stdio: 'inherit' });
      p.on('close', (code) => (code === 0 ? res() : rej(new Error(`concat failed (${code})`))));
    });
    console.log(`joined ${files.length} parts into ${out}`);
  } else if (mode === 'perf') {
    const from = +opt('from', '0'), to = +opt('to', '3');
    const r = await page.evaluate(async ({ from, to, samples, shutter }) => {
      const P = window.__pdoom;
      const buf = new Uint8Array(P.width * P.height * 4);
      P.still(from);
      const ms = [];
      for (let t = from; t < to; t += 1 / 30) {
        const a = performance.now();
        P.engine.render(t, 1 / 30, false, samples, shutter);
        await P.engine.readPixelsAsync(buf);
        ms.push(performance.now() - a);
      }
      ms.sort((a, b) => a - b);
      return { n: ms.length, avg: ms.reduce((a, b) => a + b, 0) / ms.length, p95: ms[Math.floor(ms.length * 0.95)] };
    }, { from, to, samples: SAMPLES, shutter: SHUTTER });
    console.log(`frames ${r.n}  avg ${r.avg.toFixed(1)}ms  p95 ${r.p95.toFixed(1)}ms`);
  }
  if (logs.length) console.error('BROWSER LOG:\n' + logs.slice(0, 40).join('\n'));
} finally {
  await browser.close();
  stop();
}
