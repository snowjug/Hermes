// The Liquid Glass UI video (theme `foil`, see foil.ts): a trading-card pack. Beats (times from the voice; every one is anchored to a spoken word through take()):
//   0      hook: "Buttons that bend light. Twenty free React components made of glass, and one has an arrow that melts." A glass pill turns into a lens over a giant word and the
//          README's import line; then the blue MERGE button shows its arrow droplet melting (the open loop). Full frame, live glass.
//   6-8    the camera pulls back: that was the art window of the title card.     8-14  a foil pack tears open, five verb cards fan out and flip
//   14-42  PRESS / MERGE / TRAVEL / DRAG / HOLD: the card lifts, the camera pushes into its art window = the live glass demo, pulls back, the card goes to the pile
//   42-48  "five of twenty": the wall of all 21 cards; RISE, ARRIVE and SPIN pop forward with a live mini recreation
//   48-59  install: a frosted glass terminal (shadcn command, the files, the UI SDK note), MIT stamp, the star counter
//   59-79  the catch: the card flipped to its back; five stamped rows      79-88  the five verbs, the title card, the subscribe card
// Everything on the demos is a recreation from the docs (tag ILLUSTRATION); numbers come from batch/liquidglass/FACTS.md.
import * as THREE from 'three';
import { W, makeRT, FSPass } from '@engine/gl';
import type { LineBatch } from '@engine/lines';
import type { Frame, PostOverrides } from '@engine/scene';
import { font, measure, fitSize } from '@engine/type';
import { ease, clamp, lerp, hash } from '@engine/util';
import { subscribe } from '@kit/_subscribe';
import { Stage } from '@kit/_stage';
import { sparks } from '@kit/_ui';
import type { CapChunk } from '@kit/_caps';
import { DemoRig, type Demo } from '@ep/demo';
import { GlassLayer, sstep, type GlassShape } from '@ep/glass';
import { HookDemo, ActionDemo, ASH, BONE, GOLD, PINK, TEAL, MONOB, MONO, DISPN, DISP, SANS, SANSM, L } from '@ep/demos';
import { TabsDemo, SlideDemo, CardDemo } from '@ep/demos2';
import { PressDemo } from '@ep/demos3';
import { RiseDemo, ToastDemo, ReelDemo } from '@ep/demos4';
import { ART_C, FoilCard, makeTable, makeDust, paintBack, paintArt, tex, foilCaps, drawFoilCaps, tagChip, type CardSpec } from '@ep/foil';
import { FoilPack } from '@ep/pack';
import { poseAt, sortKeys, P0, eIO, eO, eOB, eOQ, type Pose, type PK } from '@ep/pose';

// ------------------------------------------------------------------ the set (README order; one verb each)
const SET: CardSpec[] = [
  { name: 'PRESS', comp: 'GlassButton', num: '01/21', sdk: true, lines: ['Swells under the pointer', 'and bends the page behind it'], nameSize: 128 },
  { name: 'MERGE', comp: 'GlassActionButton', compSize: 40, num: '02/21', sdk: false, lines: ['The arrow is a droplet that', 'melts into the button'] },
  { name: 'TRAVEL', comp: 'GlassTabs', num: '03/21', sdk: true, lines: ['The selection is a lens', 'that bends the labels'], nameSize: 128 },
  { name: 'FLOW', comp: 'GlassBadge', num: '04/21', sdk: false, lines: ['One-word badge with its text', 'flowing through the glass'] },
  { name: 'DRAG', comp: 'GlassSlideToConfirm', compSize: 36, num: '05/21', sdk: false, lines: ['Drag the glass thumb', 'to the end to confirm'] },
  { name: 'HOLD', comp: 'GlassCard', num: '06/21', sdk: false, lines: ['A frosted card whose rim', 'bends what slides behind'] },
  { name: 'SHARE', comp: 'GlassButtonGroup', compSize: 40, num: '07/21', sdk: true, lines: ['Related actions in one', 'body of glass'], nameSize: 128 },
  { name: 'OPEN', comp: 'GlassDropdownMenu', compSize: 40, num: '08/21', sdk: true, lines: ['Menu of actions that swells', 'out of its button'] },
  { name: 'UNFOLD', comp: 'GlassPopover', num: '09/21', sdk: true, lines: ['Small surface its button', 'unfolds into'], nameSize: 128 },
  { name: 'GROW', comp: 'GlassMenu', num: '10/21', sdk: true, lines: ['Menu its button grows into,', 'on any side'] },
  { name: 'RISE', comp: 'GlassDialog', num: '11/21', sdk: true, lines: ['Pane of frosted glass that', 'rises over the page'] },
  { name: 'PART', comp: 'GlassAccordion', num: '12/21', sdk: true, lines: ['Tiles of glass that part', 'to let one open'] },
  { name: 'ARRIVE', comp: 'GlassToaster', num: '13/21', sdk: true, lines: ['Toasts of frosted glass', 'that pile up and swipe away'], nameSize: 128 },
  { name: 'SPIN', comp: 'GlassDateReel', num: '14/21', sdk: true, lines: ['Date and time wheels that', 'turn like a drum'] },
  { name: 'TURN', comp: 'sweepPage', num: '15/21', sdk: false, foot: 'A FUNCTION · NO PACKAGES', lines: ['A page that turns behind', 'a wave of colour'] },
  { name: 'SLIDE', comp: 'RangeSlider', num: '16/21', sdk: true, lines: ['Range slider whose pill', 'opens into a wide lens'] },
  { name: 'FLIP', comp: 'Switch', num: '17/21', sdk: true, lines: ['On/off switch whose knob', 'swells into clear glass'] },
  { name: 'TICK', comp: 'Checkbox', num: '18/21', sdk: true, lines: ['Checkbox under a cap', 'of clear glass'] },
  { name: 'FIND', comp: 'GlassSearch', num: '19/21', sdk: true, lines: ['Search that looks in', 'several layers at once'] },
  { name: 'TYPE', comp: 'GlassInput', num: '20/21', sdk: true, lines: ['Text field of frosted glass', 'with a droplet clear button'] },
  { name: 'STRETCH', comp: 'GlassSelect', num: '21/21', sdk: true, lines: ['Select whose list swells', 'out of its button'], nameSize: 140 },
];
const TITLE: CardSpec = { name: 'LIQUID GLASS', comp: 'UI · MIT LICENSE', num: 'SET', sdk: false, foot: 'REACT 19 · TAILWIND V4 · @/ ALIAS', nameSize: 118, lines: ['Glass components for React,', 'drawn in WebGL2.'] };
const VERB = { press: 0, merge: 1, travel: 2, drag: 4, hold: 5 } as const;
type VerbKey = keyof typeof VERB;
const ORDER: VerbKey[] = ['press', 'merge', 'travel', 'drag', 'hold'];
const POPS = [10, 12, 13]; // RISE, ARRIVE, SPIN: the wall cards that get a live mini recreation
/** how long each pop-up card stays big (s after its 0.4 s rise) */
const POP_HOLD = [1.1, 1.0, 0.9];
/** issue #112 as of 18 Dec 2026 (open): flip to false, use script.json fallback_112 and re-run the voice if it closes before posting */
const ISSUE_OPEN = true;
/** the camera starts pulling back from the hook to the title card here (the music's first drop is bar 4 = 6.507 s) */
const TPB = 6.4;

const FAN = (i: number): Partial<Pose> => ({ x: (i - 2) * 2.15, y: -0.55 - 0.09 * Math.abs(i - 2), z: -0.3 + i * 0.02, rz: -(i - 2) * 0.085, s: 0.64, ry: 0 });
const HAND = (i: number): Partial<Pose> => ({ x: (i - 2) * 2.0, y: -4.6, z: -0.3 + i * 0.02, rz: -(i - 2) * 0.06, s: 0.8, ry: 0 });
const PILE = (k: number): Partial<Pose> => ({ x: -4.6 + 0.1 * k, y: -2.15 + 0.12 * k, z: -1.4 - 0.1 * k, rz: 0.28 + 0.035 * k, s: 0.5, ry: 0.1 });
const WALL = (i: number): Partial<Pose> => ({ x: ((i % 7) - 3) * 1.46, y: 0.13 + (1 - Math.floor(i / 7)) * 1.9, z: 0, rx: 0, rz: 0, s: 0.37 });
const ROW = (n: number): Partial<Pose> => ({ x: (n - 2) * 1.78, y: -1.75, z: -0.2, rx: 0, rz: 0, ry: 0, s: 0.36 });

// the camera looks at (x, y) of the z = 0 plane from distance z (fov 35); the art window fills the frame (slightly overscanned) at z = ART_Z
const OS = 1.06, ART_Z = 1.4464 / (2 * Math.tan((35 / 2) * Math.PI / 180)) / OS, HERO_Z = 10, WALL_Z = 12.6;

/**
 * Camera motion blur. The engine averages a few sharp sub-frames, so a whip of 100+ px per frame comes out as stepped copies.
 * Each sub-frame is therefore smeared along the camera's own path over its slice of the 180-degree shutter (30 fps): the average of the slices is a continuous streak.
 * The picture is treated as the z = 0 plane (what the cards and the table are). A slice is one sample's share of the shutter, so it needs the samples the render uses:
 * SAMPLES_AT mirrors the rq --samples-map of the redo ("5-10:4,10-15:5,15-20:8,15-45:4,30-35:8,35-40:8"); only the parts with camera moves matter.
 */
const SAMPLES_AT = (t: number) => ((t >= 15 && t < 20) || (t >= 30 && t < 40) ? 8 : 4);
const CAM_F = 540 / Math.tan((35 / 2) * Math.PI / 180);
const BLUR_FRAG = /* glsl */ `
uniform sampler2D src;
uniform vec2 uS;   // the picture's scale at the start and the end of the slice, relative to this sub-frame
uniform vec2 uD0;  // its shift (uv) at the start
uniform vec2 uD1;  // and at the end
uniform int uTaps;
void main() {
  vec2 p = vUv - 0.5;
  vec4 acc = vec4(0.0);
  for (int j = 0; j < 24; j++) {
    if (j >= uTaps) break;
    float u = (float(j) + 0.5) / float(uTaps);
    acc += texture(src, 0.5 + p * mix(uS.x, uS.y, u) + mix(uD0, uD1, u));
  }
  fragColor = acc / float(uTaps);
}`;

/** the terminal's glass panel (screen px) */
const TERM = { x: 960, y: 398, w: 1580, h: 540 };

export default class LGVideo extends Stage {
  three = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(35, W / 1080, 0.1, 200);
  table = makeTable();
  dust!: THREE.ShaderMaterial;
  pack!: FoilPack;
  rig!: DemoRig;
  /** a second rig for the next verb's demo, which starts while the previous one is still pulling out (they must not share a render target) */
  rig2!: DemoRig;
  minis: DemoRig[] = [];
  hook!: HookDemo;
  /** the title card's art during the sign-off: the same button, pressed again, melts and deploys */
  endDemo!: ActionDemo;
  demos!: Record<VerbKey, Demo>;
  miniDemos: Demo[] = [];
  /** each verb beat: lift start, push-in (start, end), pull-out (start, end); the demo clock starts with the push-in */
  beat!: Record<VerbKey, { lift: number; push0: number; push1: number; pull0: number; pull1: number }>;
  popAt: number[] = [];
  posters: Record<string, THREE.WebGLRenderTarget> = {};
  sceneRT = makeRT(W, 1080);
  blurRT = makeRT(W, 1080, { depthBuffer: false });
  blur = new FSPass(BLUR_FRAG, { src: { value: null }, uS: { value: new THREE.Vector2(1, 1) }, uD0: { value: new THREE.Vector2() }, uD1: { value: new THREE.Vector2() }, uTaps: { value: 4 } });
  glass = new GlassLayer(W, 1080, 4);
  title!: FoilCard;
  catchCard!: FoilCard;
  cards: FoilCard[] = [];
  chunks: CapChunk[] = [];
  tr: Record<string, PK[]> = {};
  camK: [number, { x: number; y: number; z: number }, ((x: number) => number)?][] = [];
  tTear = 11.1;
  tb = 11.4;
  /** when each catch row is stamped */
  rowT: number[] = [];
  /** word times used by the 2D layers */
  A: Record<string, number> = {};

  build() {
    const T = (q: string, specs: [string, string, number?][]) => this.take(q, specs.map(([k, w, n]) => [k, w, n ?? 0] as [string, string, number]));
    T('Buttons that bend light', [['bend', 'bend'], ['light', 'light'], ['twenty0', 'twenty'], ['arrow0', 'arrow'], ['melts0', 'melts']]);
    T("It's called Liquid", [['called', 'called'], ['liquid1', 'liquid'], ['glass1', 'glass'], ['ui1', 'ui'], ['every', 'every'], ['named', 'named'], ['here', 'here'], ['five1', 'five']]);
    T('Press: the button', [['press2', 'press'], ['swells', 'swells'], ['and2', 'and'], ['behind2', 'behind']]);
    T('Merge: that arrow', [['merge', 'merge'], ['droplet', 'droplet'], ['press3', 'press'], ['melts3', 'melts'], ['deploying', 'deploying'], ['deployed', 'deployed']]);
    T('Travel: in the tabs', [['travel', 'travel'], ['slides', 'slides'], ['passes', 'passes']]);
    T('Drag: pull the glass', [['drag', 'drag'], ['pull', 'pull'], ['confirm', 'confirm'], ['let', 'let'], ['early', 'early'], ['springs', 'springs']]);
    T('Hold: a frosted card', [['hold', 'hold'], ['rim', 'rim']]);
    T('five of twenty', [['five7', 'five'], ['twenty7', 'twenty'], ['dialogs', 'dialogs'], ['toasts', 'toasts'], ['wheels', 'wheels'], ['drum', 'drum']]);
    T("It isn't an npm", [['npm', 'npm'], ['package', 'package'], ['command', 'command'], ['files', 'files'], ['yours', 'yours'], ['mit8', 'mit'], ['seven', 'seven'], ['stars', 'stars'], ['months', 'months']]);
    T('Now the catch', [['catch', 'catch'], ['react9', 'react'], ['tailwind9', 'tailwind'], ['vue', 'vue'], ['svelte', 'svelte'], ['solid', 'solid'], ['angular', 'angular'], ['sixteen', 'sixteen'], ['beta9', 'beta'], ['uisdk', 'ui'], ['issue', 'issue'], ['switch', 'switch'], ['checkbox', 'checkbox'], ['slider', 'slider'], ['webgl', 'webgl'], ['maintainer', 'maintainer'], ['agrees', 'agrees'], ['one9', 'one'], ['person', "person's"]]);
    T("that's Liquid Glass", [['p10', 'press'], ['m10', 'merge'], ['t10', 'travel'], ['d10', 'drag'], ['h10', 'hold'], ['thats10', "that's"], ['subscribe', 'subscribe'], ['day', 'day']]);

    this.dust = makeDust(this.three);
    this.pack = new FoilPack(this.three);
    this.rig = new DemoRig();
    this.rig2 = new DemoRig();
    this.minis = [new DemoRig(960, 540), new DemoRig(960, 540), new DemoRig(960, 540)];
    const s = (k: string, d = 0) => this.s(k, d);
    this.tTear = s('named', -0.2);
    this.tb = this.tTear + 0.3;
    this.beat = {
      press: { lift: 14.3, push0: 14.85, push1: 15.5, pull0: 18.5, pull1: 19.1 },
      merge: { lift: 18.55, push0: 19.1, push1: 19.75, pull0: 25.5, pull1: 26.1 },
      travel: { lift: 25.65, push0: 26.15, push1: 26.75, pull0: 31.45, pull1: 32.0 },
      drag: { lift: 31.75, push0: 32.2, push1: 32.75, pull0: 35.85, pull1: 36.4 },
      hold: { lift: 36.1, push0: 36.6, push1: 37.15, pull0: 41.55, pull1: 42.1 },
    };
    const B = this.beat;
    const tease = new ActionDemo({ cx: 960, cy: 560, s: 3.4, T: { hover: s('arrow0', -0.5), press: s('arrow0', 0.05), merged: s('melts0', 0.7), pending: 999, success: 999 } });
    this.hook = new HookDemo(0, tease, 4.1, s('twenty0', 0.36));
    this.endDemo = new ActionDemo({ s: 6, T: { hover: 0.35, press: s('p10') - 78.3, merged: s('m10') + 0.45 - 78.3, pending: s('h10') - 78.3 - 0.1, success: s('thats10') + 0.1 - 78.3 } });
    this.demos = {
      press: new PressDemo({ hover: s('swells', -0.15) - B.press.push0, press: s('and2', -0.15) - B.press.push0, release: this.le(2) - 0.1 - B.press.push0 }),
      merge: new ActionDemo({ s: 3.6, T: { hover: s('droplet', -0.15) - B.merge.push0, press: s('press3') - B.merge.push0, merged: s('melts3', 0.7) - B.merge.push0, pending: s('deploying', -0.1) - B.merge.push0, success: s('deployed') - B.merge.push0 } }),
      travel: new TabsDemo({ T: { click: s('slides', -0.2) - B.travel.push0, depart: s('slides', -0.05) - B.travel.push0, arrive: s('passes', -0.2) - B.travel.push0 } }),
      drag: new SlideDemo({ T: { grab: 0.4, end: 1.1, sent: 1.6, reset: 1.9, grab2: 2.45, release2: 2.95 } }),
      hold: new CardDemo(s('rim', -0.6) - B.hold.push0, this.le(6) - B.hold.push0 + 0.35),
    };
    this.miniDemos = [new RiseDemo(), new ToastDemo(), new ReelDemo()];
    this.popAt = [s('dialogs', -0.15), s('toasts', -0.15), s('wheels', -0.3)];

    // posters: each demo's first frame, for the card while it is not the live one
    const r = this.ctx.renderer, comp = this.ctx.comp;
    const poster = (name: string, rig: DemoRig, demo: Demo, t: number) => {
      const rt = makeRT(rig.w / 2, rig.h / 2, { depthBuffer: false });
      comp.draw(r, rig.render(r, comp, demo, t), rt, { mode: 'replace', premult: false });
      this.posters[name] = rt;
    };
    poster('title', this.rig, this.hook, 6.6);
    const posterT: Record<VerbKey, number> = { press: 1.0, merge: 0.5, travel: 0.3, drag: 0.2, hold: 0.8 };
    for (const k of ORDER) poster(k, this.rig, this.demos[k], posterT[k]);
    POPS.forEach((idx, i) => poster(`pop${idx}`, this.minis[i]!, this.miniDemos[i]!, 2.4));

    // the cards
    const back = paintBack();
    const backT = [tex(back.back), tex(back.mask, false)];
    const cb = paintBack('THE CATCH', 'READ THIS FIRST');
    const catchT = [tex(cb.back), tex(cb.mask, false)];
    this.title = new FoilCard(TITLE, backT, 0, this.three, this.posters.title!.texture, 2);
    this.title.u.uBandK!.value = 0.35; // the name is foil-masked: keep the specular band from bleaching it
    this.title.u.uFoil!.value = 0.85; // and a touch darker, so the pastel end of the name keeps its contrast on the cream stock
    this.catchCard = new FoilCard(TITLE, catchT, 30, this.three, this.posters.title!.texture, 1);
    const verbOf = (i: number) => (Object.keys(VERB) as VerbKey[]).find((k) => VERB[k] === i);
    this.cards = SET.map((spec, i) => {
      const v = verbOf(i);
      const art = v ? this.posters[v]!.texture : POPS.includes(i) ? this.posters[`pop${i}`]!.texture : tex(paintArt(i + 3));
      return new FoilCard(spec, backT, i + 1, this.three, art, v || POPS.includes(i) ? 1 : 0.5);
    });
    this.buildTracks();
    this.chunks = foilCaps(this.ctx.lyrics.lines, this.ctx.end, []);
    const a = this.A;
    a.mit = s('mit8'); a.seven = s('seven'); a.stars = s('stars'); a.months = s('months');
  }

  /** every card's pose over time, and the camera */
  buildTracks() {
    const B = this.beat, tb = this.tb, s = (k: string, d = 0) => this.s(k, d);
    const end = this.ctx.end;
    // the title card: hero while the demo plays and the camera pulls back, then it leaves up and to the left; it comes back for the sign-off.
    // poseAt() blends a key only from the key right before it, so the glow pulses live on their own tracks (a glow key inside a pose track
    // squeezes every other field's move into the gap before it).
    const lin = (x: number) => x;
    this.tr.title = sortKeys([
      [0, { ...P0, ry: 0 }], [TPB, { ry: 0 }], [7.2, { ry: -0.12 }], [8.0, { ry: 0.08 }], [8.4, { ry: 0.0 }], [8.6, {}],
      // a small dip before it leaves (anticipation), then up and to the left while the pack rises
      [8.7, { y: -0.18, s: 1.03, rz: -0.02 }, eIO], [9.05, { x: -7.5, y: 3.8, z: -0.6, rz: 0.35, s: 0.5, ry: 0.3 }, eIO], [9.5, { vis: false }],
      [78.9, { x: 0, y: 6, z: 0, rz: 0.2, s: 0.8, vis: true, ry: 0 }], [79.8, { x: 0, y: 0.85, rz: 0, s: 0.8, ry: 0 }, eO], [end, { ry: -0.12 }, lin],
    ]);
    // the card lights up on each word of its name, and breathes on the last bar lines of the music (83.06, 85.13, 87.20)
    this.tr.titleGlow = sortKeys([
      [0, { glow: 0 }],
      [s('liquid1', -0.05), { glow: 0 }], [s('liquid1', 0.15), { glow: 0.14 }, eO], [s('glass1', 0.1), { glow: 0.07 }], [s('glass1', 0.2), { glow: 0.14 }, eO],
      [s('ui1', 0.1), { glow: 0.08 }], [s('ui1', 0.2), { glow: 0.18 }, eO], [s('ui1', 0.9), { glow: 0 }, eO],
      ...[83.06, 85.13, 87.2].flatMap((bt): PK[] => [[bt - 0.05, { glow: 0 }], [bt + 0.15, { glow: 0.12 }, eO], [bt + 0.9, { glow: 0 }, eO]]),
    ]);
    // the catch card: drops in from above, flips to its back, drifts slowly, and lights up each time a row is stamped
    const rowT = [s('react9', -0.35), s('vue', -0.4), s('sixteen', -0.35), s('issue', -0.6), s('one9', -0.25)];
    this.rowT = rowT;
    const CATCH_Y = 0.55;
    this.tr.catch = sortKeys([
      [0, { ...P0, vis: false }], [58.9, { x: -3.5, y: 6, z: 0, rz: 0.25, s: 0.95, ry: 0, vis: true }],
      [59.9, { x: -3.5, y: CATCH_Y, rz: -0.04, ry: Math.PI }, eOB], [78.6, { ry: Math.PI + 0.12 }, lin], [79.4, { x: -9, y: CATCH_Y, rz: 0.3, ry: Math.PI + 0.3, vis: false }, eIO],
    ]);
    this.tr.catchGlow = sortKeys([
      [0, { glow: 0 }],
      ...rowT.flatMap((rt): PK[] => [[rt, { glow: 0 }], [rt + 0.2, { glow: 0.5 }, eO], [rt + 0.8, { glow: 0 }, eO]]),
    ]);
    const dim: PK[] = [[48.2, { alpha: 1 }], [48.9, { alpha: 0.28 }], [55.0, { alpha: 0.28 }], [55.6, { alpha: 0.12 }], [58.9, { alpha: 0.12 }], [59.3, { alpha: 0, vis: false }]];
    // the five verb cards: burst out of the pack face down, fan out, flip face up on "Here are five", then one by one to the hero spot and onto the pile; later into the wall
    ORDER.forEach((v, n) => {
      const b = B[v], idx = VERB[v];
      const flip = s('here', -0.30) + n * 0.10;
      const ks: PK[] = [
        [0, { ...P0, vis: false }],
        [tb - 0.01, { x: 0, y: 0.2, z: -0.08, s: 0.5, ry: Math.PI, rz: 0, vis: true }],
        [tb + 0.4 + n * 0.04, { x: (n - 2) * 0.25, y: 2.6, z: -0.05, s: 0.56, ry: Math.PI, rz: -(n - 2) * 0.05 }, eO],
        [tb + 1.15 + n * 0.05, { ...FAN(n), ry: Math.PI }, eOB],
        [flip, {}], [flip + 0.55, { ry: 0 }, eOB],
      ];
      if (n > 0) ks.push([B.press.lift - 0.1, FAN(n)], [B.press.lift + 0.5, HAND(n), eIO], [b.lift, HAND(n)]);
      else ks.push([b.lift, FAN(n)]);
      ks.push([b.push0 - 0.05, { x: 0, y: 0, z: 0, rz: 0, rx: 0, ry: 0, s: 1 }, eO]);
      ks.push([b.pull0, {}]);
      ks.push([b.pull1 + 0.25, PILE(n), eIO]);
      ks.push([42.1 + n * 0.04, PILE(n)], [42.8 + n * 0.04, { ...WALL(idx), ry: 0 }, eOB]);
      ks.push(...dim);
      // the sign-off: each verb card pops up in its row on its word
      const tw = s(['p10', 'm10', 't10', 'd10', 'h10'][n]!);
      ks.push([tw - 0.5, { ...ROW(n), y: -6, alpha: 0, vis: true, s: 0.28 }], [tw, { ...ROW(n), alpha: 1, s: 0.41, glow: 0.45 }, eOB], [tw + 0.45, { s: 0.36, glow: 0 }, eO]);
      ks.push([s('subscribe', -0.4), {}], [s('subscribe', -0.05), { y: -1.2, s: 0.36, alpha: 0 }, eIO]);
      this.tr[v] = sortKeys(ks);
    });
    // the other 16 + the three that pop: they are dealt out of the pile into the wall (the pop-ups first)
    const rest = this.cards.map((_, i) => i).filter((i) => !Object.values(VERB).includes(i as 0));
    this.cards.forEach((c, i) => {
      void c;
      if (Object.values(VERB).includes(i as 0)) return;
      const pi = POPS.indexOf(i), rank = pi >= 0 ? pi : POPS.length + rest.filter((j) => !POPS.includes(j)).indexOf(i);
      const t0 = 42.12 + rank * 0.028;
      const ks: PK[] = [[0, { ...P0, vis: false }], [t0 - 0.01, { ...PILE(4), z: -1.92 - 0.004 * rank, ry: Math.PI, s: 0.3, vis: true }], [t0 + 0.65, { ...WALL(i), ry: 0 }, eOB]];
      if (pi >= 0) {
        const tp = this.popAt[pi]!, px = [-1.2, 1.2, 0][pi]!, hold = POP_HOLD[pi]!;
        ks.push([tp - 0.01, { ...WALL(i) }], [tp + 0.4, { x: px, y: 0, z: 2.2, s: 1.05, rz: 0.03 * (pi - 1), ry: 0 }, eOB], [tp + 0.4 + hold, {}], [tp + 0.4 + hold + 0.45, { ...WALL(i) }, eIO]);
      }
      ks.push(...dim);
      this.tr[`w${i}`] = sortKeys(ks);
    });
    // camera
    const heroY = 0, ART_Y = ART_C[1], HERO = { x: 0, y: heroY, z: HERO_Z }, ART = { x: 0, y: ART_Y, z: ART_Z };
    // the title moment: the camera rises off the hook window onto the card's name while the voice says it, then pulls back for the pack
    const TITLE_A = { x: 0, y: 1.31, z: 3.3 }, TITLE_B = { x: 0, y: 1.35, z: 2.95 };
    const eSine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
    const eOS = (x: number) => Math.sin(x * Math.PI / 2); // out-sine: starts at the sine's peak speed, never faster (the outQuart moves started at 2.5x that)
    const ck: typeof this.camK = [[0, ART], [TPB, ART], [6.95, TITLE_A, eSine], [7.95, TITLE_B, eSine], [8.55, HERO, eSine]];
    // the pack: a slow dolly in while it turns, punched back out by the tear
    ck.push([this.tTear - 0.05, { x: 0, y: heroY, z: 8.9 }, eSine], [this.tTear + 0.4, HERO, eO]);
    // five pushes into the demos and five pulls out; the move is not the same every time
    const pushE: Record<VerbKey, (x: number) => number> = { press: eSine, merge: eSine, travel: eOS, drag: eSine, hold: eOS };
    const pullE: Record<VerbKey, (x: number) => number> = { press: eSine, merge: eSine, travel: eSine, drag: eOS, hold: eSine };
    for (const v of ORDER) {
      const b = B[v];
      ck.push([b.push0, HERO]);
      // HOLD lands with a small overshoot in z and settles; the other pushes arrive straight
      if (v === 'hold') ck.push([b.push1, { ...ART, z: ART_Z * 0.96 }, pushE[v]], [b.push1 + 0.3, ART, eSine]);
      else ck.push([b.push1, ART, pushE[v]]);
      ck.push([b.pull0, ART], [v === 'drag' ? b.pull1 - 0.15 : b.pull1, HERO, pullE[v]]);
    }
    // the wall (a slow truck), the terminal (a slow dolly in behind the glass), the catch and the sign-off (a creeping push)
    ck.push([43.0, { x: -0.35, y: -0.1, z: WALL_Z }], [48.2, { x: 0.35, y: -0.1, z: 13.1 }, eSine], [49.0, { x: 0.35, y: -0.25, z: 13.1 }, eSine], [58.9, { x: -0.3, y: -0.25, z: 12.0 }, eSine], [60.3, HERO, eIO],
      [78.6, { x: -0.1, y: 0, z: 9.5 }, lin], [79.9, HERO, eIO], [87.4, { x: 0, y: 0, z: 9.4 }, eSine]);
    this.camK = ck.sort((p, q) => p[0] - q[0]);
  }

  camAt(t: number) {
    const ks = this.camK;
    if (t <= ks[0]![0]) return ks[0]![1];
    for (let i = 1; i < ks.length; i++) {
      const [tk, p, fn] = ks[i]!;
      if (t <= tk) {
        const [t0, q] = ks[i - 1]!;
        const u = (fn ?? eIO)(clamp((t - t0) / Math.max(1e-6, tk - t0)));
        return { x: lerp(q.x, p.x, u), y: lerp(q.y, p.y, u), z: Math.exp(lerp(Math.log(q.z), Math.log(p.z), u)) };
      }
    }
    return ks[ks.length - 1]![1];
  }

  // ------------------------------------------------------------------ which demos are live (a card shows its live demo; the others show their posters)
  lives(t: number): { rig: DemoRig; demo: Demo; t: number; card: FoilCard }[] {
    const out: { rig: DemoRig; demo: Demo; t: number; card: FoilCard }[] = [];
    if (t < 8.95) out.push({ rig: this.rig, demo: this.hook, t, card: this.title });
    if (t >= 78.2) out.push({ rig: this.rig2, demo: this.endDemo, t: t - 78.3, card: this.title });
    ORDER.forEach((v, n) => {
      const b = this.beat[v];
      if (t >= b.lift && t < b.pull1 + 0.35) out.push({ rig: n % 2 ? this.rig2 : this.rig, demo: this.demos[v], t: Math.max(0, t - b.push0), card: this.cards[VERB[v]]! });
    });
    POPS.forEach((idx, i) => {
      const tp = this.popAt[i]!;
      if (t >= tp - 0.05 && t < tp + 0.4 + POP_HOLD[i]! + 0.6) out.push({ rig: this.minis[i]!, demo: this.miniDemos[i]!, t: Math.max(0, t - tp), card: this.cards[idx]! });
    });
    return out;
  }

  override bg(_f: Frame, _out: THREE.WebGLRenderTarget) {}

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, r = this.ctx.renderer, comp = this.ctx.comp;
    const lives = this.lives(t);
    const texOf = new Map<FoilCard, THREE.Texture>();
    for (const l of lives) texOf.set(l.card, l.rig.render(r, comp, l.demo, l.t));
    if (t < TPB) {
      // the hook is the title card's art window seen full frame (with the same slight overscan as the card view), easing out from a slight push
      const kz = lerp(0.955, 1, ease.outCubic(clamp(t / TPB))) / OS;
      comp.draw(r, texOf.get(this.title)!, out, { mode: 'replace', premult: false, scale: [kz, kz], offset: [0, 0] });
      return;
    }
    this.table.u.uTime!.value = t;
    const c = this.camAt(t);
    (this.table.u.uPan!.value as THREE.Vector2).set(c.x * 0.1, c.y * 0.1);
    this.table.render(r, this.sceneRT);
    // poses
    const verbCards = ORDER.map((v) => ({ c: this.cards[VERB[v]]!, ks: this.tr[v]! }));
    const others = this.cards.map((c, i) => ({ c, ks: this.tr[`w${i}`] })).filter((o): o is { c: FoilCard; ks: PK[] } => !!o.ks);
    const all = [{ c: this.title, ks: this.tr.title! }, { c: this.catchCard, ks: this.tr.catch! }, ...verbCards, ...others];
    // while a pop-up is big, the rest of the wall steps back
    const popFocus = Math.max(0, ...POPS.map((_, i) => { const he = this.popAt[i]! + 0.4 + POP_HOLD[i]!; return sstep(this.popAt[i]!, this.popAt[i]! + 0.35, t) * (1 - sstep(he + 0.05, he + 0.45, t)); }));
    const wallWin = t > 42.9 && t < 48.4;
    for (const o of all) {
      const p = poseAt(t, o.ks);
      const back = wallWin && o.c !== this.title && o.c !== this.catchCard && !POPS.some((idx) => this.cards[idx] === o.c) ? 1 - 0.45 * popFocus : 1;
      // the catch card gives a small nudge on every stamp and drifts a little
      let px = p.x, prz = p.rz;
      if (o.c === this.catchCard) {
        let kick = 0;
        for (const rt of this.rowT) { const d = t - rt - 0.18; if (d > 0) kick += Math.exp(-d * 9) * Math.sin(d * 40); }
        prz += 0.02 * kick; px += 0.04 * Math.sin(t * 0.23);
      }
      o.c.pose({ x: px, y: p.y, z: p.z, rx: p.rx, ry: p.ry, rz: prz, s: p.s, vis: p.vis && p.alpha > 0.004 });
      const glow = o.c === this.title ? poseAt(t, this.tr.titleGlow!).glow : o.c === this.catchCard ? poseAt(t, this.tr.catchGlow!).glow : p.glow;
      o.c.u.uTime!.value = t; o.c.u.uGlow!.value = glow; o.c.u.uAlpha!.value = p.alpha * back;
      o.c.shadowK = clamp(0.35 + 0.12 * p.z, 0.18, 0.7);
    }
    // art: the live demo on its card, the poster elsewhere
    this.title.art = texOf.get(this.title) ?? this.posters.title!.texture;
    this.catchCard.art = this.posters.title!.texture;
    for (const v of ORDER) { const cd = this.cards[VERB[v]]!; cd.art = texOf.get(cd) ?? this.posters[v]!.texture; }
    for (const idx of POPS) { const cd = this.cards[idx]!; cd.art = texOf.get(cd) ?? this.posters[`pop${idx}`]!.texture; }
    this.packPose(t);
    const swayK = sstep(8.5, 9.4, t), sway = 0.12 * swayK;
    this.cam.position.set(c.x + sway * Math.sin(t * 0.4), c.y + sway * Math.cos(t * 0.33), c.z);
    this.cam.lookAt(c.x, c.y, 0);
    this.cam.rotateZ(0.004 * swayK * Math.sin(t * 0.31));
    this.dust.uniforms.uTime!.value = t;
    r.setRenderTarget(this.sceneRT);
    r.clearDepth();
    this.render3d(this.three, this.cam, this.sceneRT);
    // the glass pass (the terminal's frosted panel) over the 3D picture, which is smeared along the camera's path while the camera whips
    this.glass.render(r, comp, this.camBlur(t) ? this.blurRT.texture : this.sceneRT.texture, this.glassShapes(t), out);
  }

  /** sceneRT -> blurRT, smeared along the camera's path during this sub-frame's slice of the shutter; false (nothing done) while the camera is nearly still */
  camBlur(t: number): boolean {
    const h = 0.5 / (30 * SAMPLES_AT(t)) / 2, c = this.camAt(t), a = this.camAt(t - h), b = this.camAt(t + h), px = CAM_F / c.z;
    const s0 = a.z / c.z, s1 = b.z / c.z;
    const x0 = (a.x - c.x) * px, y0 = (a.y - c.y) * px, x1 = (b.x - c.x) * px, y1 = (b.y - c.y) * px;
    // longest streak on screen (the corner is 1100 px from the centre)
    const len = Math.abs(s1 - s0) * 1100 + Math.hypot(x1 - x0, y1 - y0);
    if (len < 1.5) return false;
    const u = this.blur.u;
    u.src!.value = this.sceneRT.texture;
    (u.uS!.value as THREE.Vector2).set(s0, s1);
    (u.uD0!.value as THREE.Vector2).set(x0 / W, y0 / 1080);
    (u.uD1!.value as THREE.Vector2).set(x1 / W, y1 / 1080);
    u.uTaps!.value = Math.min(24, Math.max(4, Math.ceil(len / 1.5)));
    this.blur.render(this.ctx.renderer, this.blurRT);
    return true;
  }

  /** the pack: rises in while the title card leaves, turns and glints, wiggles, tears open (the strip peels off, light bursts out), then sinks away */
  packPose(t: number) {
    const tTear = this.tTear;
    if (t < 8.3 || t > tTear + 1.9) { this.pack.pose(t, { x: 0, y: -9, z: 0, rz: 0, s: 1, tear: 0, alpha: 0, flash: 0 }); return; }
    const arr = eOB(clamp((t - 8.5) / 0.75));
    let y = lerp(-6.5, 0, arr), rz = lerp(-0.4, 0.03, arr);
    const turn = Math.sin(clamp((t - 9.2) / (tTear - 0.4 - 9.2)) * Math.PI) * 0.5 * (t < tTear ? 1 : 0);
    const wig = clamp((t - (tTear - 0.2)) / 0.1) * (1 - clamp((t - tTear) / 0.05));
    rz += 0.04 * Math.sin((t - tTear) * 70) * wig; y += 0.05 * wig + 0.04 * Math.sin(t * 2.1);
    const sink = eIO(clamp((t - (tTear + 0.9)) / 0.75));
    y = lerp(y, -6.5, sink);
    const tear = eO(clamp((t - tTear) / 0.5));
    const flash = clamp((t - (tTear + 0.05)) / 0.9);
    this.pack.pose(t, { x: 0, y, z: 0, rz: rz + 0.2 * sink, ry: turn, s: 1, tear, alpha: 1 - clamp((t - (tTear + 1.3)) / 0.4), flash: flash > 0 && flash < 1 ? flash : 0 });
  }

  glassShapes(t: number): GlassShape[] {
    const k = sstep(48.2, 48.75, t) * (1 - sstep(58.9, 59.3, t));
    if (k <= 0.002) return [];
    return [{ x: TERM.x, y: TERM.y + (1 - k) * 40, w: TERM.w, h: TERM.h, r: 38, bezel: 30, thick: 54, frost: 0.9, tint: L('#120B1F'), tintA: 0.5, veil: 0.03, mag: 1.0, disp: 0.05, spec: 0.8, fres: 0.12, mirror: 0.4, shadow: 0.55, shadowY: 30, shadowBlur: 80, alpha: k }];
  }

  override lines(X: LineBatch, f: Frame) {
    const t = f.t;
    if (t > this.tTear - 0.05 && t < this.tTear + 1.1) {
      const v = new THREE.Vector3(0, 2.0, 0.2).project(this.cam);
      const x = (v.x * 0.5 + 0.5) * W, y = (1 - (v.y * 0.5 + 0.5)) * 1080;
      sparks(X, t, this.tTear + 0.02, x, y, [1.0, 0.62, 0.85], { n: 70, seed: 3, spread: 1.4, boost: 2.8, fall: 520 });
      sparks(X, t, this.tTear + 0.1, x, y, [1.0, 0.85, 0.45], { n: 50, seed: 8, spread: 1.0, boost: 2.4, fall: 420 });
    }
    if (t > this.A.mit! && t < this.A.mit! + 0.9) sparks(X, t, this.A.mit! + 0.05, 470, 735, [1.0, 0.85, 0.5], { n: 40, seed: 5, spread: 0.8, boost: 2.2, fall: 300 });
  }

  // ------------------------------------------------------------------ the 2D layer
  /** 1 while a cream card sweeps under the top-left chip (the middle of every push and every pull), with short ramps; the first push starts its ramp at 15.0 s, where the 5 s part begins */
  crossing(t: number): number {
    let w = 0;
    for (const v of ORDER) {
      const b = this.beat[v];
      w = Math.max(w, sstep(b.push0 + 0.15, b.push0 + 0.3, t) * (1 - sstep(b.push1 - 0.05, b.push1 + 0.1, t)), sstep(b.pull0 - 0.05, b.pull0 + 0.1, t) * (1 - sstep(b.pull1 - 0.1, b.pull1 + 0.05, t)));
    }
    return w;
  }

  override draw(c: CanvasRenderingContext2D, f: Frame) {
    const t = f.t, s = (k: string, d = 0) => this.s(k, d);
    // ILLUSTRATION chip: on whenever recreated glass is on screen (not during the catch)
    const chipA = (1 - sstep(58.7, 59.0, t) + sstep(78.5, 78.8, t)) * (1 - sstep(8.0, 8.2, t) * (1 - sstep(8.95, 9.25, t))) * (1 - 0.3 * sstep(9.3, 9.9, t)) * (1 - 0.4 * this.crossing(t));
    const CH_A = 'ILLUSTRATION · GLASS LOOK RECREATED', CH_B = 'ILLUSTRATION · RECREATED FROM THE DOCS', CH_C = 'ILLUSTRATION';
    const seq: [number, string][] = [[0, CH_A], [9.1, CH_B], [41.9, CH_C], [48.4, CH_A]];
    let ci = 0;
    for (let i = 0; i < seq.length; i++) if (t >= seq[i]![0] - 0.15) ci = i;
    const cu = ci === 0 ? 1 : clamp((t - (seq[ci]![0] - 0.15)) / 0.3);
    if (ci > 0 && cu < 1) tagChip(c, seq[ci - 1]![1], 96, 56, chipA * (1 - cu));
    tagChip(c, seq[ci]![1], 96, 56, chipA * cu);
    this.wallLabel(c, t);
    this.terminal(c, t);
    this.catchRows(c, t);
    void s;
  }

  /** where each docs page credit shows: from just before the card's push until the pull-out starts, never two at once */
  srcTags(c: CanvasRenderingContext2D, t: number) {
    const B = this.beat;
    const wins: [number, number, string, number?][] = [
      [B.press.lift + 0.45, B.press.pull1 - 0.3, 'DOCS · /docs/button'], [B.merge.lift + 0.45, B.merge.pull1 - 0.3, 'DOCS · /docs/action-button'],
      [B.travel.lift + 0.45, B.travel.pull1 - 0.3, 'DOCS · /docs/tabs'], [B.drag.lift + 0.45, B.drag.pull1 - 0.3, 'DOCS · /docs/slide-to-confirm (usage example)'],
      [B.hold.lift + 0.45, B.hold.pull1 - 0.3, 'DOCS · /docs/card'], [42.4, 48.3, 'README · THE SET: 20 COMPONENTS + THE sweepPage FUNCTION', 894],
    ];
    for (const [a, b, label, y] of wins) { const k = sstep(a, a + 0.3, t) * (1 - sstep(b - 0.3, b, t)); if (k > 0.01) this.srcTag(c, label, k, y ?? 868); }
  }

  srcTag(c: CanvasRenderingContext2D, label: string, a: number, y = 868) {
    c.save(); c.globalAlpha = a; c.font = font(MONO, 22); c.letterSpacing = '3px';
    const w = measure(label, MONO, 22, 3) + 44;
    c.fillStyle = 'rgba(15,10,24,0.62)'; c.beginPath(); c.roundRect(W / 2 - w / 2, y, w, 40, 20); c.fill();
    c.textAlign = 'center'; c.fillStyle = 'rgba(251,244,230,0.92)';
    c.fillText(label, W / 2 + 1.5, y + 27); c.letterSpacing = '0px'; c.restore();
  }

  wallLabel(c: CanvasRenderingContext2D, t: number) {
    const k = sstep(43.2, 43.8, t) * (1 - sstep(47.6, 48.1, t));
    if (k < 0.01) return;
    const a = '20 COMPONENTS', b = '+ 1 FUNCTION', gap = 30;
    const wa = measure(a, DISPN, 60), wb = measure(b, DISPN, 60), x0 = W / 2 - (wa + gap + wb) / 2;
    // each half rises in on its own (out-back, 0.12 s apart); a gold sweep runs through the second half once
    const rise = (t0: number): [number, number] => { const u = clamp((t - t0) / 0.45), e = 1 + 2.5 * (u - 1) ** 3 + 1.5 * (u - 1) ** 2; return [(1 - e) * 24, clamp(u * 2)]; };
    const [dya, aa] = rise(43.15), [dyb, ab] = rise(43.27);
    c.save(); c.textAlign = 'left'; c.font = font(DISPN, 60);
    c.globalAlpha = k * aa; c.fillStyle = BONE; c.fillText(a, x0, 116 + dya);
    c.globalAlpha = k * ab; c.fillStyle = GOLD; c.fillText(b, x0 + wa + gap, 116 + dyb);
    const sw = clamp((t - 43.8) / 0.6);
    if (sw > 0 && sw < 1) {
      c.save(); c.beginPath(); c.rect(x0 + wa + gap - 4, 40, wb + 8, 100); c.clip();
      const gx = x0 + wa + gap - 120 + (wb + 240) * sw, g = c.createLinearGradient(gx - 90, 0, gx + 90, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalCompositeOperation = 'source-atop'; c.globalAlpha = k; c.fillStyle = g; c.fillText(b, x0 + wa + gap, 116); c.restore();
    }
    c.restore();
  }

  /** install: the frosted terminal's text, the files, the UI SDK note, the MIT stamp and the star counter */
  terminal(c: CanvasRenderingContext2D, t: number) {
    const k = sstep(48.2, 48.75, t) * (1 - sstep(58.9, 59.3, t));
    if (k < 0.01) return;
    const s = (q: string, d = 0) => this.s(q, d);
    const x0 = TERM.x - TERM.w / 2, y0 = TERM.y - TERM.h / 2 + (1 - k) * 40;
    c.save(); c.globalAlpha = k; c.textBaseline = 'alphabetic';
    // window dots and title
    [PINK, GOLD, TEAL].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x0 + 50 + i * 34, y0 + 46, 9, 0, Math.PI * 2); c.fill(); });
    c.font = font(MONO, 22); c.letterSpacing = '4px'; c.textAlign = 'center'; c.fillStyle = ASH; c.fillText('TERMINAL', TERM.x, y0 + 54); c.letterSpacing = '0px'; c.textAlign = 'left';
    // "It isn't an npm package": a dim "npm install" is typed, then struck out on "package" under a NO PACKAGE stamp
    const FS = 36, npm = 'npm install';
    const tA = s('npm', -0.15), nA = Math.ceil(npm.length * clamp((t - tA) / 0.5));
    c.font = font(MONOB, FS);
    c.save(); c.globalAlpha *= 0.62; c.fillStyle = GOLD; c.fillText('$', x0 + 50, y0 + 118); c.fillStyle = BONE; c.fillText(npm.slice(0, nA), x0 + 90, y0 + 118); c.restore();
    const ks = clamp((t - s('package', -0.05)) / 0.25);
    if (ks > 0) { c.strokeStyle = '#FF7A7A'; c.lineWidth = 6; c.beginPath(); c.moveTo(x0 + 80, y0 + 105); c.lineTo(x0 + 80 + (measure(npm, MONOB, FS) + 24) * ease.outCubic(ks), y0 + 105); c.stroke(); }
    const tst = (t - s('package', 0.1)) / 0.3;
    if (tst > 0) {
      const sc = tst < 0.75 ? lerp(1.9, 0.94, ease.outCubic(tst / 0.75)) : lerp(0.94, 1, clamp((tst - 0.75) / 0.25));
      c.save(); c.translate(x0 + 536, y0 + 112); c.rotate(-0.07); c.scale(sc, sc); c.globalAlpha *= clamp(tst * 2);
      c.strokeStyle = '#FF7A7A'; c.lineWidth = 5; c.beginPath(); c.roundRect(-158, -36, 316, 72, 14); c.stroke();
      c.fillStyle = '#FF7A7A'; c.font = font(DISPN, 42); c.textAlign = 'center'; c.fillText('NO PACKAGE', 0, 15); c.restore();
    }
    // the command, typed on "one command copies the files": the tool, then the registry address
    const cmd1 = 'npx shadcn@4.24.1 add', cmd2 = 'https://liquidglass.onemorethink.dev/r/liquid-glass.json';
    const tk = clamp((t - (s('command', -0.15))) / (s('files', 0.2) - s('command', -0.15)));
    const n = Math.ceil((cmd1.length + 1 + cmd2.length) * tk);
    const l1 = cmd1.slice(0, Math.min(n, cmd1.length)), l2 = cmd2.slice(0, Math.max(0, n - cmd1.length - 1));
    c.font = font(MONOB, FS);
    if (tk > 0) { c.fillStyle = GOLD; c.fillText('$', x0 + 50, y0 + 184); c.fillStyle = BONE; c.fillText(l1, x0 + 90, y0 + 184); if (l2) c.fillText(l2, x0 + 90, y0 + 230); }
    if (tk > 0 && (tk < 1 || Math.floor(t * 3) % 2 === 0)) {
      const cy = l2 ? y0 + 230 : y0 + 184, cx = x0 + 90 + measure(l2 || l1, MONOB, FS) + 4;
      c.fillStyle = GOLD; c.fillRect(cx, cy - 28, 18, 38);
    }
    // what the command does (README, registry): two lines
    const a2 = sstep(s('files', 0.3), s('files', 0.7), t);
    if (a2 > 0.01) {
      c.save(); c.globalAlpha *= a2; c.font = font(MONO, 30); c.fillStyle = ASH;
      c.fillText('also adds @ui-sdk/core + @ui-sdk/react 0.1.0-beta.13', x0 + 90, y0 + 282); c.fillText('for the components that need them (16 of 20)', x0 + 90, y0 + 318); c.restore();
    }
    // the files that land in your project
    const files = ['engine.ts', 'dom-snapshot.ts', 'glass-button.tsx', 'glass-action-button.tsx', 'glass-card.tsx', '+ 33 more files (38 in all)'];
    const tf = s('yours', -0.4);
    if (t > tf) {
      c.font = font(MONOB, 30); c.fillStyle = TEAL; c.fillText('components/liquid-glass/', x0 + 50, y0 + 366);
      files.forEach((nm, i) => {
        const ta = clamp((t - tf - 0.1 * i) / 0.25), col = i % 2, row = Math.floor(i / 2), more = i === files.length - 1;
        c.save(); c.globalAlpha *= ta; c.font = font(MONO, 30); c.fillStyle = more ? 'rgba(184,169,217,0.85)' : BONE;
        c.fillText(nm, x0 + 90 + col * 620 + (1 - ta) * 30, y0 + 408 + row * 38); c.restore();
      });
    }
    c.restore();
    // the MIT stamp and the star counter below the terminal
    const A = this.A;
    const tm = t - A.mit!;
    if (tm > -0.05 && k > 0.01) {
      const sc = tm < 0.28 ? lerp(2.3, 1, ease.outCubic(clamp(tm / 0.28))) : 1 + 0.03 * Math.sin((tm - 0.28) * 3);
      c.save(); c.translate(470, 735); c.rotate(-0.07); c.scale(sc, sc); c.globalAlpha = clamp(tm / 0.1) * k;
      const grad = c.createLinearGradient(-190, -80, 190, 80); grad.addColorStop(0, '#FFE49A'); grad.addColorStop(0.45, '#FF9ACB'); grad.addColorStop(0.7, '#8BF3E9'); grad.addColorStop(1, '#FFC857');
      c.lineWidth = 10; c.strokeStyle = grad; c.beginPath(); c.roundRect(-200, -92, 400, 184, 34); c.stroke();
      c.font = font(DISP, 128); c.textAlign = 'center'; c.fillStyle = grad; c.fillText('MIT', 0, 46);
      c.font = font(MONOB, 24); c.letterSpacing = '6px'; c.fillStyle = BONE; c.fillText('LICENSE', 0, 118); c.letterSpacing = '0px';
      c.restore();
    }
    const ts = A.seven! - 0.3;
    if (t > ts && k > 0.01) {
      const val = Math.round(7217 * ease.outCubic(clamp((t - ts) / (A.stars! + 0.15 - ts))));
      c.save(); c.globalAlpha = clamp((t - ts) / 0.25) * k; c.textAlign = 'center';
      c.fillStyle = 'rgba(15,10,24,0.62)'; c.beginPath(); c.roundRect(820, 672, 930, 176, 36); c.fill();
      c.font = font(DISPN, 120); c.fillStyle = BONE; c.fillText(val.toLocaleString('en-US'), 1300, 776);
      c.font = font(DISP, 72); c.fillStyle = GOLD; c.fillText('★', 890, 770);
      c.font = font(MONOB, 28); c.letterSpacing = '3px'; c.fillStyle = BONE; c.fillText('GITHUB STARS · AS OF 18 DEC 2026', 1345, 810);
      const a3 = sstep(A.seven! + 0.45, A.seven! + 0.75, t);
      if (a3 > 0.01) { c.globalAlpha *= a3; c.fillStyle = TEAL; c.fillText('CREATED 29 OCT 2026 · 50 DAYS', 1345, 840); }
      c.letterSpacing = '0px'; c.restore();
    }
  }

  /** the catch: five rows that stamp in on their words, beside the card's back */
  catchRows(c: CanvasRenderingContext2D, t: number) {
    const s = (q: string, d = 0) => this.s(q, d);
    const k0 = sstep(59.9, 60.5, t) * (1 - sstep(78.7, 79.2, t));
    if (k0 < 0.01) return;
    type Part = { s: string; t: number };
    const quoteT = s('maintainer', -0.1), agreesT = s('agrees', -0.05);
    const rows: { t: number; parts: Part[]; sub: string; sub2?: string; src: string; stamp: string; col: string }[] = [
      { t: s('react9', -0.35), parts: [{ s: 'REACT 19', t: s('react9') }, { s: ' + TAILWIND V4', t: s('tailwind9') }], sub: 'and an @/ import alias', src: 'README', stamp: 'NEEDS', col: GOLD },
      { t: s('vue', -0.4), parts: [{ s: 'VUE', t: s('vue') }, { s: ' · SVELTE', t: s('svelte') }, { s: ' · SOLID', t: s('solid') }, { s: ' · ANGULAR', t: s('angular') }], sub: 'React only, for now', src: 'README', stamp: 'SOON', col: TEAL },
      { t: s('sixteen', -0.35), parts: [{ s: '16 OF 20 NEED ', t: 0 }, { s: 'UI SDK', t: s('uisdk') }], sub: 'beta · pinned 0.1.0-beta.13', src: 'README · package.json', stamp: 'BETA', col: PINK },
      { t: s('issue', -0.6), parts: [{ s: ISSUE_OPEN ? 'ISSUE #112 · STILL OPEN' : 'ISSUE #112 · NOW CLOSED', t: 0 }], sub: 'nothing drawn without WebGL2', sub2: ISSUE_OPEN ? 'maintainer: “You’re right”' : 'maintainer agreed: “You’re right”', src: 'GITHUB · 18 DEC 2026', stamp: ISSUE_OPEN ? 'OPEN' : 'FIXED', col: '#FF7A7A' },
      { t: s('one9', -0.25), parts: [{ s: 'ONE MAINTAINER', t: 0 }], sub: '“maintained by one person”', src: 'README', stamp: '× 1', col: ASH },
    ];
    const x0 = 660, w = 1170, h = 144, y0 = 60, gap = 12, tx = 192;
    const betaT = s('beta9', -0.05), webglT = s('webgl', -0.05);
    const titleOf = (r: (typeof rows)[number]) => r.parts.map((p) => p.s).join('');
    // one title size for all rows: the largest at which the longest title still clears its source label
    const titleSize = Math.min(...rows.map((r) => fitSize(titleOf(r), DISPN, w - tx - 28 - measure(r.src, MONO, 22, 3) - 36, 56)));
    const subMax = [w - tx - 40, w - tx - 40, w - tx - 28 - 20 * 18 - 30, w - tx - 28 - 3 * 140 - 30, w - tx - 40];
    const newest = rows.reduce((b, r, i) => (t >= r.t ? i : b), -1);
    const pulse = (t0: number, d: number) => (t >= t0 ? 1 - clamp((t - t0) / d) : 0);
    // empty slots wait for the rows that have not been stamped yet
    rows.forEach((r, i) => {
      if (t - r.t > 0.05) return;
      c.save(); c.globalAlpha = 0.55 * k0; c.strokeStyle = 'rgba(251,244,230,0.2)'; c.lineWidth = 2; c.setLineDash([10, 12]);
      c.beginPath(); c.roundRect(x0, y0 + i * (h + gap), w, h, 28); c.stroke(); c.setLineDash([]); c.restore();
    });
    rows.forEach((r, i) => {
      const a = clamp((t - r.t) / 0.35) * k0;
      if (a <= 0.01) return;
      const y = y0 + i * (h + gap), slide = (1 - ease.outCubic(clamp((t - r.t) / 0.4))) * 160;
      const st = (t - r.t - 0.18) / 0.25, thud = st > 0 && st < 1 ? 3 * Math.sin(Math.PI * st) : 0;
      c.save(); c.globalAlpha = a; c.translate(slide, thud);
      c.fillStyle = 'rgba(15,10,24,0.7)'; c.beginPath(); c.roundRect(x0, y, w, h, 28); c.fill();
      // a ring of the row's colour fades after the stamp; the issue row pulses again on "maintainer" and "agrees"
      const fresh = Math.max(pulse(r.t, 1.0), i === 2 ? pulse(betaT, 0.8) : 0, i === 3 ? Math.max(pulse(quoteT, 0.8), pulse(agreesT, 0.8), pulse(webglT, 0.7)) : 0);
      c.strokeStyle = 'rgba(251,244,230,0.2)'; c.lineWidth = 2; c.stroke();
      if (fresh > 0.01) { c.save(); c.globalAlpha *= fresh; c.strokeStyle = r.col; c.lineWidth = 5; c.shadowColor = r.col; c.shadowBlur = 24; c.stroke(); c.restore(); }
      // the newest row catches a slow sheen
      if (i === newest) {
        const u = ((t - r.t) % 2.5) / 1.3;
        if (u < 1) {
          c.save(); c.beginPath(); c.roundRect(x0, y, w, h, 28); c.clip();
          const gx = x0 - 260 + (w + 520) * u, g = c.createLinearGradient(gx - 120, y, gx + 120, y + h);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = g; c.fillRect(x0, y, w, h); c.restore();
        }
      }
      // the stamp slams in with an overshoot
      if (st > 0) {
        let ss = st < 1 ? (st < 0.75 ? lerp(1.9, 0.94, ease.outCubic(st / 0.75)) : lerp(0.94, 1, (st - 0.75) / 0.25)) : 1;
        if (i === 2) ss *= 1 + 0.14 * (t >= betaT ? Math.exp(-(t - betaT) * 7) : 0);
        if (i === 3) ss *= 1 + 0.14 * (t >= webglT ? Math.exp(-(t - webglT) * 7) : 0) + 0.14 * (t >= quoteT ? Math.exp(-(t - quoteT) * 7) : 0) + 0.14 * (t >= agreesT ? Math.exp(-(t - agreesT) * 7) : 0);
        c.save(); c.translate(x0 + 96, y + h / 2); c.rotate(-0.1); c.scale(ss, ss); c.globalAlpha *= clamp(st * 2);
        c.strokeStyle = r.col; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 62, 0, Math.PI * 2); c.stroke();
        c.fillStyle = r.col; c.font = font(DISPN, r.stamp.length > 4 ? 26 : r.stamp.length > 3 ? 29 : 38); c.textAlign = 'center'; c.fillText(r.stamp, 0, 10);
        c.restore();
      }
      // the title, word by word: each named framework lights up on its word
      c.textAlign = 'left'; c.font = font(DISPN, titleSize);
      let px = x0 + tx;
      for (const p of r.parts) {
        c.fillStyle = BONE; c.fillText(p.s, px, y + 62);
        if (p.t > 0 && t >= p.t) {
          const lit = 1 - clamp((t - p.t) / 0.6);
          if (lit > 0.01) { c.save(); c.globalAlpha *= 0.95 * lit; c.fillStyle = r.col; c.shadowColor = r.col; c.shadowBlur = 18 * lit; c.fillText(p.s, px, y + 62); c.restore(); }
        }
        px += measure(p.s, DISPN, titleSize);
      }
      // the sub line (the issue row swaps to the maintainer's own words on "maintainer")
      const subSize = Math.min(36, fitSize(r.sub, SANSM, subMax[i]!, 36));
      c.fillStyle = ASH;
      if (r.sub2) {
        const q = clamp((t - quoteT) / 0.3);
        c.save(); c.globalAlpha *= 1 - q; c.font = font(SANSM, subSize);
        // "WebGL2" lights up on the word WebGL
        const pre = 'nothing drawn without ', wgl = 'WebGL2', wx = x0 + tx + measure(pre, SANSM, subSize), lit = t >= webglT ? 1 - clamp((t - webglT) / 0.7) : 0;
        c.fillText(pre, x0 + tx, y + 112); c.fillText(wgl, wx, y + 112);
        if (lit > 0.01) { c.globalAlpha *= lit; c.fillStyle = '#FF7A7A'; c.shadowColor = '#FF7A7A'; c.shadowBlur = 18 * lit; c.fillText(wgl, wx, y + 112); }
        c.restore();
        c.save(); c.globalAlpha *= q; c.font = font(SANSM, Math.min(36, fitSize(r.sub2, SANSM, subMax[i]!, 36))); c.fillStyle = BONE; c.fillText(r.sub2, x0 + tx, y + 112 + (1 - q) * 14); c.restore();
      } else { c.font = font(SANSM, subSize); c.fillText(r.sub, x0 + tx, y + 112); }
      c.font = font(MONO, 22); c.letterSpacing = '3px'; c.fillStyle = 'rgba(184,169,217,0.85)'; c.textAlign = 'right'; c.fillText(r.src, x0 + w - 28, y + 40); c.letterSpacing = '0px'; c.textAlign = 'left';
      if (i === 2) {
        // twenty slots, sixteen of them fill in
        for (let q = 0; q < 20; q++) {
          const on = q < 16 && t > r.t + 0.35 + q * 0.07;
          c.fillStyle = on ? PINK : 'rgba(251,244,230,0.16)'; c.beginPath(); c.roundRect(x0 + w - 28 - 20 * 18 + q * 18, y + 92, 13, 28, 4); c.fill();
        }
      }
      if (i === 3) {
        const pp = pulse(webglT, 0.6);
        ['switch', 'checkbox', 'slider'].forEach((wk, q) => {
          const ta = clamp((t - s(wk, -0.1)) / 0.2), cx0 = x0 + w - 28 - 3 * 140 + q * 140;
          if (ta > 0) { c.save(); c.globalAlpha *= ta; c.strokeStyle = '#FF7A7A'; c.lineWidth = 3 + 2 * pp; c.shadowColor = '#FF7A7A'; c.shadowBlur = 18 * pp; c.beginPath(); c.roundRect(cx0, y + 86, 132, 44, 22); c.stroke(); c.shadowBlur = 0; c.fillStyle = '#FF7A7A'; c.font = font(MONOB, 25); c.textAlign = 'center'; c.fillText(['SWITCH', 'CHECKBOX', 'SLIDER'][q]!, cx0 + 66, y + 117); c.restore(); }
        });
      }
      c.restore();
    });
  }

  override top(c: CanvasRenderingContext2D, f: Frame) {
    drawFoilCaps(c, this.chunks, f.t, 990);
    this.srcTags(c, f.t);
    // the channel's small subscribe reminder, mid-video: top right, while the terminal sits still (the command is typed and the files land)
    const m0 = this.s('files', -0.6), m1 = this.s('yours', 0.3);
    if (f.t >= m0 && f.t < m1 + 0.5) subscribe(c, f.t, m0, m1, { x: W - 96 - 163.5, y: 81, s: 0.38, dark: true });
    if (f.t > this.s('subscribe', -0.1)) subscribe(c, f.t, this.s('subscribe', -0.1), this.ctx.end + 1, { x: W / 2, y: 790, s: 0.9, dark: true });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, end = this.ctx.end;
    const pk = (t0: number, hl: number) => (t > t0 ? Math.pow(0.5, (t - t0) / hl) : 0);
    const burst = pk(this.tTear + 0.02, 0.1), mit = pk(this.A.mit!, 0.12);
    // each catch row's stamp lands with a small chroma kick and a nudge of zoom
    const stamp = Math.max(0, ...this.rowT.map((rt) => pk(rt + 0.18, 0.1)));
    return { bloom: 0.45, bloomThreshold: 0.92, bloomKnee: 0.5, vignette: 0.32, grain: 0.04, ca: 0.7 + 3 * mit + 1.6 * stamp, halation: 0.1, flash: 0.04 * burst + 0.04 * mit, zoom: 1 + 0.03 * burst + 0.02 * mit + 0.004 * stamp, fade: clamp((t - (end - 0.7)) / 0.6) };
  }
}
