// GNM Head Short (theme `atelier`, a sculptor's studio): Google's real head mesh on a plinth against saturated seamless backdrops.
// The bust stays clear: headlines above the crown, controls and small print on the plinth front, captions under them. Frame 0 is a
// split portrait (porcelain | the x-ray mesh) that wipes away while a cursor drags real coefficients; an x-ray front shows eyeballs,
// teeth and tongue; the last words run into the first frame. Pure functions of time.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { FSPass, W, H, SS_TAP } from '@engine/gl';
import { F, font, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { clamp, ease, TAU } from '@engine/util';
import { CpuLayer, Stage } from '@kit/_stage';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { beats, snap, WIPE, type Scene as Sc, type TL } from '@ep/tl';
import { Head, WIPE_GLSL, loadModel, type Model } from '@ep/head';

type C = CanvasRenderingContext2D;
type St = ReturnType<GnmShort['state']>;

const BG: Record<Sc, string> = {
  hook: '#2741CF', name: '#3A27A0', ident: '#12957F', expr: '#6B2A66', smile: '#B8447F', wink: '#7E2558', pucker: '#CC5E80',
  xray: '#0E1120', free: '#5F8A6E', catch: '#4A1F27', bare: '#3D4558', browser: '#1D2A86', ask: '#2741CF',
};
/** a second backdrop colour inside a long scene, landing on that word, so something big changes at least every 3.5 s */
const FLIP: Partial<Record<Sc, ['all' | 'tongue' | 'commercial', string]>> = {
  name: ['all', '#1C6A9E'], xray: ['tongue', '#173A4A'], free: ['commercial', '#2F5E45'],
};
const RIM: Record<Sc, string> = {
  hook: '#7FA0FF', name: '#A99BFF', ident: '#7DFFD8', expr: '#FF9CE0', smile: '#FFB0E0', wink: '#FFB8D8', pucker: '#FFC9DC',
  xray: '#5CF2D0', free: '#FFE2C0', catch: '#FF9A7A', bare: '#C9D2F0', browser: '#8FB0FF', ask: '#7FA0FF',
};
/** how each backdrop arrives: a ring from the head, a sweep that carries the idea, or a hard cut on the beat */
type In = 'ring' | 'left' | 'down' | 'up' | 'cut';
const IN: Record<Sc, In> = {
  hook: 'cut', name: 'ring', ident: 'left', expr: 'cut', smile: 'cut', wink: 'cut', pucker: 'cut',
  xray: 'down', free: 'up', catch: 'cut', bare: 'down', browser: 'cut', ask: 'ring',
};
/** screen placement per scene: [cx, cy of the eye line, px per metre, push-in]. Crown = cy - 0.107 s, chin = cy + 0.118 s,
 *  plinth top = cy + 0.2 s (kept near y 1265, so the plinth front holds the controls) */
const PLACE: Record<Sc, [number, number, number, number]> = {
  hook: [495, 756, 2530, 0.025], name: [495, 756, 2530, 0.03], ident: [495, 752, 2550, 0.025], expr: [495, 752, 2550, 0.025],
  smile: [495, 682, 2900, 0.02], wink: [495, 682, 2900, 0.02], pucker: [495, 682, 2900, 0.02], xray: [495, 735, 3500, 0.04],
  free: [495, 965, 1900, 0.03], catch: [495, 756, 2530, 0.03], bare: [550, 756, 2650, 0.02], browser: [488, 612, 2400, 0.02],
  ask: [495, 756, 2530, 0],
};
const PLAN = [[3, 3, 3], [3, 3, 3], [2, 2, 2], [2, 2, 2, 1, 1, 1], [2, 3, 1, 1, 3], [2, 3, 2, 2], [2, 3, 3, 2], [3, 1, 3], [3, 3, 2]];
const KEYS: string[][] = [[], ['gnm', '3d', 'faces'], ['change'], ['change'], ['hollow', 'eyeballs', 'teeth', 'tongue'],
  ['free', 'apache', '20', 'commercial'], [], ['sliders', 'browser'], ['now']];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** captions that would only repeat what is already set big on screen are left out */
function repeats(ch: CapChunk) {
  const li = ch.words[0]!.line, w = ch.words.map((x) => norm(x.w));
  if (li === 0 || li === 6) return true;                               // the hook headline; the catch headline and chips
  if (li === 8) return !w.includes('now');                             // the question headline
  if (li === 1 && w.includes('gnm')) return true;                      // the name is the giant title
  if (li === 4 && !w.includes('tongue')) return true;                  // the x-ray headline and part labels say the rest
  if (w.length === 1 && ['smile', 'wink', 'pucker'].includes(w[0]!)) return true;
  return (li === 2 && w.includes('253')) || (li === 3 && w.includes('383')); // the giant numerals
}
const HEAVY = F.archivo(75, 900), WIDE = F.archivo(100, 900), BOLD = F.archivo(100, 700), MED = F.archivo(100, 500), MONO = F.mono(600);
const FOV = 20, TARGET_Y = 0.3, TARGET_Z = 0.03;
/** sub-pixel camera offsets, one per motion-blur sub-frame (rotated grid): anti-aliased mesh edges for free */
const JITTER = [[-0.125, -0.375], [0.375, -0.125], [0.125, 0.375], [-0.375, 0.125]];
const back = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : ease.outBack(x, 1.6));
const sine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));
/** slider j of the three on the plinth front: left edge of its track */
const trackX = (j: number) => 95 + j * 278;
const knobX = (j: number, v: number) => trackX(j) + 118 + clamp(v / 3, -1, 1) * 100;

export default class GnmShort extends Stage {
  private tl!: TL;
  private model!: Model;
  private head!: Head;
  private world = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(FOV, W / H, 0.05, 20);
  private backdrop!: FSPass;
  private bgL = new CpuLayer(W, H, 1);
  private bgKey = '';
  private chunks: CapChunk[] = [];

  override async init() {
    this.model = await loadModel();
    this.build();
  }

  build() {
    const lines = this.ctx.lyrics.lines;
    this.tl = beats(lines, this.ctx.audio.duration);
    this.head = new Head(this.model);
    this.world.add(this.head.group);
    this.backdrop = new FSPass(/* glsl */ `
      uniform vec3 colA; uniform vec3 colB; uniform int mode; uniform float prog; uniform vec2 centre; uniform float light;
      uniform vec2 shadowAt; uniform vec2 shadowR; uniform float drift; uniform vec3 edgeCol;
      ${WIPE_GLSL}
      void main() {
        vec2 p = vec2(vUv.x, 1.0 - vUv.y) * vec2(${W}.0, ${H}.0);
        float m = wipeMask(p, mode, prog, centre), edge = 0.0;
        if (prog < 1.0 && mode > 0) {
          float e = mode == 1 ? p.x - (prog * 1300.0 - 110.0 + p.y * 0.05) : mode == 2 ? p.y - (prog * 2000.0 - 40.0) : p.y - (1960.0 - prog * 2000.0);
          edge = smoothstep(10.0, 0.0, abs(e));
        }
        vec3 c = mix(colA, colB, m);
        float spot = 1.0 - smoothstep(60.0, 1100.0, length((p - centre + vec2(0.0, 70.0)) * vec2(1.0, 0.8)));
        c *= 0.66 + light * spot;
        // window light falling across the seamless sweep, and the bust's cast shadow down and to the right
        float b = dot(p, vec2(0.86, 0.5)) + drift;
        float bands = smoothstep(560.0, 640.0, b) * smoothstep(860.0, 780.0, b) + smoothstep(980.0, 1040.0, b) * smoothstep(1180.0, 1120.0, b);
        c *= 1.0 + 0.06 * bands;
        c *= 1.0 - 0.26 * (1.0 - smoothstep(0.45, 1.2, length((p - shadowAt) / shadowR)));
        c *= 1.0 - 0.18 * smoothstep(1180.0, 1920.0, p.y);
        c += edgeCol * edge * 0.45 * (1.0 - prog);
        fragColor = vec4(c, 1.0);
      }`, {
      colA: { value: new THREE.Color() }, colB: { value: new THREE.Color() }, mode: { value: 0 }, prog: { value: 1 },
      centre: { value: new THREE.Vector2(495, 750) }, light: { value: 0.5 }, shadowAt: { value: new THREE.Vector2() },
      shadowR: { value: new THREE.Vector2(1, 1) }, drift: { value: 0 }, edgeCol: { value: new THREE.Color() },
    });
    this.chunks = makeChunks(lines, this.tl.D - 0.2, { fam: WIDE, size: 72, maxW: 780, maxWords: 3, gap: 34, hold: 0.45, plan: PLAN })
      .filter((ch) => !repeats(ch));
  }

  private part(t: number) {
    const P = this.tl.parts;
    let i = 0;
    for (let k = 1; k < P.length; k++) if (t >= P[k]!.t) i = k;
    return { i, kind: P[i]!.kind, t0: P[i]!.t, t1: P[i + 1]?.t ?? this.tl.D };
  }

  /** the head's state at t: morph, pose, placement. After tl.loop the first frame shows again, so the loop has no seam. */
  private state(tt: number) {
    const tl = this.tl, D = tl.D;
    const loop = tt >= tl.loop;
    const t = loop ? tt - D : tt; // the last instants run up to frame 0 (every drift term is periodic over D)
    const part = this.part(t);
    const F_ = tl.faces;
    let k = 0;
    for (let j = 1; j < F_.length; j++) if (t >= F_[j]!.t) k = j;
    const cur = F_[k]!, prev = F_[k - 1] ?? cur;
    const dur = Math.min(cur.dur, (F_[k + 1]?.t ?? D) - cur.t);
    const mix = k === 0 ? 1 : ease.inOutCubic(clamp((t - cur.t) / Math.max(0.01, dur)));

    const Cm = tl.cam;
    let a = Cm[0]!, b = Cm[0]!;
    for (let j = 0; j < Cm.length - 1; j++) if (t >= Cm[j]!.t) { a = Cm[j]!; b = Cm[j + 1]!; }
    const u = b.t > a.t ? sine((t - a.t) / (b.t - a.t)) : 1;
    const lerp = (x: number, y: number) => x + (y - x) * u;
    const cyc = (n: number) => Math.sin((TAU * n * t) / D);
    const yaw = lerp(a.yaw, b.yaw) + 0.05 * cyc(9);
    const pitch = lerp(a.pitch, b.pitch) + 0.018 * cyc(13);
    const roll = lerp(a.roll, b.roll);

    const place = (kind: Sc, lt: number, len: number) => {
      const [cx, cy, s, push] = PLACE[kind];
      return [cx, cy, s * (1 + push * clamp(lt / Math.max(0.1, len)))] as const;
    };
    const P = tl.parts;
    let [cx, cy, s] = place(part.kind, t - part.t0, part.t1 - part.t0);
    if (part.i > 0) {
      const pk = P[part.i - 1]!;
      const [px, py, ps] = place(pk.kind, part.t0 - pk.t, part.t0 - pk.t);
      // small re-framings glide; big ones are cuts (a fast flight would render as stepped copies)
      if (Math.abs(ps - s) < 420 && Math.hypot(px - cx, py - cy) < 90) {
        const m = sine((t - part.t0) / 0.3);
        cx = px + (cx - px) * m; cy = py + (cy - py) * m; s = ps + (s - ps) * m;
      }
    }
    // on "tongue" the camera dives to the open mouth
    if (part.kind === 'xray') {
      const m = sine((t - tl.w.tongue + 0.12) / 0.42);
      cx += (495 - cx) * m; cy += (520 - cy) * m; s += (5500 - s) * m;
    }
    const eyeYaw = clamp(-yaw * 0.55, -0.32, 0.32) + 0.03 * cyc(21);
    const eyePitch = -pitch * 0.4 + 0.015 * cyc(17);
    return { t, part, from: prev.key, to: cur.key, mix, yaw, pitch, roll, eyeYaw, eyePitch, cx, cy, s, loop };
  }

  private setCamera(cx: number, cy: number, s: number) {
    const d = H / 2 / (s * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.cam.position.set(0, TARGET_Y, TARGET_Z + d);
    this.cam.lookAt(0, TARGET_Y, TARGET_Z);
    const j = SS_TAP.value >= 0 ? JITTER[SS_TAP.value]! : [0, 0];
    this.cam.setViewOffset(W, H, W / 2 - cx + j[0]!, H / 2 - cy + j[1]!, W, H);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
  }

  private project(v: THREE.Vector3): [number, number] {
    const p = v.clone().project(this.cam);
    return [((p.x + 1) / 2) * W, ((1 - p.y) / 2) * H];
  }

  /** 0..1 progress of the colour flip inside this scene, and its colour */
  private flip(kind: Sc, t: number): { col: string; k: number } | null {
    const f = FLIP[kind];
    if (!f) return null;
    const k = (t - this.tl.w[f[0]] + 0.05) / 0.25;
    return k > 0 ? { col: f[1], k: clamp(k) } : null;
  }

  /** the backdrop at st: the outgoing and incoming colours and the wipe between them (the plinth wipes with it) */
  private wipe(st: St) {
    const { part } = st, t = st.t;
    const prev = this.tl.parts[Math.max(0, part.i - 1)]!.kind;
    const how = IN[part.kind];
    const len = how === 'down' || how === 'up' ? 0.34 : how === 'left' ? 0.26 : WIPE;
    const fl = this.flip(part.kind, t);
    const p = fl ? fl.k : part.i === 0 || how === 'cut' ? 1 : clamp((t - part.t0) / len);
    const ring = !!fl || how === 'ring';
    return {
      // the previous scene ended on its flip colour, if it had one
      a: part.i === 0 || fl ? BG[part.kind] : (FLIP[prev]?.[1] ?? BG[prev]),
      b: fl ? fl.col : BG[part.kind],
      mode: ring ? 0 : how === 'left' ? 1 : how === 'down' ? 2 : 3,
      prog: p >= 1 ? 1 : ring ? ease.outQuad(p) : sine(p),
    };
  }

  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    const st = this.state(f.t), t = st.t, { part } = st;
    const u = this.backdrop.u;
    const wp = this.wipe(st);
    (u.colA!.value as THREE.Color).set(wp.a);
    (u.colB!.value as THREE.Color).set(wp.b);
    u.mode!.value = wp.mode;
    u.prog!.value = wp.prog;
    (u.edgeCol!.value as THREE.Color).set(part.kind === 'xray' ? '#35E0AE' : '#FFFFFF');
    (u.centre!.value as THREE.Vector2).set(st.cx, st.cy);
    u.light!.value = part.kind === 'free' ? 0.4 : part.kind === 'xray' ? 0.55 : 0.52;
    (u.shadowAt!.value as THREE.Vector2).set(st.cx + 0.06 * st.s, st.cy + 0.09 * st.s);
    (u.shadowR!.value as THREE.Vector2).set(0.12 * st.s, 0.19 * st.s);
    u.drift!.value = 24 * Math.sin((TAU * t) / this.tl.D);
    this.backdrop.render(this.ctx.renderer, out);
    this.drawBehind(part.kind, t, part.t0);
    if (this.bgKey !== '') this.ctx.comp.draw(this.ctx.renderer, this.bgL.texture, out);
  }

  /** type and surfaces behind the bust, redrawn only when they change */
  private drawBehind(kind: Sc, t: number, t0: number) {
    const lt = t - t0, w = this.tl.w;
    let key = '';
    let paint: ((c: C) => void) | null = null;
    if (kind === 'ident' || kind === 'expr') {
      const word = kind === 'ident' ? '253' : '383';
      const a = back(clamp((t - (kind === 'ident' ? w.n253 : w.n383) + 0.06) / 0.22));
      key = `${word}:${a.toFixed(3)}`;
      paint = (c) => {
        if (a <= 0) return;
        c.translate(490, 436); c.scale(0.7 + 0.3 * a, 0.7 + 0.3 * a);
        c.textAlign = 'center'; c.font = font(WIDE, 290);
        c.fillStyle = 'rgba(245,240,230,0.95)'; c.fillText(word, 0, 0);
      };
    } else if (kind === 'smile' || kind === 'wink' || kind === 'pucker') {
      const at = kind === 'smile' ? w.smile : kind === 'wink' ? w.wink : w.pucker;
      key = `${kind}:${Math.min(lt, 0.8).toFixed(3)}`;
      paint = (c) => this.expressionWord(c, kind, at - 0.08, t);
    } else if (kind === 'browser') {
      const a = back(clamp(lt / 0.24));
      key = `browser:${a.toFixed(3)}`;
      paint = (c) => {
        this.popFrom(c, 488, 735, 0.85 + 0.15 * a);
        c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.roundRect(72, 166, 856, 1170, 34); c.fill();
        c.fillStyle = '#FFFFFF'; c.beginPath(); c.roundRect(60, 150, 856, 1170, 34); c.fill();
        const g = c.createRadialGradient(488, 560, 40, 488, 560, 540);
        g.addColorStop(0, '#F6F9FE'); g.addColorStop(1, '#E4ECF6');
        c.fillStyle = g; c.fillRect(60, 320, 856, 590);
      };
    }
    if (paint && key !== this.bgKey) {
      this.bgL.clear();
      const c = this.bgL.ctx;
      c.save(); paint(c); c.restore();
      c.textAlign = 'left';
      this.bgL.upload();
    }
    this.bgKey = key;
  }

  /** SMILE bends into a smile, the I of WINK winks, PUCKER squeezes shut */
  private expressionWord(c: C, kind: 'smile' | 'wink' | 'pucker', t0: number, t: number) {
    const s = kind.toUpperCase(), size = Math.min(270, (270 * 800) / measure(s, HEAVY, 270));
    const n = s.length, total = measure(s, HEAVY, size);
    const squeeze = kind === 'pucker' ? 34 - 40 * sine((t - t0 - 0.12) / 0.32) : 0;
    c.font = font(HEAVY, size);
    let pre = '';
    for (let i = 0; i < n; i++) {
      const ch = s[i]!, k = clamp((t - t0 - i * 0.02) / 0.22);
      if (k > 0) {
        const mid = (n - 1) / 2, x = 490 - total / 2 + measure(pre, HEAVY, size) + (i - mid) * squeeze;
        let y = 322 + (1 - ease.outBack(k, 1.4)) * size * 0.5;
        if (kind === 'smile') y += 22 * (1 - ((i - mid) / mid) ** 2) * sine((t - t0 - 0.16) / 0.25);
        const shut = kind === 'wink' && i === 1 ? 1 - 0.5 * Math.max(0, Math.sin(Math.PI * clamp((t - t0 - 0.28) / 0.24))) : 1;
        c.save(); c.translate(x, y); c.scale(1, shut); c.translate(-x, -y);
        c.globalAlpha = clamp(k * 3);
        c.fillStyle = 'rgba(30,6,22,0.35)'; c.fillText(ch, x + 6, y + 10);
        c.fillStyle = HEX.bone; c.fillText(ch, x, y);
        c.restore();
      }
      pre += ch;
    }
  }

  private popFrom(c: C, x: number, y: number, s: number) { c.translate(x, y); c.scale(s, s); c.translate(-x, -y); }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const st = this.state(f.t), t = st.t, { kind } = st.part, h = this.head, w = this.tl.w;
    h.update({ from: st.from, to: st.to, mix: st.mix, yaw: st.yaw, pitch: st.pitch, roll: st.roll, eyeYaw: st.eyeYaw, eyePitch: st.eyePitch });
    const u = h.uniforms;
    u.uRim.value.set(RIM[kind]);
    const wp = this.wipe(st);
    u.uFrom.value.set(wp.a);
    u.uTo.value.set(wp.b);
    u.uMode.value = wp.mode;
    u.uProg.value = wp.prog;
    u.uCentre.value.set(st.cx, st.cy);
    u.uRes.value.set(out.width, out.height);
    u.uBg.value.set(wp.a).lerp(new THREE.Color(wp.b), wp.prog);
    u.uTurn.value = st.yaw;
    let scan = 10, split = 10, strip = 10, glow = 0;
    if (kind === 'hook') {
      // frame 0 shows the right half of the face as x-ray; the split wipes off the head
      const k = sine((t - 0.32) / 0.45);
      if (k < 1) { split = Math.sin(st.yaw) * 0.1 - 0.004 + k * 0.25; glow = 1; }
    }
    if (kind === 'name') {
      // the x-ray tease sweeps down and back as "one 3D model" is said
      const k = clamp((t - w.model + 0.57) / 0.8);
      if (k > 0 && k < 1) { scan = 0.42 - 0.24 * Math.sin(Math.PI * k); glow = 1; }
    }
    if (kind === 'xray') {
      const [s0, s1] = this.tl.scan;
      const k = clamp((t - s0) / (s1 - s0));
      scan = k <= 0 ? 10 : 0.42 - 0.44 * sine(k);
      glow = clamp((t - s0) / 0.5);
    }
    if (kind === 'catch') { const k = clamp((t - w.catch + 0.02) / 0.45); strip = k <= 0 ? 10 : 0.42 - 0.42 * sine(k); }
    if (kind === 'bare') strip = -10;
    h.mode(scan, split, strip);
    h.plinth.visible = kind !== 'browser';
    u.uDemo.value = kind === 'browser' ? 1 : 0;
    u.uGlow.value = glow;
    this.setCamera(st.cx, st.cy, st.s);
    const r = this.ctx.renderer;
    r.setRenderTarget(out);
    r.clearDepth();
    r.render(this.world, this.cam);
  }

  override draw(c: C, f: Frame) {
    const st = this.state(f.t), t = st.t, { kind, t0 } = st.part, lt = t - t0;
    if (kind === 'hook') { this.hookHead(c, t); this.sliders(c, st, true); }
    if (kind === 'name') this.nameCard(c, st);
    if (kind === 'ident') { this.label(c, 'IDENTITY CONTROLS', back(clamp(lt / 0.22))); this.sliders(c, st, false); }
    if (kind === 'expr' || kind === 'smile' || kind === 'wink' || kind === 'pucker') this.sliders(c, st, false, true);
    if (kind === 'expr') this.label(c, 'EXPRESSION CONTROLS', back(clamp(lt / 0.22)));
    if (kind === 'xray') this.xray(c, t, t0);
    if (kind === 'free') this.repo(c, t, lt);
    if (kind === 'catch' || kind === 'bare') this.catchCard(c, t, this.tl.parts.find((p) => p.kind === 'catch')!.t);
    if (kind === 'browser') this.browser(c, st, t, lt);
    if (kind === 'ask') this.askHead(c, t, t0);
  }

  private shadowText(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, sh = 'rgba(6,8,20,0.38)', off = 7, maxW = 840) {
    const w = measure(s, fam, size);
    const px = w > maxW ? (size * maxW) / w : size;
    c.font = font(fam, px);
    c.textAlign = 'center';
    c.fillStyle = sh; c.fillText(s, x + off * 0.6, y + off);
    c.fillStyle = col; c.fillText(s, x, y);
    c.textAlign = 'left';
  }

  /** letters rise into place one after another, clipped to their line; once set they keep drifting apart very slowly */
  private rise(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t0: number, t: number, sh = 'rgba(6,8,20,0.4)') {
    // word spaces are set a little wider: the condensed caps otherwise run "NOT A" into one word
    const spaces = (v: string) => v.split(' ').length - 1;
    const wd = measure(s, fam, size) + spaces(s) * 0.1 * size, px = wd > 840 ? (size * 840) / wd : size;
    const total = measure(s, fam, px) + spaces(s) * 0.1 * px;
    const grow = 1 + 0.018 * clamp((t - t0) / 4);
    c.save();
    c.translate(x, y - px * 0.36); c.scale(grow, grow); c.translate(-x, -(y - px * 0.36));
    c.beginPath(); c.rect(x - total / 2 - 40, y - px * 0.9, total + 80, px * 1.14); c.clip();
    c.font = font(fam, px);
    let pre = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]!, k = clamp((t - t0 - i * 0.02) / 0.26);
      if (k > 0 && ch !== ' ') {
        const dx = x - total / 2 + measure(pre, fam, px) + spaces(pre) * 0.1 * px, dy = (1 - ease.outBack(k, 1.3)) * px;
        c.fillStyle = sh; c.fillText(ch, dx + 4, y + dy + 8);
        c.fillStyle = col; c.fillText(ch, dx, y + dy);
      }
      pre += ch;
    }
    c.restore();
  }

  private pill(c: C, s: string, x: number, y: number, size: number, bg: string, fg: string, fam = WIDE) {
    const wd = measure(s, fam, size) + size * 1.1, hh = size * 1.55;
    const x0 = x - wd / 2;
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.roundRect(x0 + 5, y - hh * 0.72 + 8, wd, hh, hh / 2); c.fill();
    c.fillStyle = bg; c.beginPath(); c.roundRect(x0, y - hh * 0.72, wd, hh, hh / 2); c.fill();
    c.font = font(fam, size); c.fillStyle = fg; c.textAlign = 'center'; c.fillText(s, x, y);
    c.textAlign = 'left';
    return wd;
  }

  private hookHead(c: C, t: number) {
    this.shadowText(c, 'GOOGLE GAVE AWAY', 490, 218, 112, HEAVY, HEX.bone);
    this.shadowText(c, 'A HUMAN HEAD', 490, 352, 146, HEAVY, HEX.bone);
    const at = snap(this.tl.w.reshape - 0.12);
    const next = t >= at;
    const a = next ? back(clamp((t - at) / 0.2)) : 1;
    c.save(); this.popFrom(c, 490, 420, 0.7 + 0.3 * a);
    this.pill(c, next ? 'YOU CAN RESHAPE IT' : 'FREE 3D MODEL', 490, 436, 46, next ? HEX.signal : HEX.bone, HEX.ink);
    c.restore();
  }

  private label(c: C, s: string, a: number) {
    if (a <= 0) return;
    c.save(); this.popFrom(c, 490, 168, 0.75 + 0.25 * a);
    this.pill(c, s, 490, 186, 48, HEX.bone, HEX.ink);
    c.restore();
  }

  private nameCard(c: C, st: St) {
    const t = st.t, t0 = st.part.t0;
    this.rise(c, 'GNM HEAD', 490, 300, 180, HEAVY, HEX.bone, t0, t);
    const b = back(clamp((t - this.tl.w.gnm + 0.08) / 0.22));
    if (b > 0) {
      c.save(); this.popFrom(c, 490, 410, 0.7 + 0.3 * b);
      this.pill(c, 'GNM: say “genome”', 490, 426, 44, HEX.signal, HEX.ink);
      c.restore();
    }
  }

  /** three real coefficients of the face on screen (identity, or expression in the 383 beat); in the hook a cursor drags them */
  private sliders(c: C, st: St, cursor: boolean, expr = false) {
    const from = this.model.keys[st.from]!, to = this.model.keys[st.to]!;
    const A = expr ? from.ecoef : from.coef, B = expr ? to.ecoef : to.coef;
    const lt = st.t - st.part.t0;
    // the faders slide up when a controls beat starts, and stay put through smile / wink / pucker
    const rise = st.part.kind === 'ident' || st.part.kind === 'expr' ? ease.outCubic(clamp(lt / 0.24)) : 1;
    const val = (j: number) => A[j]! + (B[j]! - A[j]!) * st.mix;
    // the readouts follow the frame's own time (averaged motion-blur samples would smear the digits); the knobs may blur
    const q = this.state(Math.round(st.t * 30) / 30), qa = this.model.keys[q.from]!, qb = this.model.keys[q.to]!;
    const QA = expr ? qa.ecoef : qa.coef, QB = expr ? qb.ecoef : qb.coef;
    c.save(); c.translate(0, (1 - rise) * 40); c.globalAlpha = rise;
    for (let j = 0; j < 3; j++) {
      const v = val(j), x = trackX(j), k = knobX(j, v), shown = QA[j]! + (QB[j]! - QA[j]!) * q.mix;
      c.font = font(MONO, 32); c.fillStyle = HEX.bone; c.textAlign = 'center';
      c.fillText(`${shown >= 0 ? '+' : '−'}${Math.abs(shown).toFixed(2)}`, x + 118, 1314); c.textAlign = 'left';
      c.fillStyle = 'rgba(245,240,230,0.3)'; c.beginPath(); c.roundRect(x, 1346, 236, 10, 5); c.fill();
      c.fillStyle = HEX.signal; c.beginPath(); c.roundRect(Math.min(x + 118, k), 1346, Math.abs(k - x - 118), 10, 5); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.roundRect(k - 34, 1334, 68, 40, 20); c.fill();
      c.fillStyle = HEX.bone; c.beginPath(); c.roundRect(k - 36, 1330, 72, 40, 20); c.fill();
      c.fillStyle = HEX.signal; c.fillRect(k - 10, 1340, 6, 20); c.fillRect(k + 4, 1340, 6, 20);
    }
    c.restore();
    if (!cursor) return;
    const D = this.tl.drags, t = st.t;
    let i = 0;
    D.forEach((d, n) => { if (t >= d.t - 0.2) i = n; });
    const d = D[i]!, prev = i > 0 ? D[i - 1]!.slider : d.slider;
    const m = sine((t - d.t + 0.2) / 0.18);
    const x = knobX(prev, val(prev)) * (1 - m) + knobX(d.slider, val(d.slider)) * m;
    const down = t >= d.t - 0.02 && t < d.t + d.dur;
    this.pointer(c, x + 6, 1352, down ? 1.45 : 1.65);
  }

  private leader(c: C, label: string, lx: number, ly: number, px: number, py: number, a: number) {
    if (a <= 0) return;
    const wd = measure(label, WIDE, 40) + 44;
    const ex = lx < px ? lx + wd / 2 : lx - wd / 2;
    c.save(); c.globalAlpha = clamp(a * 1.5);
    c.strokeStyle = HEX.acid; c.lineWidth = 5; c.lineCap = 'round';
    const k = ease.outCubic(clamp(a));
    c.beginPath(); c.moveTo(ex, ly - 14); c.lineTo(ex + (px - ex) * k, ly - 14 + (py - ly + 14) * k); c.stroke();
    c.fillStyle = HEX.acid; c.beginPath(); c.arc(px, py, 11 * back(clamp(a * 1.2)), 0, TAU); c.fill();
    c.strokeStyle = HEX.acid; c.lineWidth = 3; c.beginPath(); c.arc(px, py, 22 * back(clamp(a)), 0, TAU); c.stroke();
    this.pill(c, label, lx, ly, 40, HEX.acid, HEX.ink);
    c.restore();
  }

  private xray(c: C, t: number, t0: number) {
    const w = this.tl.w;
    const g = c.createLinearGradient(0, 0, 0, 420);
    g.addColorStop(0, 'rgba(10,12,24,0.92)'); g.addColorStop(0.7, 'rgba(10,12,24,0.7)'); g.addColorStop(1, 'rgba(10,12,24,0)');
    c.globalAlpha = clamp((t - t0) / 0.25); c.fillStyle = g; c.fillRect(0, 0, W, 420); c.globalAlpha = 1;
    this.rise(c, 'NOT A HOLLOW MASK', 490, 228, 100, HEAVY, HEX.bone, t0 + 0.05, t, 'rgba(0,0,0,0.6)');
    c.save(); c.globalAlpha = clamp((t - t0 - 0.3) / 0.2);
    c.font = font(MONO, 40); c.textAlign = 'center'; c.fillStyle = HEX.acid; c.fillText('one mesh · 17,821 vertices', 490, 304); c.textAlign = 'left';
    c.restore();
    const eye = this.project(this.head.centre('iris', -1));
    const teeth = this.project(this.head.centre('teeth', 1));
    const tongue = this.project(this.head.centre('tongue'));
    const at = (x: number) => clamp((t - x + 0.05) / 0.3);
    this.leader(c, 'EYEBALLS', 190, 470, eye[0], eye[1], at(w.eyeballs));
    this.leader(c, 'TEETH', 795, 1235, teeth[0] + 14, teeth[1] - 4, at(w.teeth));
    this.leader(c, 'TONGUE', 200, 1290, tongue[0], tongue[1] + 4, at(w.tongue));
  }

  private card(c: C, x: number, y: number, w: number, h: number, r: number, col: string = HEX.bone) {
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.roundRect(x + 8, y + 14, w, h, r); c.fill();
    c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  }

  /** a balance, the icon repository pages put beside a licence */
  private scales(c: C, x: number, y: number) {
    c.strokeStyle = '#1F2328'; c.lineWidth = 4.5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x + 24, y); c.lineTo(x + 24, y + 39);
    c.moveTo(x + 13, y + 39); c.lineTo(x + 35, y + 39);
    c.moveTo(x + 7, y + 7); c.lineTo(x + 41, y + 7);
    for (const p of [x + 7, x + 41]) { c.moveTo(p, y + 7); c.lineTo(p - 8, y + 24); c.lineTo(p + 8, y + 24); c.lineTo(p, y + 7); }
    c.stroke();
  }

  private repo(c: C, t: number, lt: number) {
    const w = this.tl.w, t0 = t - lt;
    this.rise(c, 'FREE', 490, 318, 250, HEAVY, HEX.bone, t0 + 0.12, t, 'rgba(12,30,18,0.35)');
    const d = clamp((lt - 0.08) / 0.2);
    c.save(); this.popFrom(c, 490, 522, 0.92 + 0.08 * ease.outCubic(d)); c.globalAlpha = d;
    this.card(c, 90, 368, 800, 318, 28, '#FFFFFF');
    c.strokeStyle = '#1F2328'; c.lineWidth = 5; c.beginPath(); c.roundRect(130, 398, 34, 44, 6); c.stroke();
    c.beginPath(); c.moveTo(141, 398); c.lineTo(141, 442); c.stroke();
    c.fillStyle = '#0969DA'; c.font = font(MED, 46); c.fillText('google / ', 186, 436);
    const gw = measure('google / ', MED, 46);
    c.font = font(WIDE, 46); c.fillText('GNM', 186 + gw, 436);
    this.tag(c, 'ILLUSTRATION', 640, 420);
    c.fillStyle = '#D0D7DE'; c.fillRect(130, 458, 720, 2);
    const stars = '★ 10.5k stars', lic = 'Apache-2.0 license';
    c.fillStyle = '#1F2328'; c.font = font(WIDE, 54); c.fillText(stars, 140, 534);
    c.fillText(lic, 204, 616);
    this.scales(c, 142, 576);
    c.fillStyle = '#59636E'; c.font = font(MED, 28); c.fillText('github.com/google/GNM · as of 28 Dec 2026', 130, 666);
    // box the stars and the licence as they are said
    const ring = (text: number, y: number, k: number) => {
      if (k <= 0) return;
      const wd = text + 44, len = 2 * wd + 82;
      c.strokeStyle = HEX.signal; c.lineWidth = 7; c.lineCap = 'round';
      c.setLineDash([len * ease.outCubic(k), len]);
      c.beginPath(); c.roundRect(118, y - 54, wd, 72, 36); c.stroke();
      c.setLineDash([]);
    };
    ring(measure(stars, WIDE, 54), 534, clamp((t - w.free + 0.1) / 0.3));
    ring(204 - 140 + measure(lic, WIDE, 54), 616, clamp((t - w.apache + 0.08) / 0.3));
    c.restore();
    const cm = back(clamp((t - w.commercial + 0.06) / 0.2));
    if (cm > 0) {
      c.save(); c.translate(690, 705); c.rotate(-0.07); c.scale(0.6 + 0.4 * cm, 0.6 + 0.4 * cm); c.translate(-690, -705);
      this.pill(c, 'commercial use OK', 690, 716, 34, HEX.signal, HEX.ink);
      c.restore();
    }
  }

  private tag(c: C, s: string, x: number, y: number) {
    const wd = measure(s, BOLD, 28) + 32;
    c.fillStyle = 'rgba(20,22,31,0.86)'; c.beginPath(); c.roundRect(x, y - 28, wd, 42, 10); c.fill();
    c.fillStyle = HEX.bone; c.font = font(BOLD, 28); c.fillText(s, x + 16, y + 3);
  }

  private catchCard(c: C, t: number, t0: number) {
    const w = this.tl.w;
    const a = clamp((t - t0) / 0.16);
    c.save(); this.popFrom(c, 490, 220, 1 + 0.25 * (1 - ease.outCubic(a))); c.globalAlpha = a;
    this.pill(c, 'THE CATCH', 490, 232, 66, '#E8503C', '#FFFFFF');
    c.restore();
    if (t >= w.shape - 0.08) this.rise(c, 'SHAPE ONLY', 490, 410, 140, HEAVY, HEX.bone, w.shape - 0.08, t);
    const chip = (label: string, x: number, at: number) => {
      const k = back(clamp((t - at + 0.05) / 0.2));
      if (k <= 0) return;
      const size = 40, wd = measure(label, WIDE, size) + 112, x0 = x - wd / 2;
      c.save(); this.popFrom(c, x, 1340, 0.6 + 0.4 * k);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(x0 + 5, 1315, wd, 66, 33); c.fill();
      c.fillStyle = HEX.bone; c.beginPath(); c.roundRect(x0, 1307, wd, 66, 33); c.fill();
      c.strokeStyle = '#D8412F'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x0 + 31, 1328); c.lineTo(x0 + 55, 1352); c.moveTo(x0 + 55, 1328); c.lineTo(x0 + 31, 1352); c.stroke();
      c.font = font(WIDE, size); c.fillStyle = HEX.ink; c.fillText(label, x0 + 80, 1354);
      c.restore();
    };
    chip('NO SKIN COLOUR', 318, w.colour);
    chip('NO HAIR', 742, w.hair);
  }

  /** the project page's demo, as it is laid out there (its tabs, view buttons, slider names and -3 .. 3 range) */
  private browser(c: C, st: St, t: number, lt: number) {
    const a = back(clamp(lt / 0.24)), accent = '#2478D0';
    c.save(); this.popFrom(c, 488, 735, 0.85 + 0.15 * a);
    c.fillStyle = '#E4E1DA'; c.beginPath(); c.roundRect(60, 150, 856, 100, [34, 34, 0, 0]); c.fill();
    ['#EC6A5E', '#F4BF4F', '#61C554'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(108 + i * 42, 200, 14, 0, TAU); c.fill(); });
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.roundRect(250, 170, 626, 60, 30); c.fill();
    c.fillStyle = '#1F2328'; c.font = font(MED, 32); c.fillText('google.github.io/GNM/head', 284, 211);
    c.font = font(WIDE, 38); c.textAlign = 'center'; c.fillText('Real-Time Parametric Exploration', 488, 300); c.textAlign = 'left';
    ['Solid', 'X-Ray', 'Cutaway'].forEach((s, i) => {
      const x = 576 + i * 106, on = i === 0;
      c.fillStyle = on ? accent : 'rgba(255,255,255,0.9)'; c.beginPath(); c.roundRect(x, 850, i === 2 ? 116 : 98, 44, 10); c.fill();
      c.fillStyle = on ? '#FFFFFF' : '#41506A'; c.font = font(BOLD, 24); c.textAlign = 'center'; c.fillText(s, x + (i === 2 ? 58 : 49), 880);
    });
    c.textAlign = 'left';
    c.fillStyle = '#FFFFFF'; c.fillRect(60, 910, 856, 370);
    c.beginPath(); c.roundRect(60, 1270, 856, 50, [0, 0, 34, 34]); c.fill();
    [['Identity', '10'], ['Expression', '21'], ['Pose', '10']].forEach(([s, n], i) => {
      const x = 96 + i * 270;
      c.font = font(WIDE, 32); c.fillStyle = i === 0 ? accent : '#59636E'; c.fillText(s!, x, 962);
      c.font = font(BOLD, 24); c.fillStyle = '#8A94A6'; c.fillText(n!, x + measure(s!, WIDE, 32) + 10, 962);
      if (i === 0) { c.fillStyle = accent; c.fillRect(x, 976, measure(s!, WIDE, 32), 6); }
    });
    c.fillStyle = '#E1E6EF'; c.fillRect(60, 982, 856, 2);
    const A = this.model.keys[st.from]!.coef, B = this.model.keys[st.to]!.coef;
    const q = this.state(Math.round(st.t * 30) / 30), QA = this.model.keys[q.from]!.coef, QB = this.model.keys[q.to]!.coef;
    const handle: [number, number][] = [];
    for (let i = 0; i < 4; i++) {
      const v = A[i]! + (B[i]! - A[i]!) * st.mix, shown = QA[i]! + (QB[i]! - QA[i]!) * q.mix;
      const y = 1032 + i * 68;
      c.fillStyle = '#1F2328'; c.font = font(MONO, 30); c.fillText(`Head PC ${i + 1}`, 96, y + 10);
      c.fillStyle = '#D9DEE8'; c.beginPath(); c.roundRect(300, y - 6, 450, 12, 6); c.fill();
      const x = 525 + clamp(v / 3, -1, 1) * 225;
      c.fillStyle = accent; c.beginPath(); c.roundRect(Math.min(525, x), y - 6, Math.abs(x - 525), 12, 6); c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x, y, 21, 0, TAU); c.fill();
      c.strokeStyle = accent; c.lineWidth = 7; c.stroke();
      c.fillStyle = '#59636E'; c.textAlign = 'right'; c.fillText(`${shown > 0.005 ? '+' : ''}${shown.toFixed(2)}`, 884, y + 10); c.textAlign = 'left';
      handle.push([x, y]);
    }
    c.restore();
    this.tag(c, 'ILLUSTRATION', 660, 140);
    c.save(); c.globalAlpha = clamp((lt - 0.2) / 0.2) * 0.9;
    c.font = font(BOLD, 30); c.fillStyle = HEX.bone; c.textAlign = 'center'; c.fillText('the web demo shows the leading controls', 488, 1378);
    c.restore(); c.textAlign = 'left';
    const w = this.tl.w;
    const k1 = sine((t - w.drag + 0.15) / 0.28), k2 = sine((t - w.yourself + 0.12) / 0.22);
    let x = 860 + (handle[0]![0] - 860) * k1, y = 1340 + (handle[0]![1] - 1340) * k1;
    x += (handle[1]![0] - x) * k2; y += (handle[1]![1] - y) * k2;
    this.pointer(c, x + 4, y + 6, 1.4);
  }

  private pointer(c: C, x: number, y: number, s: number) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#FFFFFF'; c.strokeStyle = '#111111'; c.lineWidth = 3; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 46); c.lineTo(12, 35); c.lineTo(20, 54); c.lineTo(29, 50); c.lineTo(20, 32); c.lineTo(35, 32); c.closePath();
    c.fill(); c.stroke();
    c.restore();
  }

  private askHead(c: C, t: number, t0: number) {
    this.rise(c, 'WHICH FACE', 490, 262, 140, HEAVY, HEX.bone, t0, t);
    this.rise(c, 'WOULD YOU MAKE?', 490, 388, 108, HEAVY, HEX.signal, t0 + 0.12, t);
  }

  override top(c: C, f: Frame) {
    const st = this.state(f.t), t = st.t;
    if (!st.loop) {
      const [s0, s1] = this.tl.sub;
      // the card fades where it stands: its built-in drop would cross the last caption
      const out = ease.inCubic(clamp((t - s1) / 0.35));
      if (t >= s0) subscribe(c, t, s0, s1, { x: 490, y: 1330 - out * 160 * 0.78, s: 0.78 });
      this.captions(c, t);
    }
  }

  private captions(c: C, t: number) {
    let li = 0;
    drawCaps(c, this.chunks, t, {
      cx: 490, y: 1468, rise: 18,
      before: (_ctx, _box, chunk) => { li = chunk.words[0]!.line; },
      word: (ctx, d) => {
        const key = KEYS[li]?.includes(norm(d.s)) ?? false;
        ctx.globalAlpha = d.a;
        ctx.font = font(WIDE, d.size);
        if (key && d.state !== 'future') {
          const pad = d.size * 0.14;
          const pop = d.state === 'on' ? 1 + 0.06 * (1 - clamp(d.age / 0.15)) : 1;
          ctx.save(); ctx.translate(d.x + d.w / 2, d.y - d.size * 0.34); ctx.scale(pop, pop); ctx.translate(-(d.x + d.w / 2), -(d.y - d.size * 0.34));
          ctx.fillStyle = HEX.signal; ctx.beginPath(); ctx.roundRect(d.x - pad, d.y - d.size * 0.86, d.w + pad * 2, d.size * 1.14, d.size * 0.3); ctx.fill();
          ctx.fillStyle = HEX.ink; ctx.fillText(d.s, d.x, d.y);
          ctx.restore();
        } else {
          ctx.lineJoin = 'round'; ctx.lineWidth = d.size * 0.13; ctx.strokeStyle = 'rgba(14,16,28,0.75)'; ctx.strokeText(d.s, d.x, d.y);
          ctx.fillStyle = HEX.bone; ctx.fillText(d.s, d.x, d.y);
        }
        ctx.globalAlpha = 1;
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const st = this.state(f.t), t = st.t, w = this.tl.w;
    const hit = [w.smile, w.wink, w.pucker, w.shape].reduce((a, h) => Math.max(a, t >= h ? Math.pow(0.5, (t - h) / 0.08) : 0), 0);
    return { exposure: 1, bloom: 0.18, bloomThreshold: 0.92, halation: 0.06, ca: 0.4, grain: 0.03, vignette: 0.2, hud: 0, zoom: 1 + 0.01 * hit };
  }
}
