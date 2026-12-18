// FROZEN SNAPSHOT of dd_ui.ts (the dd-ui-kit builder's file, 18 Dec 2026 20:15 UTC) taken by the DeskDive video builder so that later edits of dd_ui.ts cannot stop or change the render (the render's source-hash guard follows the imports). Do not edit.
// dd_ui.ts: the DeskDive interface redrawn as vector Canvas2D for the DeskDive plates. Every function is a pure function of its arguments and of time
// (no Date, no Math.random, no state kept between frames: the module-level caches only memoise geometry that depends on nothing but constants).
//
// REFERENCE. The README demo of github.com/lymvista/DeskDive (assets/deskdive-demo.gif, 1280x720 at 12 fps): a desktop with an OS top bar
// ("DeskDive . Google Chrome", clock "Tue 09:41"), a dark Google Chrome window with Excalidraw ("Release plan": Build -> Test -> Ship) and the
// DeskDive HUD pill hanging from the top bar. Everything was measured on that GIF (positions, sizes, colours, timing); none of its pixels are used.
//
// UNITS. Geometry is authored in U = GIF pixels (the desktop is 821 x 513 U, 16:10; the Chrome window 680 x 412 U). Every component takes `o.s` =
// canvas px per U (default 1; drawChromeWindow and drawExcalidraw derive it from the rect they are given) and positions in the caller's canvas space,
// so it stays sharp at any size and at 4x zoom. Colours are exported below (sampled from the GIF frames).
//
// API (t is always seconds; every `o` is optional unless noted)
//   drawTopBar(c, x, y, w, o?)           the OS bar: black strip, bold "DeskDive", a dot, "Google Chrome", the clock at the right.
//                                        o: { s, r (top corner radius, U), name, app, clock, a }. Returns its Rect.
//   drawPill(c, cx, y, o)                THE HUD pill: centred on cx, top edge at y. States 'ready' | 'running' | 'confirm' | 'paused' | 'stopped'
//                                        ('ready' is only the GIF's first 0.25 s). Morphs: width and height eased, dot colour, text and buttons
//                                        cross-faded; the green dot pings; the amber gate counts down.
//                                        o: { state } or { keys: [{t, state}...] (sorted) } with t (the clock for keys, pulses and the countdown),
//                                        s, a (appear 0..1: slides down 12 U + fades; 0 = gone), slide, countdown (s, default 10), gateT (when
//                                        no keys: when the gate opened), sub (the gate's grey line), hover + hoverT or hoverK, press + pressT
//                                        (click flash), morph (s, default 0.26). Returns PillHit: { x, y, w, h, cx, cy, dot, state, from, k,
//                                        rects: { confirm, cancel, stop, resume, input } } where rects are the button hit rectangles of the state
//                                        being shown, at their settled places (aim a pointer at them), in caller px.
//   pillRects(state, cx, y, s?, sub?)    the same rectangles without drawing.
//   drawChromeWindow(c, x, y, w, h, o?)  the dark Google Chrome window: tab "Excalidraw Whiteboard" with its favicon, close x, new-tab +, back /
//                                        forward / reload, the omnibox "excalidraw.com", the blue "Install" chip, star, profile, menu, window
//                                        buttons. o: { s (default w / 680), title, url, install (0..1), shadow, a }. Returns { content: Rect
//                                        (draw the page into it), outer, tab, omnibox, install, s }.
//   drawExcalidraw(c, rect, t, o?)       the page: cream canvas, hamburger, tool island, Share, zoom / undo, bottom-right widgets, the text-tool
//                                        property panel, the main menu with its "Reset the canvas" row and tooltip, and the "Release plan" diagram,
//                                        all hand-drawn (double rough strokes from fixed seeds, our own single-stroke hand lettering).
//                                        o: { draw0, draw1: the draw-on window over the whole diagram (heading, underline, ticks, Build, </>,
//                                        "Build", arrow, Test, check, "Test", arrow, Ship, plane, "Ship"), 0..1, default 0..1 = fully drawn;
//                                        select: 'build' | 'test' | 'ship' (Excalidraw's selection frame) | 'label' | null; menu (open 0..1);
//                                        menuHover ('reset' | any row id); tooltip (0..1); cleared (0..1: the drawing dissolves); tool: 'select' |
//                                        'text'; hover: a tool id | 'menuBtn'; panel (0..1) + panelKind 'text' | 'actions'; hint 'default' |
//                                        'text' | 'editing' | 'selected'; label (0..1 of "Ship" typed, centred; omitted: drawn on with the rest),
//                                        editing + caret }. Returns ExLayout: the rects of the tools, the menu rows, the three boxes, the label...
//   layoutExcalidraw(rect)               the same layout without drawing.
//   drawRing(c, rect, o?)                DeskDive's click-target marker (brown / orange / brown ring in white halos) around `rect`.
//                                        o: { s, a (appear 0..1: pops from 1.16x), pad, r, ping (0..1 click ripple) }.
//   drawCursor(c, x, y, kind, o?)        'arrow' (the kit's pointer(), in the GIF's navy) | 'hand' | 'cross' | 'ibeam'; (x, y) is the hot spot.
//   drawLogo(c, x, y, size, col?)        the DeskDive mark (a folded paper-plane arrowhead, two facets): (x, y) = top-left of its size x size box.
//   drawWordmark(c, x, y, size, col?)    "DeskDive" in heavy sans set for a mark of `size`: x = left edge, y = centre of the cap height.
//   drawLockup(c, cx, cy, size, o?)      mark + wordmark, centred on (cx, cy); returns its Rect. wordmarkWidth(size) measures the text.
//   drawDemoScreen(c, x, y, w, h, t, o?) the whole scripted screen fitted (16:10) and centred in the box (x, y, w, h): desktop, top bar, Chrome,
//                                        Excalidraw, HUD, ring and pointer playing the GIF's sequence in 10 s of local time t (seconds since the
//                                        demo started). o: { ending: 'stop' | 'confirm' | 'cancel', speed (the 10 s play in 10 / speed s),
//                                        countdown, sub, cursor (size multiplier, default 1.25; false hides it), hud, shadow }. Returns
//                                        { rect, s, tl, cursor, pill (a PillHit), ex (an ExLayout), chrome, ring, moments }.
//   The key moments as constants for narration: T_APPEAR, T_RUNNING, T_RING, T_GLIDE, T_TOOL, T_CLICK, T_PANEL, T_RING_BOX, T_BOX_IN, T_BOX, T_TYPE,
//   T_TYPED, T_SELECT, T_PANEL_OFF, T_PARK, T_RING_MENU, T_AT_MENU, T_MENU, T_RING_RESET, T_RESET, T_CONFIRM, T_TIP, T_LEAVE, T_HOVER, T_PRESS,
//   T_STOP_HOVER, T_STOP_PRESS, T_END (speed 1; see the block above them), and demoMoments(ending, speed) for the ones that depend on the ending
//   (paused, resumed, clearStart / clearEnd, stopped...) and on the speed.
//   Palette: BRAND, BRAND_DARK, CREAM, DESK, INK, PILL, FIELD, STOP_RED, CONFIRM_WHITE, CANCEL_GREY, RESUME, AMBER, GREEN, GREY_DOT, READY_DOT,
//   COUNTDOWN, BAR, WIN_STRIP, WIN_BAR, WIN_OMNI, INSTALL_BG, CANVAS, SHIP_FILL, VIOLET, ISLAND, BTN_BG, SEL_BG, EX_INK, TARGET, TARGET_EDGE.
//
// NOT FAITHFUL / NOT LEGIBLE IN THE GIF (so approximated)
//   - Type: the GIF's UI is a Noto-like humanist sans; Archivo is set to the GIF's measured text widths. Excalidraw's own hand font is replaced by single
//     strokes of our own that only know the letters of "Release plan", "Build", "Test" and "Ship" (anything else is skipped like a space).
//   - The icons (menu rows, tools, property panel) are simplified line icons; the colour swatches and font-family glyphs of the panel are guesses. The
//     labels, rows, shortcuts ("Ctrl+O", "Ctrl+Shift+E", "Ctrl+/", "Ctrl+F", "?") and the Theme / English rows of the menu are what the GIF shows.
//   - The GIF cuts between HUD states (12 fps); ours eases, as asked. The GIF has no Confirm press: ending 'confirm' is an extrapolation (the gate
//     opens, the pointer presses Confirm, the menu closes and the drawing dissolves; the real Excalidraw would ask once more).
//   - A cleared canvas is plain cream. The pointer's path is sampled from the GIF at 12 fps and the arrow is the kit's pointer(), not the X11 cursor.
//   - The GIF's own 0.7 s slide-in of the screen and the slide's text (OpenAI Skydive...) are not part of the screen.
//
// COST. One drawDemoScreen call at 1600 x 1000 px in a CpuLayer takes about 7-8 ms in the software renderer on a quiet CPU (10-15 ms when the machine
// is busy): the page 2.7-3.5, Chrome 0.9, HUD 0.5, desktop and shadows 2. Nothing is rasterised to a bitmap and cached: the strokes are few-segment
// cubic splines (a stroker pays per segment), the shadows are short-gradient strips (no shadowBlur on big areas) and there are no rounded clips.
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, noise1, TAU } from '@engine/util';
import { rr, rgb, mix, pointer } from '@kit/_ui';

type C = CanvasRenderingContext2D;
export interface Rect { x: number; y: number; w: number; h: number }
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

// ------------------------------------------------------------------ palette (sampled by eye / pixel from the GIF frames)
export const BRAND = '#D94E28', BRAND_DARK = '#AE371C';
export const CREAM = '#F4F1E9', DESK = '#E7E2D6', INK = '#151512';
/** the HUD */
export const PILL = '#121214', FIELD = '#1B2223';
export const STOP_RED = '#D4301B', CONFIRM_WHITE = '#F5EFE9', CANCEL_GREY = '#2A2B2B', RESUME = '#D94E28';
export const AMBER = '#E59A2B', GREEN = '#22C55E', GREY_DOT = '#8B8B90', READY_DOT = '#D4D1CB', COUNTDOWN = '#E4683A';
const TXT = '#E9E7E2', TXT_DIM = '#8A8E90', TXT_SUB = '#8F9091';
/** the OS and Chrome */
export const BAR = '#060504';
export const WIN_STRIP = '#1B1C1D', WIN_BAR = '#3A3A3A', WIN_OMNI = '#272727', WIN_TXT = '#E6E4DF', INSTALL_BG = '#02447A';
/** Excalidraw */
export const CANVAS = '#F5EFE8', SHIP_FILL = '#FEE7D7', VIOLET = '#6965DB', ISLAND = '#FEFFFE', BTN_BG = '#E9EBF0', SEL_BG = '#DFE0F5', EX_INK = '#1E1E1E';
/** DeskDive's click-target ring */
export const TARGET = '#D2552D', TARGET_EDGE = '#46190A';

const SB = F.archivo(100, 700), SM = F.archivo(100, 500), MONO = F.mono(400);

/** The demo screen is 821 x 513 U. */
export const SCREEN_W = 821, SCREEN_H = 513;

const TXT_BASE = (c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left') => {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); c.textAlign = 'left';
};

// ------------------------------------------------------------------ line icons (24-grid, Lucide-like paths), drawn thin
const ICONS: Record<string, string> = {
  folder: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
  exportImg: 'M21 12V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8 M3 16l5-5 3 3 M17 15v6 M14.5 18.5l2.5 2.5 2.5-2.5 M9 8.5h.01',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  bolt: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01',
  trash: 'M3 6h18 M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6 M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M10 11v6 M14 11v6',
  github: 'M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4 M9 18c-4.51 2-5-2-7-2',
  xlogo: 'M4 4l16 16 M20 4L4 20',
  discord: 'M6 9a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z M9.5 11.5v1.5 M14.5 11.5v1.5 M3 9v6 M21 9v6',
  login: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4 M10 17l5-5-5-5 M15 12H3',
  sliders: 'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',
  chevR: 'M9 18l6-6-6-6', chevD: 'M6 9l6 6 6-6', chevU: 'M18 15l-6-6-6 6',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.22 4.22l1.42 1.42 M18.36 18.36l1.42 1.42 M1 12h2 M21 12h2 M4.22 19.78l1.42-1.42 M18.36 5.64l1.42-1.42',
  moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
  monitor: 'M20 3H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z M8 21h8 M12 17v4',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  lock: 'M7 11V7a5 5 0 0 1 9.9-1 M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z M12 15.5v2',
  hand: 'M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2 M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2 M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8 M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
  select: 'M4 3l7.07 17 2.51-7.39L21 10.1 4 3z M13.6 13.6L19 19',
  rect: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  diamond: 'M12 3l9 9-9 9-9-9z',
  ellipse: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  arrow: 'M4 12h15 M13 6l6 6-6 6',
  line: 'M5 12h14',
  pencil: 'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z M15 5l4 4',
  textA: 'M4 20L12 4l8 16 M7.2 14.5h9.6',
  sticker: 'M5 4h14a2 2 0 0 1 2 2v9l-6 6H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M21 15h-4a2 2 0 0 0-2 2v4 M8 10.5h8 M8 14.5h4',
  eraser: 'M7 21l-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21 M22 21H7 M5 11l9 9',
  back: 'M19 12H5 M12 19l-7-7 7-7', fwd: 'M5 12h14 M12 5l7 7-7 7',
  reload: 'M21 12a9 9 0 1 1-3-6.7L21 8 M21 3v5h-5',
  x: 'M18 6L6 18 M6 6l12 12', plus: 'M5 12h14 M12 5v14',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  profile: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6.2 19a6 6 0 0 1 11.6 0',
  tune: 'M3 8h11 M18 8h3 M3 16h3 M10 16h11 M16 8m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M8 16m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  install: 'M20 12V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6 M8 21h4 M18 14v7 M15 18l3 3 3-3',
  mapIc: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14',
  undo: 'M3 7v6h6 M3.5 13a9 9 0 1 0 2.6-6.7L3 10', redo: 'M21 7v6h-6 M20.5 13a9 9 0 1 1-2.6-6.7L21 10',
  sidebar: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M15 3v18',
  copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z M4 15V5a1 1 0 0 1 1-1h10',
  link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71 M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  alignL: 'M4 6h16 M4 12h10 M4 18h14', alignC: 'M4 6h16 M7 12h10 M5 18h14', alignR: 'M4 6h16 M10 12h10 M6 18h14',
  toFront: 'M7 11l5-5 5 5 M7 18l5-5 5 5', toBack: 'M7 6l5 5 5-5 M7 13l5 5 5-5', fwd1: 'M12 19V5 M5 12l7-7 7 7', back1: 'M12 5v14 M19 12l-7 7-7-7',
  shield: 'M12 2.5l8 3v6c0 5-3.4 9-8 10.5-4.6-1.5-8-5.5-8-10.5v-6z', check: 'M8 12.2l2.8 2.8L16 9.4',
  codeFont: 'M8 7l-5 5 5 5 M16 7l5 5-5 5 M13.5 5l-3 14',
};
const ICP = new Map<string, Path2D>();
/** a line icon centred at (cx, cy), nominal size sz (U), stroke colour col, stroke width lw in 24-grid units */
function ic(c: C, id: string, cx: number, cy: number, sz: number, col: string, lw = 1.8) {
  let p = ICP.get(id);
  if (!p) { p = new Path2D(ICONS[id]!); ICP.set(id, p); }
  const k = sz / 24;
  c.save(); c.translate(cx - sz / 2, cy - sz / 2); c.scale(k, k);
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(p);
  c.restore();
}
/** hex in, hex out (mix() gives rgba strings, which cannot be mixed again) */
const hx = (a: string, b: string, k: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), t = clamp(k), ch = (sh: number) => Math.round(lerp((pa >> sh) & 255, (pb >> sh) & 255, t));
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
};
const dot = (c: C, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };


/**
 * A soft box shadow from gradient strips and corner fans (no shadowBlur, no full-size fills): the rect (x, y, w, h) shifted by (dx, dy), `blur` px of
 * falloff. Draw the casting thing over it afterwards: only the part of the shifted shape that sticks out of the rect gets a fill of its own.
 * Four-stop gradients: software rasterisers run few-stop gradients several times faster than long ones.
 */
function boxShadow(c: C, x: number, y: number, w: number, h: number, blur: number, alpha: number, o: { dx?: number; dy?: number; r?: number; rgb?: string } = {}) {
  const dx = o.dx ?? 0, dy = o.dy ?? 0, x0 = x + dx, y0 = y + dy, r = Math.min(o.r ?? 4, w / 2, h / 2), col = o.rgb ?? '60,48,34';
  const stops = (g: CanvasGradient) => {
    g.addColorStop(0, `rgba(${col},${alpha})`); g.addColorStop(0.28, `rgba(${col},${alpha * 0.4})`); g.addColorStop(0.62, `rgba(${col},${alpha * 0.1})`); g.addColorStop(1, `rgba(${col},0)`);
  };
  const strip = (rx: number, ry: number, rw: number, rh: number, gx0: number, gy0: number, gx1: number, gy1: number) => {
    const g = c.createLinearGradient(gx0, gy0, gx1, gy1); stops(g); c.fillStyle = g; c.fillRect(rx, ry, rw, rh);
  };
  strip(x0 + r, y0 - blur, w - 2 * r, blur, 0, y0, 0, y0 - blur);
  strip(x0 + r, y0 + h, w - 2 * r, blur, 0, y0 + h, 0, y0 + h + blur);
  strip(x0 - blur, y0 + r, blur, h - 2 * r, x0, 0, x0 - blur, 0);
  strip(x0 + w, y0 + r, blur, h - 2 * r, x0 + w, 0, x0 + w + blur, 0);
  const fan = (cx: number, cy: number, qx: number, qy: number) => {
    const g = c.createRadialGradient(cx, cy, r, cx, cy, r + blur); stops(g); c.fillStyle = g; c.fillRect(qx, qy, r + blur, r + blur);
  };
  fan(x0 + r, y0 + r, x0 - blur, y0 - blur); fan(x0 + w - r, y0 + r, x0 + w - r, y0 - blur);
  fan(x0 + r, y0 + h - r, x0 - blur, y0 + h - r); fan(x0 + w - r, y0 + h - r, x0 + w - r, y0 + h - r);
  c.fillStyle = `rgba(${col},${alpha})`;
  if (dy > 0) { rr(c, x0, y + h - r, w, dy + r, r); c.fill(); } else if (dy < 0) { rr(c, x0, y0, w, -dy + r, r); c.fill(); }
}

// ------------------------------------------------------------------ the OS top bar
export interface TopBarOpts { s?: number; r?: number; name?: string; app?: string; clock?: string; a?: number; col?: string }
export function drawTopBar(c: C, x: number, y: number, w: number, o: TopBarOpts = {}): Rect {
  const s = o.s ?? 1;
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= o.a ?? 1;
  topBarU(c, w / s, o);
  c.restore();
  return R(x, y, w, 16 * s);
}
function topBarU(c: C, w: number, o: TopBarOpts) {
  const r = o.r ?? 0;
  c.fillStyle = o.col ?? BAR; c.beginPath(); c.roundRect(0, 0, w, 16, [r, r, 0, 0]); c.fill();
  TXT_BASE(c, o.name ?? 'DeskDive', 13, 11.1, 8.1, SB, '#EEECE7');
  dot(c, 63.6, 8.6, 0.85, '#B9B7B2');
  TXT_BASE(c, o.app ?? 'Google Chrome', 74, 11.1, 8.4, SM, '#D3D0CB');
  TXT_BASE(c, o.clock ?? 'Tue 09:41', w - 16.5, 11.1, 8.0, SB, '#E4E2DD', 'right');
}

// ------------------------------------------------------------------ the HUD pill
export type PillState = 'ready' | 'running' | 'confirm' | 'paused' | 'stopped';
export type PillBtn = 'confirm' | 'cancel' | 'stop' | 'resume';
export interface PillKey { t: number; state: PillState }
export interface PillOpts {
  /** time (s) that keyframes, pulses and the countdown run on */
  t?: number;
  state?: PillState;
  keys?: PillKey[];
  s?: number;
  /** appear/disappear 0..1: slides down 12 px (x s) and fades */
  a?: number;
  /** where the slide starts, in U relative to the resting place (default -12: above, so it drops in) */
  slide?: number;
  /** seconds on the gate's clock when it opens (the GIF: 10) */
  countdown?: number;
  /** time (s) the gate opened, when no keyframes say so (default: t, i.e. the full countdown) */
  gateT?: number;
  sub?: string;
  hover?: PillBtn | 'input' | null; hoverT?: number;
  /** explicit hover amount 0..1 for `hover` (overrides the hoverT ramp: pass it when a cursor drives the hover) */
  hoverK?: number;
  press?: PillBtn | null; pressT?: number;
  morph?: number;
}
export interface PillHit {
  x: number; y: number; w: number; h: number; cx: number; cy: number;
  rects: Partial<Record<PillBtn | 'input', Rect>>;
  state: PillState; from: PillState; k: number;
  dot: { x: number; y: number };
}

interface PL { w: number; h: number; dot: number; tx: number; btn: Partial<Record<PillBtn, [number, number]>>; inp?: [number, number] }
/** x positions relative to the pill's centre, from the GIF's frames (running 291 U wide, confirm 374, paused 383, stopped 84; 31 U high, confirm 43) */
const PLAY: Record<PillState, PL> = {
  ready: { w: 292, h: 31, dot: -132, tx: -121, btn: { stop: [97.3, 140.5] }, inp: [-68.5, 92.3] },
  running: { w: 292, h: 31, dot: -132, tx: -121, btn: { stop: [97.3, 140.5] }, inp: [-68.5, 92.3] },
  confirm: { w: 374.5, h: 43, dot: -173.7, tx: -161.5, btn: { confirm: [36.9, 86.6], cancel: [91.6, 133.2], stop: [138.5, 181] } },
  paused: { w: 383.5, h: 31, dot: -178.1, tx: -166.2, btn: { resume: [90.7, 138.2], stop: [143.2, 186] }, inp: [-50.9, 85.4] },
  stopped: { w: 84, h: 31, dot: -28.4, tx: -16.8, btn: {} },
};
const SUB_DEFAULT = 'Delete all drawings on this canvas';
const SUB_W = 126;
const SUBX = new Map<string, number>();
function subExtra(sub: string) {
  let v = SUBX.get(sub);
  if (v === undefined) { v = Math.max(0, measure(sub, SM, 8.3) - SUB_W); SUBX.set(sub, v); }
  return v;
}
function lay(st: PillState, extra: number): PL {
  const b = PLAY[st];
  if (st !== 'confirm' || extra <= 0) return b;
  const h = extra / 2, btn: PL['btn'] = {};
  for (const k of Object.keys(b.btn) as PillBtn[]) { const v = b.btn[k]!; btn[k] = [v[0] + h, v[1] + h]; }
  return { ...b, w: b.w + extra, dot: b.dot - h, tx: b.tx - h, btn };
}
const bodyCol = (st: PillState) => (st === 'ready' ? '#2A2B2B' : PILL);
const fieldCol = (st: PillState) => (st === 'ready' ? '#353639' : FIELD);
const READY_STOP = '#DA4D2A';
const dotCol = (st: PillState) => (st === 'running' ? GREEN : st === 'ready' ? READY_DOT : st === 'stopped' ? GREY_DOT : AMBER);
const haloCol = (st: PillState) => (st === 'running' ? '#1B2523' : st === 'ready' ? '#3F3F3E' : st === 'stopped' ? '#242528' : '#2E2A25');
const BTN_BASE: Record<PillBtn, { bg: string; fg: string; label: string }> = {
  confirm: { bg: CONFIRM_WHITE, fg: '#1A1A1B', label: 'Confirm' },
  cancel: { bg: CANCEL_GREY, fg: '#E7E7EC', label: 'Cancel' },
  stop: { bg: STOP_RED, fg: '#FFF1EA', label: 'Stop' },
  resume: { bg: RESUME, fg: '#FFF1EA', label: 'Resume' },
};
const PILL_R = 12.5, BTN_H = 20.5, BTN_R = 6.2;
/** where the status dot is along its way: out to the left before the new text appears, in to the right only after the old text has faded */
const dotAt = (LA: PL, LB: PL, k: number) => lerp(LA.dot, LB.dot, LB.dot < LA.dot ? clamp(k / 0.42) : clamp((k - 0.5) / 0.5));

/** the settled hit rectangles of a state (caller px) */
export function pillRects(state: PillState, cx: number, y: number, s = 1, sub = SUB_DEFAULT): { box: Rect; rects: Partial<Record<PillBtn | 'input', Rect>> } {
  const L = lay(state, subExtra(sub)), rects: Partial<Record<PillBtn | 'input', Rect>> = {};
  for (const k of Object.keys(L.btn) as PillBtn[]) { const v = L.btn[k]!; rects[k] = R(cx + v[0] * s, y + (L.h / 2 - BTN_H / 2) * s, (v[1] - v[0]) * s, BTN_H * s); }
  if (L.inp) rects.input = R(cx + L.inp[0] * s, y + (L.h / 2 - BTN_H / 2) * s, (L.inp[1] - L.inp[0]) * s, BTN_H * s);
  return { box: R(cx - (L.w / 2) * s, y, L.w * s, L.h * s), rects };
}

function pillState(o: PillOpts): { A: PillState; B: PillState; k: number; tc: number } {
  const t = o.t ?? 0, ks = o.keys;
  if (!ks || !ks.length) { const s = o.state ?? 'running'; return { A: s, B: s, k: 1, tc: o.gateT ?? t }; }
  let i = 0, tc = -1e9;
  for (let j = 0; j < ks.length; j++) { if (ks[j]!.t <= t) { i = j; if (ks[j]!.state === 'confirm') tc = ks[j]!.t; } }
  const B = ks[i]!.state, A = i > 0 ? ks[i - 1]!.state : B;
  const first = i === 0 && ks[0]!.t > t;
  return { A, B, k: i > 0 && !first ? ease.inOutCubic(clamp((t - ks[i]!.t) / (o.morph ?? 0.26))) : 1, tc };
}

export function drawPill(c: C, cx: number, y: number, o: PillOpts = {}): PillHit {
  const s = o.s ?? 1, a = clamp(o.a ?? 1), { A, B, k } = pillState(o);
  const dy = (o.slide ?? -12) * s * (1 - ease.outCubic(a));
  const hit = pillHit(A, B, k, cx, y + dy, s, o);
  if (a > 0.003) {
    c.save(); c.translate(cx, y + dy); c.scale(s, s); c.globalAlpha *= clamp(a / 0.75);
    pillU(c, o, s);
    c.restore();
  }
  return hit;
}
function pillHit(A: PillState, B: PillState, k: number, cx: number, y: number, s: number, o: PillOpts): PillHit {
  const sub = o.sub ?? SUB_DEFAULT, ex = subExtra(sub), LA = lay(A, ex), LB = lay(B, ex);
  const w = lerp(LA.w, LB.w, k) * s, h = lerp(LA.h, LB.h, k) * s, cyy = y + h / 2;
  const { rects } = pillRects(B, cx, y, s, sub);
  // buttons ride the pill's vertical centre while it grows
  for (const key of Object.keys(rects) as (PillBtn | 'input')[]) rects[key]!.y = cyy - (BTN_H / 2) * s;
  return { x: cx - w / 2, y, w, h, cx, cy: cyy, rects, state: B, from: A, k, dot: { x: cx + dotAt(LA, LB, k) * s, y: cyy } };
}

/** the pill in U, origin at (centre, top) */
function pillU(c: C, o: PillOpts, sc: number) {
  const t = o.t ?? 0, sub = o.sub ?? SUB_DEFAULT, cd = o.countdown ?? 10;
  const { A, B, k, tc } = pillState(o);
  const ex = subExtra(sub), LA = lay(A, ex), LB = lay(B, ex);
  const w = lerp(LA.w, LB.w, k), h = lerp(LA.h, LB.h, k), cy = h / 2;
  const kin = ease.outCubic(clamp((k - 0.42) / 0.58)), kout = 1 - ease.outCubic(clamp(k / 0.5));
  const same = A === B;
  // body: soft shadow, fill, hairline rim
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.34)'; c.shadowBlur = 9 * sc; c.shadowOffsetY = 2.4 * sc;
  c.fillStyle = same ? bodyCol(B) : hx(bodyCol(A), bodyCol(B), k); rr(c, -w / 2, 0, w, h, PILL_R); c.fill();
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 0.9; rr(c, -w / 2 + 0.45, 0.45, w - 0.9, h - 0.9, PILL_R - 0.45); c.stroke();
  c.save(); rr(c, -w / 2, 0, w, h, PILL_R); c.clip();

  // status dot (green pings; the others sit still)
  const kk = same ? 1 : k, dx = dotAt(LA, LB, k);
  const runW = same ? (B === 'running' ? 1 : 0) : (A === 'running' ? 1 - k : 0) + (B === 'running' ? k : 0);
  dot(c, dx, cy, 6.6, mix(haloCol(A), haloCol(B), kk));
  dot(c, dx, cy, 4.15, mix(dotCol(A), dotCol(B), kk));
  if (runW > 0.01) {
    const u = (((t / 1.5) % 1) + 1) % 1, pu = 0.5 + 0.5 * Math.sin(TAU * t / 1.5);
    c.strokeStyle = rgb(GREEN, 0.55 * (1 - u) * (1 - u) * runW); c.lineWidth = 1.1; c.beginPath(); c.arc(dx, cy, 4.2 + 5.0 * u, 0, TAU); c.stroke();
    dot(c, dx, cy, 4.15, rgb('#7CF5AE', 0.3 * pu * runW));
  }

  // texts
  const label = (st: PillState, al: number, rise: number) => {
    if (al < 0.01) return;
    const L = lay(st, ex), tx = L.tx;
    c.save(); c.globalAlpha *= al; c.translate(0, rise);
    if (st === 'confirm') {
      const r = cd - (t - tc), n = clamp(Math.ceil(r), 0, 99), tick = r > 0 && r < cd ? clamp(1 - (1 - (r - Math.floor(r))) / 0.12) : 0;
      TXT_BASE(c, 'Confirm action?', tx, 16.6, 8.3, SB, '#F6F4EF');
      TXT_BASE(c, `Auto-cancels in ${n}s`, tx + 76.3, 16.6, 7.7, SM, mix(COUNTDOWN, '#FFB48F', 0.35 * tick));
      TXT_BASE(c, sub, tx, 30.8, 8.3, SM, TXT_SUB);
    } else {
      const txt = st === 'ready' ? 'Ready' : st === 'running' ? 'Running' : st === 'paused' ? 'Paused — you have control' : 'Stopped';
      TXT_BASE(c, txt, tx, cy + 3.1, 8.3, SB, st === 'ready' ? '#E4E2DC' : TXT);
    }
    c.restore();
  };
  if (!same) label(A, kout, -1.4 * (1 - kout));
  label(B, same ? 1 : kin, 1.4 * (1 - (same ? 1 : kin)));

  // while the pill grows, a button keeps its distance from the right edge and the input well stretches between its two edges
  const rEdge = (L: PL, v: [number, number]): [number, number] => { const sh = w / 2 - L.w / 2; return [v[0] + sh, v[1] + sh]; };
  const sEdge = (L: PL, v: [number, number]): [number, number] => [-w / 2 + v[0] + L.w / 2, w / 2 - (L.w / 2 - v[1])];
  // input well
  {
    const ia = LA.inp, ib = LB.inp;
    if (ia || ib) {
      let x0: number, x1: number, al: number;
      if (ia && ib) { const a0 = sEdge(LA, ia), b0 = sEdge(LB, ib); x0 = lerp(a0[0], b0[0], k); x1 = lerp(a0[1], b0[1], k); al = 1; }
      else if (ib) { [x0, x1] = sEdge(LB, ib); al = kin; } else { [x0, x1] = sEdge(LA, ia!); al = kout; }
      const hv = o.hover === 'input' ? (o.hoverK ?? ease.outCubic(clamp((t - (o.hoverT ?? -1e9)) / 0.14))) : 0;
      c.save(); c.globalAlpha *= al;
      c.fillStyle = mix(same ? fieldCol(B) : hx(fieldCol(A), fieldCol(B), k), '#2A3335', hv); rr(c, x0, cy - BTN_H / 2, x1 - x0, BTN_H, 6.2); c.fill();
      TXT_BASE(c, 'Ask DeskDive to do something...', x0 + 6.8, cy + 3.05, 8.3, SM, TXT_DIM);
      c.restore();
    }
  }
  // buttons
  for (const id of ['confirm', 'cancel', 'resume', 'stop'] as PillBtn[]) {
    const ra = LA.btn[id], rb = LB.btn[id];
    if (!ra && !rb) continue;
    let x0: number, x1: number, al: number;
    if (ra && rb) { const a0 = rEdge(LA, ra), b0 = rEdge(LB, rb); x0 = lerp(a0[0], b0[0], k); x1 = lerp(a0[1], b0[1], k); al = 1; }
    else if (rb) { [x0, x1] = rEdge(LB, rb); al = kin; } else { [x0, x1] = rEdge(LA, ra!); al = kout; }
    const spec = BTN_BASE[id];
    const hv = o.hover === id ? (o.hoverK ?? ease.outCubic(clamp((t - (o.hoverT ?? -1e9)) / 0.14))) : 0;
    let sx = 1, flash = 0;
    if (o.press === id && o.pressT !== undefined && t >= o.pressT) {
      const u = t - o.pressT;
      sx = 1 - 0.07 * Math.sin(Math.PI * clamp(u / 0.16)); flash = 0.5 * Math.pow(Math.max(0, 1 - u / 0.34), 2);
    }
    const bw = (x1 - x0) * sx, bh = BTN_H * sx, bx = (x0 + x1) / 2 - bw / 2, by = cy - bh / 2;
    c.save(); c.globalAlpha *= al;
    const sr = (st: PillState) => (st === 'ready' ? READY_STOP : STOP_RED), bgc = id === 'stop' ? (same ? sr(B) : hx(sr(A), sr(B), k)) : spec.bg;
    c.fillStyle = mix(bgc, '#FFFFFF', (id === 'cancel' ? 0.1 : 0.12) * hv);
    rr(c, bx, by, bw, bh, BTN_R); c.fill();
    if (flash > 0.01) { c.fillStyle = id === 'confirm' ? rgb(AMBER, flash * 0.5) : rgb('#FFFFFF', flash * 0.5); rr(c, bx, by, bw, bh, BTN_R); c.fill(); }
    TXT_BASE(c, spec.label, (x0 + x1) / 2, cy + 3.15, 8.3, SB, spec.fg, 'center');
    c.restore();
  }
  c.restore();
}
// ------------------------------------------------------------------ the Chrome window
export interface ChromeOpts { s?: number; title?: string; url?: string; install?: number; shadow?: boolean; a?: number }
export interface ChromeHit { outer: Rect; content: Rect; tab: Rect; omnibox: Rect; install: Rect; s: number }
/** the window is 680 x 412 U in the GIF: 23 U of tab strip, 27 U of toolbar, then the page (676 x 360 U) inside a 2 U frame */
const CH_STRIP = 23, CH_TOP = 50, CH_FRAME = 2;
export function drawChromeWindow(c: C, x: number, y: number, w: number, h: number, o: ChromeOpts = {}): ChromeHit {
  const s = o.s ?? w / 680;
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= o.a ?? 1;
  chromeU(c, w / s, h / s, o);
  c.restore();
  const wu = w / s;
  return {
    outer: R(x, y, w, h), s,
    content: R(x + CH_FRAME * s, y + CH_TOP * s, w - 2 * CH_FRAME * s, h - (CH_TOP + CH_FRAME) * s),
    tab: R(x + 26.4 * s, y + 3.6 * s, 131.1 * s, 19.4 * s),
    omnibox: R(x + 71.5 * s, y + 26.4 * s, (wu - 121.5) * s, 20 * s),
    install: R(x + (wu - 121) * s, y + 29.2 * s, 47 * s, 13.5 * s),
  };
}
function chromeU(c: C, W: number, H: number, o: ChromeOpts) {
  if (o.shadow !== false) boxShadow(c, 0, 0, W, H, 10, 0.15, { dy: 3.5, r: 3 });
  // frame + tab strip, toolbar band, page backing
  c.fillStyle = WIN_STRIP; c.beginPath(); c.roundRect(0, 0, W, H, [5, 5, 2, 2]); c.fill();
  c.fillStyle = WIN_BAR; c.fillRect(0, CH_STRIP, W, CH_TOP - CH_STRIP);
  c.fillStyle = CANVAS; c.fillRect(CH_FRAME, CH_TOP, W - 2 * CH_FRAME, H - CH_TOP - CH_FRAME);
  c.fillStyle = '#2B2B2B'; c.fillRect(CH_FRAME, CH_TOP - 0.6, W - 2 * CH_FRAME, 0.6);
  // active tab with Chrome's flared feet
  const x0 = 26.4, x1 = 157.5, ty = 3.6, ry = 6.2;
  c.fillStyle = WIN_BAR; c.beginPath();
  c.moveTo(x0 - ry, CH_STRIP + 0.4); c.quadraticCurveTo(x0, CH_STRIP + 0.4, x0, CH_STRIP - ry);
  c.lineTo(x0, ty + ry); c.quadraticCurveTo(x0, ty, x0 + ry, ty); c.lineTo(x1 - ry, ty); c.quadraticCurveTo(x1, ty, x1, ty + ry);
  c.lineTo(x1, CH_STRIP - ry); c.quadraticCurveTo(x1, CH_STRIP + 0.4, x1 + ry, CH_STRIP + 0.4); c.closePath(); c.fill();
  // tab search button, favicon, title, close, new tab
  c.fillStyle = '#2C2D2E'; rr(c, 5.6, 3.6, 15.4, 15.4, 5); c.fill();
  ic(c, 'chevD', 13.3, 11.4, 7.2, '#E6E6E6', 2.4);
  c.fillStyle = '#7C79E6'; rr(c, 28.6, 6.9, 10, 10, 2.5); c.fill();
  c.strokeStyle = '#FFFFFF'; c.lineWidth = 1.35; c.lineCap = 'round'; c.beginPath(); c.moveTo(31.1, 9.6); c.lineTo(36.1, 14.2); c.moveTo(36.2, 9.5); c.lineTo(31.2, 14.3); c.stroke();
  TXT_BASE(c, o.title ?? 'Excalidraw Whiteboard', 43, 14.8, 8.2, SM, '#E3E1DC');
  ic(c, 'x', 148, 11.4, 5.4, '#DAD8D3', 2.8);
  ic(c, 'plus', 168.3, 11.3, 7.4, '#E0DED9', 2.4);
  // window buttons
  c.strokeStyle = '#EDEBE6'; c.lineWidth = 1.2; c.lineCap = 'butt';
  c.beginPath(); c.moveTo(W - 48.6, 13.7); c.lineTo(W - 43.8, 13.7); c.stroke();
  rr(c, W - 30.7, 8.7, 4.6, 4.6, 0.7); c.stroke();
  ic(c, 'x', W - 10, 10.9, 5.0, '#EDEBE6', 2.8);
  // toolbar: back, forward, reload, omnibox
  ic(c, 'back', 14.8, 36.3, 8.2, '#7C7C7C', 2.4); ic(c, 'fwd', 35, 36.3, 8.2, '#7C7C7C', 2.4); ic(c, 'reload', 55.8, 36.3, 8.2, '#E2E2E2', 2.4);
  const ow = W - 121.5;
  c.fillStyle = WIN_OMNI; rr(c, 71.5, 26.4, ow, 20, 10); c.fill();
  dot(c, 80.6, 36.4, 8, '#3A3A3A'); ic(c, 'tune', 80.6, 36.4, 7.4, '#EEEEEE', 2.3);
  TXT_BASE(c, o.url ?? 'excalidraw.com', 92.2, 39.6, 9.05, SM, '#F2F1EC');
  const ia = clamp(o.install ?? 1);
  if (ia > 0.01) {
    c.save(); c.globalAlpha *= ia;
    const ix = W - 121;
    c.fillStyle = INSTALL_BG; rr(c, ix, 29.2, 47, 13.5, 6.75); c.fill();
    ic(c, 'install', ix + 8.6, 36, 6.8, '#C9E2FF', 2.4);
    TXT_BASE(c, 'Install', ix + 14.6, 39.1, 7.3, SM, '#C9E2FF');
    c.restore();
  }
  ic(c, 'star', W - 63, 36.4, 8.6, '#E6E4DF', 2.0);
  ic(c, 'profile', W - 34.6, 36.4, 9.2, '#E6E4DF', 1.9);
  for (let i = -1; i <= 1; i++) dot(c, W - 13.8, 36.4 + i * 3.3, 0.95, '#E6E4DF');
}
// ------------------------------------------------------------------ rough, hand-drawn strokes (built once, cached; drawn with dash windows)
interface St { p: Path2D; len: number }
const jn = (seed: number, i: number, amp: number) => (noise1(i * 0.5 + seed * 0.37, seed) * 0.75 + (hash(i, seed, 5) - 0.5) * 0.5) * amp;
/**
 * A stroke through flat control points as a Catmull-Rom spline of cubic Beziers (or a polyline when `sharp`), with its length. Few control points on
 * purpose: a stroker pays per segment, and thick strokes of hundreds of tiny quads were the costliest thing in the whole screen.
 */
function pathOf(pts: number[], sharp = false): St {
  const p = new Path2D(), n = pts.length >> 1;
  let len = 0;
  p.moveTo(pts[0]!, pts[1]!);
  if (sharp || n < 3) {
    for (let i = 1; i < n; i++) { p.lineTo(pts[2 * i]!, pts[2 * i + 1]!); len += Math.hypot(pts[2 * i]! - pts[2 * i - 2]!, pts[2 * i + 1]! - pts[2 * i - 1]!); }
  } else {
    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(0, i - 1), i3 = Math.min(n - 1, i + 2);
      const x1 = pts[2 * i]!, y1 = pts[2 * i + 1]!, x2 = pts[2 * i + 2]!, y2 = pts[2 * i + 3]!;
      const c1x = x1 + (x2 - pts[2 * i0]!) / 6, c1y = y1 + (y2 - pts[2 * i0 + 1]!) / 6, c2x = x2 - (pts[2 * i3]! - x1) / 6, c2y = y2 - (pts[2 * i3 + 1]! - y1) / 6;
      p.bezierCurveTo(c1x, c1y, c2x, c2y, x2, y2);
      let ax = x1, ay = y1;
      for (let j = 1; j <= 5; j++) {
        const u = j / 5, v = 1 - u, bx = v * v * v * x1 + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * x2, by = v * v * v * y1 + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * y2;
        len += Math.hypot(bx - ax, by - ay); ax = bx; ay = by;
      }
    }
  }
  return { p, len: Math.max(len, 0.001) };
}
/** a hand-drawn line: a few control points a long way apart, so it bows and wobbles instead of trembling */
function roughLine(x0: number, y0: number, x1: number, y1: number, seed: number, amp = 0.75, step = 12): number[] {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(L / step));
  const nx = -dy / L, ny = dx / L, bow = (hash(seed, 11) - 0.5) * Math.min(L * 0.03, 1.8), out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, o = (jn(seed, i, amp) * (i === 0 || i === n ? 0.5 : 1)) + bow * Math.sin(Math.PI * u), e = i === 0 || i === n ? (hash(seed, i, 2) - 0.5) * 1.2 : 0;
    out.push(x0 + dx * u + nx * o + (dx / L) * e, y0 + dy * u + ny * o + (dy / L) * e);
  }
  return out;
}
function roughRR(x: number, y: number, w: number, h: number, r: number, seed: number, amp: number): number[] {
  const loop: number[] = [], step = 12;
  const edge = (x0: number, y0: number, x1: number, y1: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)); for (let i = 1; i < n; i++) loop.push(lerp(x0, x1, i / n), lerp(y0, y1, i / n)); };
  const arc = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= 3; i++) { const a = a0 + (i / 3) * (Math.PI / 2); loop.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };
  edge(x + r, y, x + w - r, y); arc(x + w - r, y + r, -Math.PI / 2); edge(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0);
  edge(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, Math.PI / 2); edge(x, y + h - r, x, y + r); arc(x + r, y + r, Math.PI);
  const n = loop.length >> 1, shift = Math.floor(hash(seed, 3) * n), out: number[] = [];
  for (let j = 0; j < n + 3; j++) {
    const i = (shift + j) % n, extra = j >= n ? 0.9 + 0.6 * (j - n) / 3 : 0;
    out.push(loop[2 * i]! + jn(seed, j, amp) + extra * (hash(seed, j, 8) - 0.3), loop[2 * i + 1]! + jn(seed + 77, j, amp) + extra * (hash(seed, j, 9) - 0.3));
  }
  return out;
}
function roughEllipse(cx: number, cy: number, rx: number, ry: number, seed: number, amp: number): number[] {
  const n = Math.max(10, Math.ceil((TAU * Math.max(rx, ry)) / 9)), a0 = hash(seed, 4) * TAU, out: number[] = [];
  for (let i = 0; i <= n + 2; i++) {
    const a = a0 + (i / n) * TAU, k = 1 + 0.025 * noise1(i * 0.7, seed) + (i > n ? 0.035 * (i - n) : 0);
    out.push(cx + Math.cos(a) * rx * k + jn(seed, i, amp) * 0.5, cy + Math.sin(a) * ry * k + jn(seed + 5, i, amp) * 0.5);
  }
  return out;
}
const GEO = new Map<string, St[]>();
const geo = (key: string, make: () => St[]): St[] => { let g = GEO.get(key); if (!g) { g = make(); GEO.set(key, g); } return g; };

/** stroke a sequence of strokes as if drawn one after the other; [a, b] is the visible window of the whole run (0..1) */
function runStrokes(c: C, list: St[], col: string, lw: number, a: number, b: number) {
  if (b - a < 0.0008) return;
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  let tot = 0;
  for (const s of list) tot += s.len;
  let acc = 0;
  for (const s of list) {
    const s0 = acc / tot, s1 = (acc + s.len) / tot; acc += s.len;
    const la = clamp((a - s0) / (s1 - s0)), lb = clamp((b - s0) / (s1 - s0));
    if (lb - la < 0.0008) continue;
    if (la <= 0.0008 && lb >= 0.9992) c.stroke(s.p);
    else { c.setLineDash([(lb - la) * s.len + 0.01, s.len * 3 + 10]); c.lineDashOffset = -la * s.len; c.stroke(s.p); c.setLineDash([]); c.lineDashOffset = 0; }
  }
}

// ------------------------------------------------------------------ hand lettering: single strokes of our own (cap height = 1 unit, baseline 0)
// Only the letters of "Release plan", "Build", "Test", "Ship" exist; anything else is skipped as a space.
const HAND: Record<string, { adv: number; s: number[][] }> = {
  R: { adv: 0.98, s: [[0.05, -0.98, 0.03, -0.5, 0.05, 0], [0.06, -0.98, 0.4, -1.02, 0.64, -0.85, 0.58, -0.6, 0.32, -0.5, 0.06, -0.5], [0.28, -0.5, 0.5, -0.25, 0.74, 0]] },
  e: { adv: 0.78, s: [[0.08, -0.3, 0.34, -0.34, 0.62, -0.37, 0.55, -0.52, 0.38, -0.6, 0.18, -0.55, 0.05, -0.35, 0.07, -0.14, 0.26, -0.01, 0.46, -0.03, 0.62, -0.12]] },
  l: { adv: 0.3, s: [[0.06, -1.18, 0.05, -0.6, 0.06, -0.02]] },
  a: { adv: 0.8, s: [[0.55, -0.5, 0.36, -0.6, 0.15, -0.5, 0.05, -0.28, 0.13, -0.07, 0.32, 0, 0.52, -0.12, 0.58, -0.3], [0.58, -0.58, 0.58, -0.25, 0.62, 0]] },
  s: { adv: 0.62, s: [[0.52, -0.5, 0.34, -0.6, 0.13, -0.52, 0.14, -0.37, 0.34, -0.3, 0.52, -0.2, 0.46, -0.04, 0.27, 0, 0.05, -0.08]] },
  p: { adv: 0.8, s: [[0.05, -0.6, 0.05, -0.2, 0.04, 0.5], [0.06, -0.5, 0.22, -0.62, 0.45, -0.55, 0.58, -0.32, 0.45, -0.07, 0.22, 0, 0.06, -0.1]] },
  n: { adv: 0.75, s: [[0.05, -0.6, 0.05, -0.3, 0.05, 0], [0.05, -0.35, 0.22, -0.58, 0.45, -0.58, 0.58, -0.38, 0.6, 0]] },
  B: { adv: 0.85, s: [[0.06, -1, 0.04, -0.5, 0.06, 0], [0.05, -0.99, 0.42, -1, 0.58, -0.85, 0.5, -0.58, 0.2, -0.52, 0.06, -0.52], [0.06, -0.52, 0.45, -0.52, 0.7, -0.3, 0.55, -0.06, 0.25, 0, 0.06, 0], [-0.04, 0, 0.1, 0.02, 0.22, 0.01]] },
  u: { adv: 0.75, s: [[0.05, -0.6, 0.05, -0.25, 0.22, -0.02, 0.45, -0.05, 0.58, -0.3, 0.58, -0.6], [0.58, -0.6, 0.58, -0.2, 0.62, 0]] },
  i: { adv: 0.3, s: [[0.05, -0.58, 0.05, -0.02], [0.08, -0.9, 0.09, -0.85]] },
  d: { adv: 0.78, s: [[0.55, -0.5, 0.34, -0.6, 0.14, -0.5, 0.05, -0.28, 0.13, -0.07, 0.33, 0, 0.52, -0.12], [0.58, -1.18, 0.57, -0.6, 0.58, -0.2, 0.62, 0]] },
  T: { adv: 0.8, s: [[0.02, -0.76, 0.35, -0.79, 0.75, -0.77], [0.4, -0.77, 0.4, -0.4, 0.41, 0]] },
  t: { adv: 0.55, s: [[0.25, -0.88, 0.24, -0.4, 0.3, -0.08, 0.5, -0.02], [0, -0.6, 0.25, -0.62, 0.5, -0.6]] },
  S: { adv: 0.7, s: [[0.65, -0.88, 0.42, -1, 0.15, -0.9, 0.15, -0.68, 0.4, -0.55, 0.62, -0.38, 0.6, -0.12, 0.35, 0, 0.05, -0.08]] },
  h: { adv: 0.75, s: [[0.05, -1.18, 0.05, -0.5, 0.05, 0], [0.05, -0.38, 0.22, -0.6, 0.45, -0.58, 0.58, -0.38, 0.6, 0]] },
  ' ': { adv: 0.45, s: [] },
};
interface HText { strokes: St[]; width: number }
const HT = new Map<string, HText>();
function handText(txt: string, seed: number): HText {
  const key = `${txt}|${seed}`;
  let r = HT.get(key);
  if (r) return r;
  let x = 0;
  const strokes: St[] = [];
  for (let ci = 0; ci < txt.length; ci++) {
    const g = HAND[txt[ci]!];
    if (!g) { x += 0.4; continue; }
    const wob = (hash(seed, ci, 1) - 0.5) * 0.035, rot = (hash(seed, ci, 2) - 0.5) * 0.07, cs = Math.cos(rot), sn = Math.sin(rot);
    g.s.forEach((pts, si) => {
      const d = pts.slice();
      for (let i = 0; i < d.length; i += 2) {
        const px = d[i]!, py = d[i + 1]!;
        d[i] = x + px * cs - py * sn + (hash(ci, i, seed + si) - 0.5) * 0.03;
        d[i + 1] = wob + px * sn + py * cs + (hash(ci, i, seed + si + 50) - 0.5) * 0.03;
      }
      strokes.push(pathOf(d));
    });
    x += g.adv;
  }
  r = { strokes, width: x };
  HT.set(key, r);
  return r;
}
/** lettering with the baseline at y, left edge x (or centred on x), cap height `size` */
function hand(c: C, ht: HText, x: number, y: number, size: number, lw: number, col: string, a = 0, b = 1, center = false) {
  c.save(); c.translate(center ? x - (ht.width * size) / 2 : x, y); c.scale(size, size);
  runStrokes(c, ht.strokes, col, lw / size, a, b);
  c.restore();
}

// ------------------------------------------------------------------ the Excalidraw page
export interface ExOpts {
  /** the diagram is drawn on over [draw0, draw1] of its sequence (heading, underline, ticks, Build, Test, arrow, Ship, icons); default 0..1 */
  draw0?: number; draw1?: number;
  /** Excalidraw's own selection frame */
  select?: 'build' | 'test' | 'ship' | 'label' | null;
  /** main menu open amount 0..1, hovered row id, tooltip 0..1 */
  menu?: number; menuHover?: string | null; tooltip?: number;
  /** the canvas wiped (0..1, dissolves the drawing) */
  cleared?: number;
  tool?: 'select' | 'text';
  /** hovered element: a tool id ('text'...) or 'menuBtn' */
  hover?: string | null;
  /** property panel (left) open amount 0..1 and kind */
  panel?: number; panelKind?: 'text' | 'actions';
  hint?: 'default' | 'text' | 'editing' | 'selected';
  /** how much of "Ship" is typed 0..1 (centred in its box, as Excalidraw does); omitted: the label is drawn on with the rest of the diagram. Text editing caret (blinks by itself) */
  label?: number; editing?: boolean; caret?: boolean;
}
export interface ExLayout {
  page: Rect; k: number;
  island: Rect; tools: Record<string, Rect>; menuBtn: Rect; menu: Rect; rows: Record<string, Rect>; panel: Rect; share: Rect;
  boxes: { build: Rect; test: Rect; ship: Rect };
  /** the text box that "Ship" is typed into (the ring's target) */
  label: Rect; tooltip: Rect;
  /** page U -> caller space */
  at: (x: number, y: number) => { x: number; y: number };
}
const PW = 676, PH = 360;
const TOOLS: [string, number][] = [['lock', 12.25], ['hand', 40.25], ['select', 63.25], ['rect', 85.75], ['diamond', 108.75], ['ellipse', 131.5], ['arrow', 154.5], ['line', 177.5], ['pencil', 200.25], ['text', 222.75], ['image', 245.25], ['eraser', 268.25], ['more', 296.25]];
const TOOL_IC: Record<string, string> = { lock: 'lock', hand: 'hand', select: 'select', rect: 'rect', diamond: 'diamond', ellipse: 'ellipse', arrow: 'arrow', line: 'line', pencil: 'pencil', text: 'textA', image: 'sticker', eraser: 'eraser' };
const TOOL_KEY: Record<string, string> = { select: 'V', rect: 'R', diamond: 'D', ellipse: 'O', arrow: 'A', line: 'L', pencil: 'P', text: 'T', image: 'N', eraser: 'E' };
interface MRow { id: string; label: string; ic: string; cy: number; sc?: string; hi?: boolean; chev?: boolean }
const MENU_ROWS: MRow[] = [
  { id: 'open', label: 'Open', ic: 'folder', cy: 47.1, sc: 'Ctrl+O' }, { id: 'save', label: 'Save to...', ic: 'download', cy: 66.3 },
  { id: 'export', label: 'Export image...', ic: 'exportImg', cy: 85.2, sc: 'Ctrl+Shift+E' }, { id: 'live', label: 'Live collaboration...', ic: 'users', cy: 104 },
  { id: 'cmd', label: 'Command palette', ic: 'bolt', cy: 122.7, sc: 'Ctrl+/', hi: true }, { id: 'find', label: 'Find on canvas', ic: 'search', cy: 141.3, sc: 'Ctrl+F' },
  { id: 'help', label: 'Help', ic: 'help', cy: 160.2, sc: '?' }, { id: 'reset', label: 'Reset the canvas', ic: 'trash', cy: 179.5 },
  { id: 'plus', label: 'Excalidraw+', ic: 'xlogo', cy: 206.2 }, { id: 'github', label: 'GitHub', ic: 'github', cy: 225 },
  { id: 'follow', label: 'Follow us', ic: 'xlogo', cy: 243.7 }, { id: 'discord', label: 'Discord chat', ic: 'discord', cy: 262.5 },
  { id: 'signup', label: 'Sign up', ic: 'login', cy: 281.4, hi: true }, { id: 'prefs', label: 'Preferences', ic: 'sliders', cy: 308.1, chev: true },
];
const BOXES = { build: R(154, 159, 114, 100), test: R(319, 159, 114, 100), ship: R(484, 159, 115, 100) };
const LABEL_BOX = R(510.7, 217, 63.7, 31);
const TIP_BOX = R(105.1, 188.1, 72, 13.5);

export function layoutExcalidraw(rect: Rect): ExLayout {
  const k = rect.w / PW, rh = rect.h / k, ddy = (rh - PH) / 2;
  const U = (x: number, y: number, w: number, h: number) => R(rect.x + x * k, rect.y + y * k, w * k, h * k);
  const D = (r: Rect) => U(r.x, r.y + ddy, r.w, r.h);
  const ix = PW / 2 - 153.75, tools: Record<string, Rect> = {}, rows: Record<string, Rect> = {};
  for (const [id, dx] of TOOLS) tools[id] = U(ix + dx - 10, 11, 20, 20);
  for (const r of MENU_ROWS) rows[r.id] = U(16, r.cy - 7, 113, 14);
  return {
    page: rect, k, island: U(ix, 8.5, 309, 25), tools, menuBtn: U(9, 8.3, 21, 21), menu: U(9.2, 33.7, 127.8, 321.1), rows,
    panel: U(9.2, 42.8, 110.8, 235), share: U(PW - 66, 8.7, 31, 20.5),
    boxes: { build: D(BOXES.build), test: D(BOXES.test), ship: D(BOXES.ship) }, label: D(LABEL_BOX), tooltip: U(TIP_BOX.x, TIP_BOX.y, TIP_BOX.w, TIP_BOX.h),
    at: (x, y) => ({ x: rect.x + x * k, y: rect.y + y * k }),
  };
}

export function drawExcalidraw(c: C, rect: Rect, t: number, o: ExOpts = {}): ExLayout {
  const L = layoutExcalidraw(rect), k = L.k;
  c.save();
  c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip();
  c.fillStyle = CANVAS; c.fillRect(rect.x, rect.y, rect.w, rect.h);
  c.translate(rect.x, rect.y); c.scale(k, k);
  exU(c, rect.h / k, t, o);
  c.restore();
  return L;
}

const sheen = (c: C, x: number, y: number, w: number, h: number, r: number, a = 1) => {
  // a cheap soft shadow: three growing translucent outlines
  for (let i = 3; i >= 1; i--) { c.fillStyle = `rgba(60,50,80,${0.028 * a})`; rr(c, x - i * 0.8, y - i * 0.5 + 0.7, w + i * 1.6, h + i * 1.6, r + i * 0.8); c.fill(); }
};

const HINT_WIDTH = new Map<string, number[]>();
const HINTS: Record<string, (string | [string])[]> = {
  default: ['To move canvas, hold ', ['Scroll wheel'], ' or ', ['Space'], ' while dragging, or use the hand tool'],
  text: ['Tip: you can also add text by double-clicking anywhere with the selection tool'],
  editing: ['Press ', ['Esc'], ' or ', ['Ctrl + Enter'], ' to finish editing, ', ['Alt + W'], ' to toggle text auto-resize'],
  selected: ['Double-click or press ', ['Enter'], ' to edit text'],
};
const HINT_T = 6.36, HINT_M = 5.7, HINT_PAD = 5.8;
function hintU(c: C, kind: string, cx: number, y: number) {
  const parts = HINTS[kind] ?? HINTS.default!;
  let ws = HINT_WIDTH.get(kind);
  if (!ws) { ws = parts.map((p) => (typeof p === 'string' ? measure(p, SM, HINT_T) : measure(p[0], MONO, HINT_M) + HINT_PAD)); HINT_WIDTH.set(kind, ws); }
  let x = cx - ws.reduce((a, b) => a + b, 0) / 2;
  parts.forEach((p, i) => {
    if (typeof p === 'string') TXT_BASE(c, p, x, y, HINT_T, SM, '#C9C3B9');
    else {
      c.strokeStyle = '#D3CDC2'; c.lineWidth = 0.6; rr(c, x + 0.5, y - 6.9, ws![i]! - 1, 9, 2.5); c.stroke();
      TXT_BASE(c, p[0], x + HINT_PAD / 2, y - 0.3, HINT_M, MONO, '#C9C3B9');
    }
    x += ws![i]!;
  });
}

function selFrame(c: C, r: Rect, full: boolean) {
  c.strokeStyle = '#7E7BD8'; c.lineWidth = 0.9; c.strokeRect(r.x, r.y, r.w, r.h);
  const hs: [number, number][] = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]];
  if (full) hs.push([r.x + r.w / 2, r.y], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h / 2], [r.x + r.w, r.y + r.h / 2]);
  hs.push([r.x + r.w / 2, r.y - 8.6]);
  c.lineWidth = 0.8;
  for (const [x, y] of hs) { c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill(); c.stroke(); }
}

/** the diagram, in page U (origin: page top-left, shifted by the caller for tall pages) */
function diagram(c: C, o: ExOpts, t: number) {
  const d0 = o.draw0 ?? 0, d1 = o.draw1 ?? 1;
  const W = (a: number, b: number): [number, number] => [clamp((d0 - a) / (b - a)), clamp((d1 - a) / (b - a))];
  const OR = '#D9501F';
  // heading, underline, emphasis ticks
  { const [a, b] = W(0, 0.2); hand(c, handText('Release plan', 3), 295, 111, 20, 2.5, EX_INK, a, b); }
  {
    const [a, b] = W(0.2, 0.26);
    const g = geo('under', () => [pathOf([...roughLine(298, 126.9, 377, 125.6, 21, 0.3), ...roughLine(377, 125.6, 455, 126.7, 23, 0.3).slice(2)]), pathOf(roughLine(304, 127.7, 450, 127.1, 22, 0.35))]);
    runStrokes(c, [g[0]!], OR, 1.55, a, b); runStrokes(c, [g[1]!], OR, 0.8, a, b);
  }
  for (const side of ['L', 'R'] as const) {
    const [a, b] = side === 'L' ? W(0.26, 0.3) : W(0.3, 0.34);
    const g = geo(`ticks${side}`, () => (side === 'L'
      ? [[277.1, 91.4, 286.7, 98.5], [275.2, 105.4, 287.1, 105.4], [277.5, 118.9, 286.9, 112]]
      : [[469, 91.4, 479, 98.3], [467.3, 105.4, 479, 105.4], [469, 118, 478.9, 112]]).map((p, i) => pathOf(roughLine(p[0]!, p[1]!, p[2]!, p[3]!, 30 + i + (side === 'R' ? 7 : 0), 0.3))));
    runStrokes(c, g, OR, 1.5, a, b);
  }
  // boxes (Build/Test white, Ship light orange)
  const box = (id: 'build' | 'test' | 'ship', slot: [number, number], fill: string, col: string, seed: number) => {
    const r = BOXES[id], [a, b] = W(slot[0], slot[1]);
    const g = geo(`box:${id}`, () => [pathOf(roughRR(r.x, r.y, r.w, r.h, 13.5, seed, 0.4)), pathOf(roughRR(r.x, r.y, r.w, r.h, 13.5, seed + 40, 0.55))]);
    const fa = clamp((b - 0.5) / 0.5) * (1 - clamp(a * 4));
    if (fa > 0.01) { const ga = c.globalAlpha; c.globalAlpha = ga * fa; c.fillStyle = fill; c.fill(g[0]!.p); c.globalAlpha = ga; }
    runStrokes(c, [g[0]!], col, 1.75, a, b); runStrokes(c, [g[1]!], col, 1.2, a, b);
  };
  box('build', [0.34, 0.45], '#FEFFFE', EX_INK, 11); box('test', [0.6, 0.7], '#FEFFFE', EX_INK, 12); box('ship', [0.85, 0.93], SHIP_FILL, OR, 13);
  // arrows
  const arrow = (id: string, x0: number, x1: number, y: number, slot: [number, number], seed: number) => {
    const [a, b] = W(slot[0], slot[1]);
    const g = geo(`arrow:${id}`, () => {
      const out: St[] = [];
      for (let p = 0; p < 2; p++) {
        const j = (i: number) => (hash(seed, p, i) - 0.5) * 0.9;
        out.push(pathOf(roughLine(x0 + p, y + p * 0.4, x1, y + p * 0.3, seed + p * 9, 0.45)));
        out.push(pathOf([x1 - 9.2 + j(1), y - 5.4 + p + j(2), x1 + j(3), y + p * 0.3 + j(4), x1 - 9.2 + j(5), y + 5.2 + p + j(6)], true));
      }
      return out;
    });
    runStrokes(c, [g[0]!, g[1]!], EX_INK, 1.5, a, b); runStrokes(c, [g[2]!, g[3]!], EX_INK, 0.9, a, b);
  };
  arrow('1', 274, 313, 209, [0.55, 0.6], 40); arrow('2', 440, 479, 209, [0.8, 0.85], 50);
  // icons
  { // </>
    const [a, b] = W(0.45, 0.5), cx = 211, cy = 193.5;
    const g = geo('icon:code', () => {
      const L = (x0: number, y0: number, x1: number, y1: number, s: number) => pathOf(roughLine(cx + x0, cy + y0, cx + x1, cy + y1, s, 0.3));
      return [L(-8.5, -12, -20.5, 0, 61), L(-20.5, 0, -8.5, 12.2, 62), L(5.5, -16.2, -5, 16.5, 63), L(9.25, -12, 21.75, 0, 64), L(21.75, 0, 9.25, 12, 65)];
    });
    runStrokes(c, g, OR, 1.95, a, b);
  }
  { // circled check
    const [a, b] = W(0.7, 0.76), cx = 376.7, cy = 192.7;
    const g = geo('icon:check', () => [pathOf(roughEllipse(cx, cy, 17.2, 16.6, 71, 0.5)), pathOf(roughLine(cx - 9.2, cy, cx - 0.9, cy + 7.9, 72, 0.25)), pathOf(roughLine(cx - 0.9, cy + 7.9, cx + 12.5, cy - 10.9, 73, 0.25))]);
    runStrokes(c, g, OR, 2.0, a, b);
  }
  { // paper plane
    const [a, b] = W(0.93, 0.975), cx = 541.5, cy = 209;
    const g = geo('icon:plane', () => {
      const P: Record<string, [number, number]> = { A: [-22.2, -19.1], T: [21.8, -34.3], C: [12.8, 1.8], B: [-0.9, -12.2], F1: [-3.5, -1.1], F2: [4.9, -6.3] };
      const e = (p: string, q: string, s: number) => pathOf(roughLine(cx + P[p]![0], cy + P[p]![1], cx + P[q]![0], cy + P[q]![1], s, 0.3));
      return [e('A', 'T', 81), e('T', 'C', 82), e('C', 'B', 83), e('B', 'A', 84), e('T', 'B', 85), e('B', 'F1', 86), e('F1', 'F2', 87), e('F2', 'B', 88)];
    });
    runStrokes(c, g, OR, 1.9, a, b);
  }
  // labels: Build and Test are drawn, Ship is typed
  { const [a, b] = W(0.5, 0.55); hand(c, handText('Build', 5), 211, 238.8, 16, 2.1, EX_INK, a, b, true); }
  { const [a, b] = W(0.76, 0.8); hand(c, handText('Test', 6), 376, 238.4, 16, 2.1, EX_INK, a, b, true); }
  const typed = o.label !== undefined, n = typed ? Math.floor(clamp(o.label!) * 4 + 0.001) : 4;
  const ht = handText('Ship'.slice(0, n), 9);
  if (typed) { if (n > 0) hand(c, ht, 541.5, 239, 16, 2.1, EX_INK, 0, 1, true); }
  else { const [a, b] = W(0.975, 1); hand(c, ht, 541.5, 239, 16, 2.1, EX_INK, a, b, true); }
  if (o.editing && (o.caret ?? Math.floor(t * 2.2) % 2 === 0)) {
    const cx = 541.5 + (n > 0 ? (ht.width * 16) / 2 + 2.2 : 0);
    c.strokeStyle = EX_INK; c.lineWidth = 0.9; c.beginPath(); c.moveTo(cx, 222.5); c.lineTo(cx, 245.5); c.stroke();
  }
  if (o.select === 'label' && n > 0) { const w = ht.width * 16 + 5.5; selFrame(c, R(541.5 - w / 2, 217.4, w, 30.2), false); }
  else if (o.select && o.select !== 'label') { const r = BOXES[o.select]; selFrame(c, R(r.x - 4, r.y - 4, r.w + 8, r.h + 8), true); }
}
function exU(c: C, rh: number, t: number, o: ExOpts) {
  const ddy = (rh - PH) / 2, ca = 1 - ease.outCubic(clamp(o.cleared ?? 0));
  if (ca > 0.004) { c.save(); c.translate(0, ddy); c.globalAlpha *= ca; diagram(c, o, t); c.restore(); }
  pageUI(c, rh, o);
  const pa = clamp(o.panel ?? 0), ma = clamp(o.menu ?? 0);
  if (pa > 0.004) panelU(c, o, pa);
  if (ma > 0.004) menuU(c, o, ma);
}

function pageUI(c: C, rh: number, o: ExOpts) {
  const hov = o.hover ?? null, tool = o.tool ?? 'select', ix = PW / 2 - 153.75;
  c.fillStyle = hov === 'menuBtn' || (o.menu ?? 0) > 0.5 ? SEL_BG : BTN_BG; rr(c, 9, 8.3, 21, 21, 4.5); c.fill();
  ic(c, 'menu', 19.5, 18.8, 9.6, '#4A4A55', 2.1);
  // the tool island
  sheen(c, ix, 8.5, 309, 25, 5.5);
  c.fillStyle = ISLAND; rr(c, ix, 8.5, 309, 25, 5.5); c.fill();
  c.strokeStyle = '#ECEBF1'; c.lineWidth = 0.7; rr(c, ix + 0.35, 8.85, 308.3, 24.3, 5.2); c.stroke();
  c.lineWidth = 0.8; c.beginPath(); c.moveTo(ix + 25.75, 13); c.lineTo(ix + 25.75, 29); c.moveTo(ix + 283.25, 13); c.lineTo(ix + 283.25, 29); c.stroke();
  for (const [id, dx] of TOOLS) {
    const cx = ix + dx;
    if (id === 'more') { for (let i = -1; i <= 1; i++) dot(c, cx, 21 + i * 3.2, 0.95, '#555560'); continue; }
    const active = id === tool, hv = hov === id;
    if (active || hv) { c.fillStyle = active ? SEL_BG : '#EFEFF6'; rr(c, cx - 10, 11, 20, 20, 4.5); c.fill(); }
    ic(c, TOOL_IC[id]!, cx, 21, 10.2, active ? (id === 'text' ? '#4F4BC6' : '#233A73') : '#4A4A55', active ? 2.2 : 1.9);
    const kk = TOOL_KEY[id];
    if (kk) TXT_BASE(c, kk, cx + 5.4, 29.4, 3.3, SM, '#BDBDC8');
  }
  hintU(c, o.hint ?? 'default', 338.5, 47.6);
  // share + sidebar
  c.fillStyle = VIOLET; rr(c, 610, 8.7, 31.3, 20.5, 5); c.fill();
  TXT_BASE(c, 'Share', 625.6, 21.8, 6.4, SM, '#F1F0FF', 'center');
  c.fillStyle = BTN_BG; rr(c, 648, 8.7, 20.9, 20.5, 5); c.fill();
  sidebarIc(c, 658.4, 18.95);
  // bottom: zoom, undo/redo, shield, help
  const by = rh - 29.5;
  c.fillStyle = BTN_BG; rr(c, 9.75, by, 55, 20.7, 5); c.fill(); rr(c, 69.4, by, 41.6, 20.7, 5); c.fill();
  TXT_BASE(c, '100%', 17.75, by + 13.8, 6.75, SM, '#4A4A55');
  ic(c, 'mapIc', 53.75, by + 10.4, 8.6, '#4A4A55', 1.9);
  ic(c, 'undo', 80.4, by + 10.4, 8.4, '#4A4A55', 2); ic(c, 'redo', 100.4, by + 10.4, 8.4, '#C3C3CE', 2);
  { // the shield
    const p = new Path2D(ICONS.shield!), k = 11.5 / 24;
    c.save(); c.translate(637.2 - 5.75, by + 9.7 - 6); c.scale(k, k); c.fillStyle = VIOLET; c.fill(p); c.restore();
    ic(c, 'check', 637.2, by + 9.9, 8, '#FFFFFF', 3);
  }
  c.fillStyle = BTN_BG; rr(c, 648, by, 20.7, 20.7, 5); c.fill();
  ic(c, 'help', 658.35, by + 10.35, 9, '#4F4F5A', 2.1);
}
/** the sidebar toggle: a rounded square with a divider and the right pane filled */
function sidebarIc(c: C, cx: number, cy: number) {
  c.strokeStyle = '#3E3E48'; c.lineWidth = 1.5; rr(c, cx - 5, cy - 5, 10, 10, 1.8); c.stroke();
  c.fillStyle = '#3E3E48'; c.fillRect(cx + 0.6, cy - 4.2, 3.8, 8.4);
}

function panelU(c: C, o: ExOpts, a: number) {
  const ea = ease.outCubic(a), kind = o.panelKind ?? 'text', h = kind === 'actions' ? 273 : 235, X = 9.2, Y = 42.8, Wd = 110.8;
  c.save(); c.globalAlpha *= ea; c.translate(-7 * (1 - ea), 0);
  sheen(c, X, Y, Wd, h, 6);
  c.fillStyle = '#FFFFFF'; rr(c, X, Y, Wd, h, 6); c.fill();
  c.strokeStyle = '#EEEDF2'; c.lineWidth = 0.6; rr(c, X + 0.3, Y + 0.3, Wd - 0.6, h - 0.6, 5.7); c.stroke();
  const lab = (s: string, y: number) => TXT_BASE(c, s, 16, y, 6.1, SM, '#62626C');
  const seg = (x: number, y: number, w: number, hh: number, on: boolean) => { c.fillStyle = on ? SEL_BG : '#F6F5F3'; rr(c, x, y, w, hh, 4.2); c.fill(); };
  lab('Stroke', 56.6);
  ['#1E1E1E', '#E0502A', '#2F9E5B', '#1E64AA', '#E8962B'].forEach((col, i) => { c.fillStyle = col; rr(c, 15.7 + i * 15.4, 64.3, 12.5, 12, 2.4); c.fill(); });
  c.strokeStyle = '#B9B8D6'; c.lineWidth = 1.4; rr(c, 14.5, 63.2, 15, 14.2, 3.3); c.stroke();
  c.strokeStyle = '#E6E5EC'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(90.5, 62.5); c.lineTo(90.5, 78); c.stroke();
  c.fillStyle = '#1E1E1E'; rr(c, 98.5, 63.6, 14.2, 13.6, 3); c.fill(); c.strokeStyle = '#D6D5DE'; c.lineWidth = 0.8; rr(c, 98.1, 63.2, 15, 14.4, 3.3); c.stroke();
  lab('Font family', 91.7);
  [16.2, 39.2, 61.8, 89.2].forEach((x, i) => { seg(x, 97.5, 17.6, 17.5, i === 0); ic(c, ['pencil', 'textA', 'codeFont', 'textA'][i]!, x + 8.8, 106.25, 8.4, i === 0 ? '#4F4BC6' : '#4A4A55', 2); });
  lab('Font size', 129);
  ['S', 'M', 'L', 'XL'].forEach((s, i) => { const x = [16, 38.8, 61.8, 84.3][i]!; seg(x, 135.7, 18, 18, i === 3); TXT_BASE(c, s, x + 9, 147.1, 7.2, SM, i === 3 ? '#4F4BC6' : '#4A4A55', 'center'); });
  lab('Text align', 167.5);
  ['alignL', 'alignC', 'alignR'].forEach((s, i) => { const x = [16, 38.8, 61.8][i]!; seg(x, 174, 18, 17.7, i === 1); ic(c, s, x + 9, 182.85, 8.2, i === 1 ? '#4F4BC6' : '#4A4A55', 2.1); });
  lab('Opacity', 205.7);
  c.strokeStyle = '#CFCFE8'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(16, 215.6); c.lineTo(108.8, 215.6); c.stroke();
  dot(c, 108.8, 215.6, 4.4, '#3A3A40');
  TXT_BASE(c, '0', 15.5, 227.6, 4.4, SM, '#9A9AA6'); TXT_BASE(c, '100', 112, 227.6, 4.4, SM, '#9A9AA6', 'right');
  lab('Layers', 243.9);
  ['toBack', 'back1', 'fwd1', 'toFront'].forEach((s, i) => { const x = [16.2, 39.2, 61.8, 84.8][i]!; seg(x, 249.7, 17.6, 17.5, false); ic(c, s, x + 8.8, 258.45, 8, '#4A4A55', 2); });
  if (kind === 'actions') {
    lab('Actions', 282);
    ['copy', 'trash', 'link'].forEach((s, i) => { const x = [16, 38.8, 61.8][i]!; seg(x, 288, 18, 17.7, false); ic(c, s, x + 9, 296.85, 8.2, '#4A4A55', 2); });
  }
  c.restore();
}

function menuU(c: C, o: ExOpts, a: number) {
  const ea = ease.outCubic(a), X = 9.2, Y = 33.7, Wd = 127.8, H = 321.1;
  c.save();
  c.globalAlpha *= clamp(a * 1.7);
  const sc = 0.955 + 0.045 * ea; c.translate(X, Y); c.scale(sc, sc); c.translate(-X, -Y);
  sheen(c, X, Y, Wd, H, 6.5, 1.2);
  c.fillStyle = '#FFFFFF'; rr(c, X, Y, Wd, H, 6.5); c.fill();
  c.strokeStyle = '#E9E8EE'; c.lineWidth = 0.6; rr(c, X + 0.3, Y + 0.3, Wd - 0.6, H - 0.6, 6.2); c.stroke();
  for (const r of MENU_ROWS) {
    const hv = o.menuHover === r.id;
    if (hv) { c.fillStyle = '#ECECF4'; rr(c, 16, r.cy - 7, 113, 14, 3.6); c.fill(); }
    const col = r.hi ? '#6862D8' : '#5F5F6A';
    if (r.id === 'plus') ic(c, 'xlogo', 22.5, r.cy, 7.4, '#1E1E1E', 3.4); else ic(c, r.ic, 22.5, r.cy, 7.8, col, 1.8);
    TXT_BASE(c, r.label, 33.1, r.cy + 2.55, r.hi ? 7.3 : 7.1, r.hi ? SB : SM, r.hi ? '#6862D8' : '#4C4C57');
    if (r.sc) TXT_BASE(c, r.sc, 127, r.cy + 2.4, 6.4, SM, r.hi ? '#A5A2E2' : '#B8B8C3', 'right');
    if (r.chev) ic(c, 'chevR', 122.5, r.cy, 6.4, '#7A7A86', 2.2);
  }
  c.strokeStyle = '#EEEDF3'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(16, 193.2); c.lineTo(129, 193.2); c.moveTo(16, 294.8); c.lineTo(129, 294.8); c.stroke();
  // theme switch and language
  TXT_BASE(c, 'Theme', 18.7, 329.5, 7.1, SM, '#4C4C57');
  c.fillStyle = '#F6F5F9'; rr(c, 66.3, 318.2, 60.7, 17.6, 5); c.fill(); c.strokeStyle = '#ECEBF2'; c.lineWidth = 0.6; rr(c, 66.5, 318.4, 60.3, 17.2, 4.8); c.stroke();
  c.fillStyle = VIOLET; rr(c, 67.7, 319.8, 18.4, 14.4, 4); c.fill();
  ic(c, 'sun', 76.9, 327, 8.2, '#FFFFFF', 2); ic(c, 'moon', 96.4, 327, 8, '#8584D4', 2); ic(c, 'monitor', 115.4, 327, 8.2, '#6F6DC8', 2);
  // the language box runs off the menu's bottom edge: an open outline
  c.strokeStyle = '#DEDDE6'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(18.7, Y + H); c.lineTo(18.7, 347.8); c.arcTo(18.7, 343.3, 23.2, 343.3, 4.5); c.lineTo(122, 343.3); c.arcTo(126.5, 343.3, 126.5, 347.8, 4.5); c.lineTo(126.5, Y + H); c.stroke();
  TXT_BASE(c, 'English', 24.8, 353.1, 6.8, SM, '#4C4C57'); ic(c, 'chevU', 117.3, 350.6, 6, '#3D3D46', 3);
  c.fillStyle = '#D2D2E8'; rr(c, 133.7, 36.2, 1.6, 276, 0.8); c.fill();
  const tp = clamp(o.tooltip ?? 0);
  if (tp > 0.01) {
    c.globalAlpha *= tp;
    c.fillStyle = '#060504'; rr(c, TIP_BOX.x, TIP_BOX.y + 1.2 * (1 - tp), TIP_BOX.w, TIP_BOX.h, 1.2); c.fill();
    TXT_BASE(c, 'Reset the canvas', TIP_BOX.x + TIP_BOX.w / 2, TIP_BOX.y + 9.3 + 1.2 * (1 - tp), 6.9, SM, '#F1F0F2', 'center');
  }
  c.restore();
}
// ------------------------------------------------------------------ DeskDive's click-target ring (the marker the HUD overlay draws around what it is about to click)
export interface RingOpts {
  s?: number;
  /** appear 0..1: scales in from 1.16x and fades */
  a?: number;
  /** how far the ring's outer edge stands off the element (U, the GIF: 4.5 to 5.5) and its corner radius (U) */
  pad?: number; r?: number;
  /** 0..1 progress of a click ping (an orange ring that grows and fades) */
  ping?: number;
}
/** a 3 U ring: 1 U dark brown, 1 U orange, 1 U dark brown, between thin white halos; its outer edge stands `pad` U off `rect` */
export function drawRing(c: C, rect: Rect, o: RingOpts = {}) {
  const s = o.s ?? 1, a = clamp(o.a ?? 1);
  if (a <= 0.003) return;
  const pad = (o.pad ?? 5) * s, r = (o.r ?? Math.min(7, 2 + rect.h * 0.35 / s)) * s, k = 1 + 0.16 * (1 - ease.outCubic(a));
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2, hw = (rect.w / 2 + pad - 1.5 * s) * k, hh = (rect.h / 2 + pad - 1.5 * s) * k;
  c.save(); c.globalAlpha *= clamp(a / 0.55);
  const pg = o.ping ?? 0;
  if (pg > 0 && pg < 1) {
    const g = ease.outCubic(pg), e = 7 * s * g;
    c.strokeStyle = rgb('#E0602F', 0.55 * (1 - pg)); c.lineWidth = 2 * s * (1 - 0.5 * pg);
    rr(c, cx - hw - e, cy - hh - e, 2 * (hw + e), 2 * (hh + e), r + e); c.stroke();
  }
  rr(c, cx - hw, cy - hh, 2 * hw, 2 * hh, Math.max(1, r - 1.5 * s));
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 5 * s; c.stroke();
  c.strokeStyle = TARGET_EDGE; c.lineWidth = 3 * s; c.stroke();
  c.strokeStyle = TARGET; c.lineWidth = 1.05 * s; c.stroke();
  c.restore();
}

// ------------------------------------------------------------------ cursors (X11 theme of the GIF: a navy arrow with a pale rim)
export type CursorKind = 'arrow' | 'hand' | 'cross' | 'ibeam';
const CUR_HAND = new Path2D('M4.4 9.4 L4.4 2 Q4.4 0 6.1 0 Q7.8 0 7.8 2 L7.8 6.4 Q8 5.6 9.2 5.6 Q10.5 5.6 10.6 6.9 Q10.9 6.1 12 6.2 Q13.2 6.3 13.2 7.6 Q13.5 6.9 14.5 6.9 Q15.6 7 15.6 8.5 L15.6 12.1 Q15.6 15.8 12 15.8 L8.6 15.8 Q6.6 15.8 5.5 14.3 L2 10.1 Q1.4 9.3 2.1 8.7 Q2.9 8.1 3.6 8.8 Z');
const CUR_NAVY = '#16325A', CUR_NAVY_L = '#2C5B97', CUR_RIM = '#F4F6FA';
/** (x, y) is the hot spot; `s` px per U; press 0..1 squeezes it; 'arrow' is the kit's pointer() in navy, 'cross' and 'ibeam' are centred on (x, y) */
export function drawCursor(c: C, x: number, y: number, kind: CursorKind, o: { s?: number; press?: number; a?: number } = {}) {
  const s = o.s ?? 1, pr = o.press ?? 0, a = o.a ?? 1;
  if (a <= 0.003) return;
  c.save(); c.globalAlpha *= a;
  if (kind === 'arrow') {
    // the kit's pointer(), in the GIF's navy with a pale rim (its tip is at (0, 0), 40 x 61 units)
    pointer(c, x, y, s * 0.27, CUR_NAVY, CUR_RIM, pr);
    c.restore();
    return;
  }
  c.translate(x, y); const k = s * (1 - 0.1 * pr); c.scale(k, k);
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (kind === 'hand') {
    c.translate(-6.1, -0.3);
    c.save(); c.translate(0.5, 0.9); c.fillStyle = 'rgba(20,16,10,0.2)'; c.fill(CUR_HAND); c.restore();
    c.strokeStyle = CUR_RIM; c.lineWidth = 2.2; c.stroke(CUR_HAND);
    c.fillStyle = CUR_NAVY; c.fill(CUR_HAND);
    c.strokeStyle = CUR_NAVY_L; c.lineWidth = 0.7; c.beginPath(); c.moveTo(6.1, 1.4); c.lineTo(6.1, 7); c.stroke();
  } else if (kind === 'cross') {
    c.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { c.moveTo(dx * 1.7, dy * 1.7); c.lineTo(dx * 5.8, dy * 5.8); }
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = '#101A26'; c.lineWidth = 1.1; c.stroke();
    dot(c, 0, 0, 0.9, '#E2582B');
  } else {
    c.beginPath(); c.moveTo(0, -6.6); c.lineTo(0, 6.6); c.moveTo(-2.4, -6.6); c.lineTo(2.4, -6.6); c.moveTo(-2.4, 6.6); c.lineTo(2.4, 6.6);
    c.strokeStyle = 'rgba(255,255,255,0.92)'; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = '#101A26'; c.lineWidth = 1.15; c.stroke();
  }
  c.restore();
}

// ------------------------------------------------------------------ the mark and the wordmark
const LOGO = { top: [0.658, 0.003], left: [0, 0.564], br: [1, 1], fold: [0.431, 0.436] } as const;
/** the DeskDive mark: a folded paper plane seen from above (two facets). (x, y) = top-left of its size x size box; col = the light facet (the dark one is derived) */
export function drawLogo(c: C, x: number, y: number, size: number, col = BRAND) {
  const P = (p: readonly number[]) => [x + p[0]! * size, y + p[1]! * size] as const;
  const T = P(LOGO.top), L = P(LOGO.left), B = P(LOGO.br), F = P(LOGO.fold);
  c.save(); c.lineJoin = 'miter';
  // the whole arrowhead in the light colour first, the dark facet over it: no hairline along the fold
  c.fillStyle = col; c.beginPath(); c.moveTo(L[0], L[1]); c.lineTo(F[0], F[1]); c.lineTo(T[0], T[1]); c.lineTo(B[0], B[1]); c.closePath(); c.fill();
  c.fillStyle = col === BRAND ? BRAND_DARK : mix(col, '#000000', 0.22); c.beginPath(); c.moveTo(F[0], F[1]); c.lineTo(T[0], T[1]); c.lineTo(B[0], B[1]); c.closePath(); c.fill();
  c.restore();
}
const WM = F.archivo(75, 900);
/** "DeskDive" set to sit next to a mark of `size`: (x, y) = left edge and the vertical centre of the cap height */
export function drawWordmark(c: C, x: number, y: number, size: number, col = INK) {
  const fs = size * 0.958;
  c.save(); c.font = font(WM, fs); c.letterSpacing = `${size * 0.0141}px`; c.fillStyle = col; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.fillText('DeskDive', x, y + fs * 0.344);
  c.restore();
}
/** width of drawWordmark's text at `size` */
export function wordmarkWidth(size: number) { return measure('DeskDive', WM, size * 0.958, size * 0.0141); }
/** mark + wordmark, the pair centred on (cx, cy); returns the lockup's box */
export function drawLockup(c: C, cx: number, cy: number, size: number, o: { col?: string; ink?: string; gap?: number } = {}): Rect {
  const gap = (o.gap ?? 0.318) * size, ww = wordmarkWidth(size), total = size + gap + ww, x0 = cx - total / 2;
  drawLogo(c, x0, cy - size / 2, size, o.col);
  drawWordmark(c, x0 + size + gap, cy + 0.027 * size, size, o.ink);
  return R(x0, cy - size / 2, total, size);
}

// ------------------------------------------------------------------ the scripted screen: the GIF's sequence in 10 s
export type Ending = 'stop' | 'confirm' | 'cancel';
/**
 * Key moments in seconds of local time at speed 1 (the GIF's 8.5 s of screen, stretched x1.1 and held; o.speed divides them: see demoMoments).
 *   T_APPEAR     the HUD slides in, "Ready"                       T_RUNNING   green dot, "Running": DeskDive starts working
 *   T_RING       the target ring appears on the text tool         T_GLIDE     the pointer leaves its resting place for the text tool
 *   T_TOOL       the pointer lands on "A"                         T_CLICK     press on the text tool: the property panel opens
 *   T_RING_BOX   the ring jumps to the Ship box                   T_BOX       click in the Ship box: the text editor opens (I-beam)
 *   T_TYPE..T_TYPED  "Ship" is typed                              T_SELECT    Esc: the text is selected (frame + handles, panel adds Actions)
 *   T_PANEL_OFF  the panel closes                                 T_PARK      the pointer parks at the lower right
 *   T_RING_MENU  the ring jumps to the hamburger                  T_MENU      press on the hamburger: the main menu opens
 *   T_RESET      the pointer lands on "Reset the canvas" (ring + row highlight)
 *   T_CONFIRM    the HUD gates the destructive click: "Confirm action?", "Auto-cancels in 10s" counting down (T_CONFIRM + 1 s: 9s ...)
 *   T_TIP        the browser tooltip "Reset the canvas"           T_LEAVE     the pointer leaves the row for the HUD
 *   T_HOVER      the pointer reaches Cancel (ending 'confirm': Confirm)
 *   T_PRESS      the press: Cancel -> "Paused - you have control" / Confirm -> the canvas is wiped, "Running"
 *   T_STOP_HOVER, T_STOP_PRESS   ending 'stop': the pointer moves on to Stop and presses it -> "Stopped"
 */
export const T_APPEAR = 0, T_RUNNING = 0.28, T_RING = 0.46, T_GLIDE = 0.74, T_TOOL = 1.1, T_CLICK = 1.21, T_PANEL = 1.29, T_RING_BOX = 1.93, T_BOX_IN = 2.15, T_BOX = 2.42,
  T_TYPE = 2.7, T_TYPED = 3.07, T_SELECT = 3.2, T_PANEL_OFF = 3.5, T_PARK = 3.76, T_RING_MENU = 4.4, T_AT_MENU = 4.77, T_MENU = 4.95, T_RING_RESET = 5.23, T_RESET = 5.5,
  T_CONFIRM = 5.78, T_TIP = 6.05, T_LEAVE = 7.25, T_HOVER = 7.6, T_PRESS = 8.07, T_STOP_HOVER = 8.85, T_STOP_PRESS = 9.07, T_END = 10;

export interface Moments {
  appear: number; running: number; ring: number; glide: number; tool: number; click: number; panel: number; ringBox: number; boxIn: number; box: number; type: number; typed: number;
  select: number; panelOff: number; park: number; ringMenu: number; atMenu: number; menu: number; ringReset: number; reset: number; confirm: number; tip: number; leave: number;
  hover: number; press: number;
  /** the pill turns 'paused' (cancel, stop) / 'running' again (confirm); NaN when the ending does not have it */
  paused: number; resumed: number;
  /** the canvas wipe starts / ends (ending 'confirm') */
  clearStart: number; clearEnd: number;
  stopHover: number; stopPress: number; stopped: number;
  menuClose: number; end: number; speed: number; ending: Ending;
}
let LASTM: Readonly<Moments> | null = null;
export function demoMoments(ending: Ending = 'stop', speed = 1): Readonly<Moments> {
  speed = Math.max(0.05, speed);
  if (LASTM && LASTM.ending === ending && LASTM.speed === speed) return LASTM;
  const k = 1 / speed, m = (v: number) => v * k, conf = ending === 'confirm', stop = ending === 'stop';
  return LASTM = {
    appear: m(T_APPEAR), running: m(T_RUNNING), ring: m(T_RING), glide: m(T_GLIDE), tool: m(T_TOOL), click: m(T_CLICK), panel: m(T_PANEL), ringBox: m(T_RING_BOX), boxIn: m(T_BOX_IN), box: m(T_BOX),
    type: m(T_TYPE), typed: m(T_TYPED), select: m(T_SELECT), panelOff: m(T_PANEL_OFF), park: m(T_PARK), ringMenu: m(T_RING_MENU), atMenu: m(T_AT_MENU), menu: m(T_MENU),
    ringReset: m(T_RING_RESET), reset: m(T_RESET), confirm: m(T_CONFIRM), tip: m(T_TIP), leave: m(T_LEAVE), hover: m(T_HOVER), press: m(T_PRESS),
    paused: conf ? NaN : m(T_PRESS + 0.08), resumed: conf ? m(T_PRESS + 0.08) : NaN,
    clearStart: conf ? m(T_PRESS + 0.25) : NaN, clearEnd: conf ? m(T_PRESS + 0.85) : NaN,
    stopHover: stop ? m(T_STOP_HOVER) : NaN, stopPress: stop ? m(T_STOP_PRESS) : NaN, stopped: stop ? m(T_STOP_PRESS + 0.09) : NaN,
    menuClose: m(T_PRESS + (conf ? 0.18 : 0.23)), end: m(T_END), speed, ending,
  };
}

export interface DemoOpts {
  ending?: Ending;
  /** time scale: the 10 s script plays in 10/speed seconds */
  speed?: number;
  /** seconds on the gate's clock when it opens (default 10) and the gate's sub-line */
  countdown?: number; sub?: string;
  /** pointer size multiplier (default 1.25: a little larger than the GIF's, for video), or false to hide it */
  cursor?: number | false;
  /** draw the HUD pill (default true) and the desktop's drop shadow (default true) */
  hud?: boolean; shadow?: boolean;
}
export interface DemoHit {
  /** the 16:10 screen as drawn, px per U */
  rect: Rect; s: number;
  /** script time after clamping to [0, end] */
  tl: number;
  cursor: { x: number; y: number; kind: CursorKind; press: number };
  pill: PillHit; ex: ExLayout; chrome: ChromeHit;
  /** the target ring currently shown (null when hidden) */
  ring: Rect | null;
  moments: Readonly<Moments>;
}

interface WP { t: number; x: number; y: number; k: CursorKind }
interface RingSeg { t0: number; t1: number; r: Rect; pad: number; click: number }
interface Plan { LU: ExLayout; confirmP: ReturnType<typeof pillRects>; pausedP: ReturnType<typeof pillRects>; wp: WP[]; rings: RingSeg[] }
const PLANS = new Map<string, Plan>();

/** the whole screen is 821 x 513 U; the window 680 x 412 at (70, 60); the HUD hangs 10 U from the top, centred */
const WIN_X = 70, WIN_Y = 60, PILL_CX = 410.5, PILL_Y = 10;

let LAST: { ending: Ending; speed: number; sub: string; M: Moments; P: Plan } | null = null;
function planFor(M: Moments, sub: string): Plan {
  if (LAST && LAST.ending === M.ending && LAST.speed === M.speed && LAST.sub === sub) return LAST.P;
  const key = `${M.ending}|${M.speed}|${sub}`;
  let P = PLANS.get(key);
  if (P) { LAST = { ending: M.ending, speed: M.speed, sub, M, P }; return P; }
  if (PLANS.size > 24) PLANS.clear();
  const LU = layoutExcalidraw(R(WIN_X + CH_FRAME, WIN_Y + CH_TOP, 676, 360));
  const confirmP = pillRects('confirm', PILL_CX, PILL_Y, 1, sub), pausedP = pillRects('paused', PILL_CX, PILL_Y, 1, sub);
  const A = ctrU(LU.tools.text!), B = ctrU(LU.label), H = ctrU(LU.menuBtn), RS = LU.rows.reset!;
  const cancel = ctrU(confirmP.rects.cancel!), confirm = ctrU(confirmP.rects.confirm!), stop = ctrU(pausedP.rects.stop!);
  const rest: [number, number] = [236, 407], idle: [number, number] = [687, 393], away: [number, number] = [576, 30];
  const aTip: [number, number] = [A[0] + 5, A[1] + 7], hTip: [number, number] = [H[0] + 1, H[1] + 2], rTip: [number, number] = [RS.x + 84, RS.y + 7];
  const wp: WP[] = [
    { t: 0, x: rest[0], y: rest[1], k: 'arrow' }, { t: M.glide, x: rest[0], y: rest[1], k: 'arrow' },
    { t: M.tool, x: aTip[0], y: aTip[1], k: 'hand' }, { t: M.click + 0.45 / M.speed, x: aTip[0], y: aTip[1], k: 'cross' },
    { t: M.boxIn, x: B[0] - 22, y: B[1] - 14, k: 'cross' }, { t: M.box - 0.02, x: B[0], y: B[1], k: 'cross' }, { t: M.box + 0.12, x: B[0], y: B[1], k: 'ibeam' },
    { t: M.select, x: B[0], y: B[1], k: 'arrow' }, { t: M.select + 0.25 / M.speed, x: B[0] + 12, y: B[1] + 10, k: 'arrow' },
    { t: M.park, x: idle[0], y: idle[1], k: 'arrow' }, { t: M.ringMenu + 0.08 / M.speed, x: idle[0], y: idle[1], k: 'arrow' },
    { t: M.atMenu, x: hTip[0], y: hTip[1], k: 'hand' }, { t: M.menu + 0.32 / M.speed, x: hTip[0], y: hTip[1], k: 'hand' },
    { t: M.reset, x: rTip[0], y: rTip[1], k: 'hand' }, { t: M.leave, x: rTip[0], y: rTip[1], k: 'arrow' },
  ];
  if (M.ending === 'confirm') {
    wp.push({ t: M.hover, x: confirm[0], y: confirm[1], k: 'arrow' }, { t: M.press + 0.4 / M.speed, x: confirm[0], y: confirm[1], k: 'arrow' }, { t: M.end, x: away[0] + 60, y: away[1] + 40, k: 'arrow' });
  } else {
    wp.push({ t: M.hover, x: cancel[0], y: cancel[1], k: 'arrow' });
    if (M.ending === 'stop') wp.push({ t: M.press + 0.18 / M.speed, x: cancel[0], y: cancel[1], k: 'arrow' }, { t: M.stopHover, x: stop[0], y: stop[1], k: 'arrow' }, { t: M.stopPress + 0.2 / M.speed, x: stop[0], y: stop[1], k: 'arrow' }, { t: M.end, x: away[0], y: away[1], k: 'arrow' });
    else wp.push({ t: M.end, x: cancel[0], y: cancel[1], k: 'arrow' });
  }
  const offReset = M.ending === 'confirm' ? M.press + 0.1 : M.paused;
  const rings: RingSeg[] = [
    { t0: M.ring, t1: M.ringBox, r: LU.tools.text!, pad: 5.5, click: M.click }, { t0: M.ringBox, t1: M.ringMenu, r: LU.label, pad: 5, click: M.box },
    { t0: M.ringMenu, t1: M.ringReset, r: LU.menuBtn, pad: 5.5, click: M.menu }, { t0: M.ringReset, t1: offReset, r: R(RS.x, RS.y, RS.w, RS.h), pad: 4.5, click: M.press },
  ];
  P = { LU, confirmP, pausedP, wp, rings };
  PLANS.set(key, P);
  LAST = { ending: M.ending, speed: M.speed, sub, M, P };
  return P;
}

function ctrU(r: Rect): [number, number] { return [r.x + r.w / 2, r.y + r.h / 2]; }

function cursorAt(tl: number, wp: WP[]): { x: number; y: number; kind: CursorKind } {
  if (tl <= wp[0]!.t) return { x: wp[0]!.x, y: wp[0]!.y, kind: wp[0]!.k };
  for (let i = 1; i < wp.length; i++) {
    const a = wp[i - 1]!, b = wp[i]!;
    if (tl <= b.t) {
      const d = b.t - a.t, u = d > 1e-6 ? clamp((tl - a.t) / d) : 1, e = ease.inOutCubic(u);
      // a small arc so a glide does not run on a ruler
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, bow = l * 0.045 * Math.sin(Math.PI * u);
      return { x: lerp(a.x, b.x, e) - (dy / l) * bow, y: lerp(a.y, b.y, e) + (dx / l) * bow, kind: a.k };
    }
  }
  const z = wp[wp.length - 1]!;
  return { x: z.x, y: z.y, kind: z.k };
}

export function drawDemoScreen(c: C, x: number, y: number, w: number, h: number, t: number, o: DemoOpts = {}): DemoHit {
  const ending = o.ending ?? 'stop', speed = Math.max(0.05, o.speed ?? 1), sub = o.sub ?? SUB_DEFAULT, cd = o.countdown ?? 10;
  const M = demoMoments(ending, speed), tl = clamp(t, 0, M.end), P = planFor(M, sub), conf = ending === 'confirm';
  const s = Math.min(w / SCREEN_W, h / SCREEN_H), ox = x + (w - SCREEN_W * s) / 2, oy = y + (h - SCREEN_H * s) / 2;
  const rect = R(ox, oy, SCREEN_W * s, SCREEN_H * s);
  const X = (u: number) => ox + u * s, Y = (u: number) => oy + u * s, RU = (r: Rect) => R(X(r.x), Y(r.y), r.w * s, r.h * s);
  const fd = (v: number) => v / speed;

  // ---- desktop, top bar
  if (o.shadow !== false) boxShadow(c, ox, oy, rect.w, rect.h, 28 * s, 0.17, { dy: 8 * s, r: 12 * s });
  // the desktop: a soft vertical gradient in four bands around the window (which is opaque and covers the overlaps), not one big fill
  {
    const g = c.createLinearGradient(0, oy, 0, oy + rect.h); g.addColorStop(0, '#EAE6DD'); g.addColorStop(0.6, '#E3DED2'); g.addColorStop(1, '#DCD6CA');
    const wx0 = X(WIN_X + 1.5), wx1 = X(WIN_X + 678.5), wy0 = Y(WIN_Y + 1.5), wy1 = Y(WIN_Y + 410.5), top = Y(13);
    c.fillStyle = g;
    c.fillRect(ox, top, rect.w, wy0 - top); c.fillRect(ox, wy0, wx0 - ox, wy1 - wy0); c.fillRect(wx1, wy0, ox + rect.w - wx1, wy1 - wy0);
    c.beginPath(); c.roundRect(ox, wy1, rect.w, oy + rect.h - wy1, [0, 0, 12 * s, 12 * s]); c.fill();
  }
  drawTopBar(c, ox, oy, rect.w, { s, r: 12 });

  // ---- window and page
  const ch = drawChromeWindow(c, X(WIN_X), Y(WIN_Y), 680 * s, 412 * s, { s });
  const cur = cursorAt(tl, P.wp);
  const menuOpen = clamp((tl - M.menu) / fd(0.16)) * (tl < M.menuClose ? 1 : 1 - clamp((tl - M.menuClose) / fd(0.14)));
  const editing = tl >= M.box && tl < M.select, panelOn = tl >= M.panel && tl < M.panelOff;
  const hamHover = tl >= M.atMenu - 0.05 && tl < M.menu + fd(0.4);
  const exOpts: ExOpts = {
    select: tl >= M.select && tl < M.panelOff + fd(0.4) ? 'label' : null,
    menu: menuOpen, menuHover: tl >= M.reset && tl < M.leave ? 'reset' : null, tooltip: clamp((tl - M.tip) / 0.14) * (1 - clamp((tl - M.leave) / 0.1)),
    cleared: conf ? clamp((tl - M.clearStart) / (M.clearEnd - M.clearStart)) : 0,
    tool: tl >= M.click + 0.1 && tl < M.box + 0.05 ? 'text' : 'select',
    hover: tl >= M.tool && tl < M.click + 0.45 ? 'text' : hamHover ? 'menuBtn' : null,
    panel: panelOn ? clamp((tl - M.panel) / 0.18) * clamp((M.panelOff - tl) / 0.2) : 0, panelKind: tl >= M.select ? 'actions' : 'text',
    hint: tl >= M.select && tl < M.panelOff ? 'selected' : editing ? 'editing' : tl >= M.panel && tl < M.box ? 'text' : 'default',
    label: tl >= M.type ? clamp((tl - M.type) / (M.typed - M.type)) : 0, editing, caret: editing ? Math.floor(tl * 2.4) % 2 === 0 : false,
  };
  const ex = drawExcalidraw(c, ch.content, tl, exOpts);

  // ---- DeskDive's target ring: it pops on a new target and fades from the old one
  let ringR: Rect | null = null;
  for (const g of P.rings) {
    if (tl < g.t0) continue;
    const a = clamp((tl - g.t0) / fd(0.2)), off = 1 - clamp((tl - g.t1) / fd(0.12));
    if (off <= 0.003) continue;
    const ping = tl >= g.click && tl < g.click + 0.45 ? (tl - g.click) / 0.45 : 0, rr_ = RU(g.r);
    drawRing(c, rr_, { s, a: Math.min(a, off), pad: g.pad, ping });
    ringR = rr_;
  }

  // ---- the HUD
  const keys: PillKey[] = [{ t: M.appear, state: 'ready' }, { t: M.running, state: 'running' }, { t: M.confirm, state: 'confirm' }];
  if (conf) keys.push({ t: M.resumed, state: 'running' });
  else { keys.push({ t: M.paused, state: 'paused' }); if (ending === 'stop') keys.push({ t: M.stopped, state: 'stopped' }); }
  const stateNow = keys.reduce((st, k) => (k.t <= tl ? k.state : st), 'ready' as PillState);
  const rectsNow = stateNow === 'confirm' ? P.confirmP.rects : stateNow === 'paused' ? P.pausedP.rects : null;
  let hover: PillBtn | null = null, hoverK = 0;
  if (rectsNow && tl > M.leave) {
    for (const id of ['confirm', 'cancel', 'resume', 'stop'] as PillBtn[]) {
      const r = rectsNow[id];
      if (!r) continue;
      // proximity of the pointer to the button, a pure function of its position: 1 over it, fading out over 3 U
      const dx = Math.max(r.x - cur.x, 0, cur.x - (r.x + r.w)), dy = Math.max(r.y - cur.y, 0, cur.y - (r.y + r.h)), k = 1 - clamp(Math.hypot(dx, dy) / 3);
      if (k > hoverK) { hoverK = k; hover = id; }
    }
  }
  const pressStop = ending === 'stop' && tl >= M.stopPress - 0.01;
  const pill = o.hud === false ? pillHit('running', 'running', 1, X(PILL_CX), Y(PILL_Y), s, {}) : drawPill(c, X(PILL_CX), Y(PILL_Y), {
    t: tl, keys, s, a: clamp((tl - M.appear) / 0.3), slide: -5, countdown: cd, sub, hover, hoverK: ease.outCubic(hoverK),
    press: pressStop ? 'stop' : conf ? 'confirm' : 'cancel', pressT: pressStop ? M.stopPress : M.press,
  });

  // ---- pointer
  let press = 0;
  for (const g of P.rings) if (tl >= g.click && tl < g.click + 0.16) press = Math.sin(Math.PI * (tl - g.click) / 0.16);
  if (pressStop && tl < M.stopPress + 0.16) press = Math.sin(Math.PI * (tl - M.stopPress) / 0.16);
  const cs = o.cursor === false ? 0 : o.cursor ?? 1.25, cp = { x: X(cur.x), y: Y(cur.y) };
  if (cs > 0) drawCursor(c, cp.x, cp.y, cur.kind, { s: s * cs, press });
  return { rect, s, tl, cursor: { x: cp.x, y: cp.y, kind: cur.kind, press }, pill, ex, chrome: ch, ring: ringR, moments: M };
}
