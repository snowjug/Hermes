// THUMB A (the number), v2 after the click-through critic: a big orange 32 MM (the old 24, in bone, struck out above it), "ONE NUMBER." on label tape at 118 px, the PETG case with a dashed orange ghost rim at the
// old 24 mm height and an orange arrow up to the new rim, the SOLIDCRAFT lockup top right. Rendered as a still after the end of the timeline. All of it is the channel's own ILLUSTRATION (the recreated demo case).
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { LIN } from '@engine/palette';
import { measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { lab, rgb } from '@kit/_ui';
import { World } from '@ep/sc_world';
import { FINAL, OW, OD } from '@ep/sc_case';
import { HOT, BONE, DISPW, MONOB, tape, embossed } from '@ep/sc_ui';

const D2R = Math.PI / 180;
export default class Thumb extends Stage {
  w!: World;
  build() {}
  override init() {
    this.w = new World(this.ctx.renderer, { ink2: LIN.ink2, ash: LIN.ash, acid: LIN.acid });
    this.build();
  }
  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const w = this.w, r = this.ctx.renderer;
    const st = FINAL(32); st.rim = 0; st.edge = 0.5;
    w.cs.set(st); w.cs.group.visible = true; w.shadow.visible = true;
    const az = 40 * D2R, el = 21 * D2R, d = 232, ly = 14;
    w.cam.position.set(d * Math.cos(el) * Math.sin(az), ly + d * Math.sin(el), d * Math.cos(el) * Math.cos(az));
    w.cam.fov = 30; w.cam.aspect = 16 / 9; w.cam.setViewOffset(1920, 1080, -250, 30, 1920, 1080); w.cam.updateProjectionMatrix(); w.cam.lookAt(0, ly, 0); w.cam.updateMatrixWorld();
    w.render(r, out, true);
  }
  override draw(c: CanvasRenderingContext2D, _f: Frame) {
    const w = this.w;
    // the ghost rim at the old height: a dashed orange outline round the case at 24 mm, drawn in 2D so it is a clear 7 px line (a WebGL line is one pixel)
    const hw = OW / 2, hd = OD / 2, rr = 4, g = 1.2, P: [number, number, number][] = [];
    const arc = (cx: number, cz: number, a0: number) => { for (let i = 0; i <= 8; i++) { const a = a0 + (i / 8) * (Math.PI / 2); P.push(w.scr([cx + (rr + g) * Math.cos(a), 24, cz + (rr + g) * Math.sin(a)])); } };
    arc(hw - rr, hd - rr, 0); arc(-hw + rr, hd - rr, Math.PI / 2); arc(-hw + rr, -hd + rr, Math.PI); arc(hw - rr, -hd + rr, Math.PI * 1.5);
    c.save(); c.setLineDash([28, 16]); c.lineWidth = 7; c.strokeStyle = rgb(HOT, 0.95); c.shadowColor = rgb(HOT, 0.85); c.shadowBlur = 14;
    c.beginPath(); P.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke(); c.restore();
    // the arrow from the old rim up to the new one, beside the right-most corner of the case
    let best = { x: -1e9, y0: 0, y1: 0 };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = w.scr([sx * hw, 21, sz * hd]), b = w.scr([sx * hw, 35, sz * hd]);
      if (a[0] > best.x) best = { x: a[0], y0: a[1], y1: b[1] };
    }
    const ax = best.x + 60;
    c.save(); c.fillStyle = HOT; c.strokeStyle = HOT; c.shadowColor = rgb(HOT, 0.9); c.shadowBlur = 24;
    c.lineWidth = 18; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, best.y0); c.lineTo(ax, best.y1 + 44); c.stroke();
    c.beginPath(); c.moveTo(ax, best.y1 - 14); c.lineTo(ax - 38, best.y1 + 50); c.lineTo(ax + 38, best.y1 + 50); c.closePath(); c.fill(); c.restore();
    // the old number, struck out, and the new one
    c.save(); c.textBaseline = 'alphabetic';
    c.font = `900 230px "${DISPW}"`; c.fillStyle = rgb(BONE, 0.82); c.fillText('24', 100, 318);
    const w24 = measure('24', DISPW, 230, 0);
    c.strokeStyle = HOT; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(88, 238); c.lineTo(112 + w24, 214); c.stroke();
    c.shadowColor = rgb(HOT, 0.9); c.shadowBlur = 60; c.font = `900 470px "${DISPW}"`; c.fillStyle = HOT; c.fillText('32', 70, 880);
    c.shadowBlur = 0;
    const w32 = measure('32', DISPW, 470, 0);
    lab(c, 'MM', 70 + w32 + 22, 880, 124, MONOB, rgb(BONE, 0.97), { sp: 6 });
    c.restore();
    // tape: ONE NUMBER.
    const fs = 118, tw = measure('ONE NUMBER.', DISPW, fs, 3) + 96;
    tape(c, 62 + tw / 2, 985, tw, 150, { k: 1 }); embossed(c, 'ONE NUMBER.', 62 + tw / 2, 985 + fs * 0.36, fs, DISPW, BONE, { sp: 3, align: 'center' });
    // the lockup
    tape(c, 1560, 112, 640, 118, { k: 1 }); embossed(c, 'SOLIDCRAFT', 1560, 112 + 68 * 0.36, 68, DISPW, BONE, { sp: 3, align: 'center' });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.62, bloomThreshold: 0.78, halation: 0.35, vignette: 0.45, grain: 0.03, ca: 0.8 }; }
}
