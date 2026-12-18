// PROTO plate (replaced by the real plate): the action button's merge on the aurora, plus a lens and a bead.
import * as THREE from 'three';
import { W, H, makeRT } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font, measure } from '@engine/type';
import { TAU } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { Wallpaper, GlassKit, type GlassShape } from '@ep/glassfx';
import { ActionBtn, toScreen, camT, type Cam } from '@ep/parts';
import { pointer } from '@ep/ui';

type C = CanvasRenderingContext2D;
const UI = F.archivo(100, 700), UIB = F.archivo(100, 900);

export default class Proto extends Stage {
  wall = new Wallpaper();
  glass = new GlassKit();
  back = makeRT(W, H, { depthBuffer: false });
  page = new CpuLayer();
  act = new ActionBtn([{ hover: 0.7, press: 1.1, m0: 1.22, m1: 1.75, pend: 1.9, succ: 2.55, reset: 3.1, resetEnd: 3.8 }], 31);
  cam: Cam = { x: 482, y: 800, z: 1 };
  build() {}

  drawPage(c: C, f: Frame) {
    const t = f.t;
    c.save();
    c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 2;
    const gs = 120, ox = (t * 4) % gs, oy = (t * 4) % gs;
    c.beginPath();
    for (let x = -gs + ox; x < W + gs; x += gs) { c.moveTo(x, 0); c.lineTo(x, H); }
    for (let y = -gs + oy; y < H + gs; y += gs) { c.moveTo(0, y); c.lineTo(W, y); }
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    for (let x = -gs + ox; x < W + gs; x += gs) for (let y = -gs + oy; y < H + gs; y += gs) c.fillRect(x - 1.5, y - 8, 3, 16), c.fillRect(x - 8, y - 1.5, 16, 3);
    c.restore();
    c.save();
    c.font = font(F.archivo(125, 900), 150); c.fillStyle = 'rgba(255,255,255,0.13)'; c.textBaseline = 'alphabetic';
    const txt = 'GLASS THAT BENDS THE PAGE · ';
    const w = measure(txt, F.archivo(125, 900), 150);
    for (let k = -1; k < 3; k++) c.fillText(txt, -((t * 70) % w) + k * w, 600);
    for (let k = -1; k < 3; k++) c.fillText(txt, -(w - ((t * 70) % w)) + k * w, 1210);
    c.restore();
    c.save(); camT(c, this.cam); this.act.link(c, t); c.restore();
    c.save();
    c.font = font(UIB, 190); c.fillStyle = '#fff'; c.textAlign = 'center';
    c.fillText('52.1', 400, 1500); c.font = font(UI, 70); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillText('km', 640, 1500);
    c.font = font(UI, 46); c.fillStyle = 'rgba(255,255,255,0.78)';
    ['Day', 'Week', 'Month', 'Year'].forEach((s, i) => c.fillText(s, 140 + i * 200, 1640));
    c.restore();
  }

  shapes(f: Frame): GlassShape[] {
    const t = f.t, k = 0.5 + 0.5 * Math.sin(t * 2);
    const out: GlassShape[] = this.act.shapes(t).map((s) => toScreen(s, this.cam));
    out.push(
      { x: 340 + 100 * k, y: 1640 - 20, w: 220, h: 126, bezel: 44, thick: 100, ior: 1.52, disp: 0.07, mag: 1.28, spec: 1.2, fres: 0.5, mirror: 0.8, shadow: 0.3, shadowBlur: 40, shadowDy: 20 },
      { x: 250, y: 1250, w: 150, h: 150, bezel: 52, thick: 100, ior: 1.5, disp: 0.09, mag: 1.1, spec: 1.3, fres: 0.5, mirror: 0.9, shadow: 0.3, shadowBlur: 36, shadowDy: 20 },
      { x: 760, y: 1250, w: 330, h: 200, r: 44, bezel: 36, thick: 60, ior: 1.45, disp: 0.03, frost: 1.0, tint: [0.9, 0.95, 1.0], tintA: 0.14, spec: 0.9, fres: 0.6, mirror: 0.4, shadow: 0.28, shadowBlur: 46, shadowDy: 24 },
    );
    return out;
  }

  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const wall = this.wall.render(renderer, { ph: (TAU * f.t) / 31 });
    comp.draw(renderer, wall, this.back, { mode: 'replace', premult: false });
    const P = this.page; P.clear(); this.drawPage(P.ctx, f);
    comp.draw(renderer, P.upload(), this.back);
    this.glass.frost(renderer, this.back.texture);
    comp.draw(renderer, this.back.texture, out, { mode: 'replace', premult: false });
    this.glass.draw(renderer, out, this.back.texture, this.shapes(f));
    const U = this.ui; U.clear();
    const c = U.ctx;
    c.save(); camT(c, this.cam); this.act.over(c, f.t); c.restore();
    pointer(c, 560, 830, 1.4);
    comp.draw(renderer, U.upload(), out);
    return { hud: 0, bloom: 0.45, bloomThreshold: 0.85, vignette: 0.25, grain: 0.03, halation: 0.1, ca: 0.3 };
  }
}
