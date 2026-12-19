// perf.mjs: where does a frame of the Stellarium Short spend its CPU? Opens the page like render-node.mjs and times frames (1 sample) with parts of the 3D scene switched off.
// The cost is the CPU seconds of the browser's whole process tree (/proc), so a loaded machine does not blur it.
//   EPISODE=2026-12-19-stellarium-short python3 ~/hermes-run/bin/runslot -- node episodes/2026-12-19-stellarium-short/tools/perf.mjs [t=10] [samples=1]
import { chromium } from '/home/tgdev/hermes-run/Hermes/Motion_as_kit/app/node_modules/playwright-core/index.mjs';
import { spawn } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { rmSync, readdirSync, readFileSync } from 'node:fs';

const APP = '/home/tgdev/hermes-run/Hermes/Motion_as_kit/app';
const EPISODE = process.env.EPISODE;
const T0 = +(process.argv[2] ?? 10), SAMPLES = +(process.argv[3] ?? 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((res, rej) => { const s = createNetServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
const reachable = async (u) => { try { return (await fetch(u, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };

const cpuOfTree = (root) => {
  const kids = new Map();
  for (const d of readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
    try {
      const st = readFileSync(`/proc/${d}/stat`, 'utf8'), f = st.slice(st.lastIndexOf(')') + 2).split(' ');
      const ppid = +f[1];
      if (!kids.has(ppid)) kids.set(ppid, []);
      kids.get(ppid).push(+d);
    } catch {}
  }
  let tot = 0; const stack = [root];
  while (stack.length) {
    const p = stack.pop();
    try { const st = readFileSync(`/proc/${p}/stat`, 'utf8'), f = st.slice(st.lastIndexOf(')') + 2).split(' '); tot += (+f[11] + +f[12]) / 100; } catch {}
    for (const k of kids.get(p) ?? []) stack.push(k);
  }
  return tot;
};

const port = await freePort();
const cache = path.join(tmpdir(), `vite-cache-perf-${process.pid}`);
const vite = spawn(process.execPath, [path.join(APP, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: APP, stdio: 'ignore', env: { ...process.env, PDOOM_NO_HMR: '1', VITE_CACHE_DIR: cache, EPISODE } });
const url = `http://127.0.0.1:${port}`;
for (let i = 0; i < 600 && !(await reachable(url)); i++) await sleep(100);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(`${url}/?export=1`);
  await page.waitForFunction(() => window.__pdoom?.ready || window.__pdoom?.error, null, { timeout: 240000 });
  const pid = process.pid;   // the browser is our child (the idle vite server is too: it adds nothing to a delta)
  const frames = (t0, n, samples) => page.evaluate(async ({ t0, n, samples }) => {
    const P = window.__pdoom, buf = new Uint8Array(P.width * P.height * 4);
    for (let i = 0; i < n; i++) { P.engine.render(t0 + i * 0.033, 1 / 30, false, samples, 0.5); await P.engine.readPixelsAsync(buf); }
  }, { t0, n, samples });
  const measure = async (label, n = 3) => {
    await frames(T0, 1, SAMPLES);   // settle
    const c0 = cpuOfTree(pid), w0 = Date.now();
    await frames(T0 + 0.1, n, SAMPLES);
    const c1 = cpuOfTree(pid), w1 = Date.now();
    console.log(`${label.padEnd(44)} ${(((c1 - c0) / n)).toFixed(2)} cpu-s/frame   (${((w1 - w0) / n / 1000).toFixed(2)} s wall)`);
  };
  const toggle = (fn) => page.evaluate(fn);
  await page.evaluate((t) => window.__pdoom.still(t), T0);
  await frames(T0, 2, SAMPLES);
  await measure('baseline');
  await toggle(() => { window.__pdoom.engine.loaded.get('main').scene.wheel.scene.visible = false; });
  await measure('3D hidden (engine post + 2D layer only)');
  await toggle(() => { const w = window.__pdoom.engine.loaded.get('main').scene.wheel; w.scene.visible = true; w.lamp.castShadow = false; });
  await measure('3D, no shadow casting');
  await toggle(() => { const w = window.__pdoom.engine.loaded.get('main').scene.wheel; w.lamp.castShadow = true; const d = w.scene.children.find((o) => o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters.width === 60); d.visible = false; });
  await measure('3D, desk hidden');
  await toggle(() => { const w = window.__pdoom.engine.loaded.get('main').scene.wheel; const d = w.scene.children.find((o) => o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters.width === 60); d.visible = true; w.dust.visible = false; w.ink.mesh.visible = false; w.glint.mesh.visible = false; w.guide.mesh.visible = false; });
  await measure('3D, dust + ribbons hidden');
  await toggle(() => {
    const w = window.__pdoom.engine.loaded.get('main').scene.wheel;
    w.dust.visible = true; w.ink.mesh.visible = true; w.glint.mesh.visible = true; w.guide.mesh.visible = true;
    w.scene.traverse((o) => { const m = o.material; if (m) for (const k of ['map', 'bumpMap']) if (m[k] && m[k].anisotropy > 1) { m[k].anisotropy = 1; m[k].needsUpdate = true; } });
  });
  await frames(T0, 2, SAMPLES);
  await measure('3D, anisotropy 1 everywhere');
  await toggle(() => {
    const w = window.__pdoom.engine.loaded.get('main').scene.wheel;
    w.scene.traverse((o) => { if (o.material && o.material.map && o.geometry?.type === 'CircleGeometry') o.visible = false; });
  });
  await measure('3D, anisotropy 1, paper disc hidden');
} finally {
  await browser.close();
  vite.kill();
  try { rmSync(cache, { recursive: true, force: true }); } catch {}
}
