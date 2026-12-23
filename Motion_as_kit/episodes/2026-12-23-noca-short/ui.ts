// The recreated apps of the story (an ILLUSTRATION): a mail draft with a "Save draft" button, and a separate window from another
// app (its own title bar, overlapping the draft's edge) whose "Delete all" lands exactly where the agent aims. All in screen px of
// the full view; the replay and check shots reuse them under a transform.
import { rr } from '@kit/_ui';
import { BLACK, BOLD, MED, box, shadow, text, type C } from '@ep/art';

export const WIN = { x: 58, y: 488, w: 776, h: 630 };
/** "Save draft" (centre and size) */
export const SAVE = { x: 634, y: 1034, w: 300, h: 96 };
/** where the agent aims: inside "Save draft", right of and below its label */
export const AIM = { x: SAVE.x + 124, y: SAVE.y + 24 };
export const POP = { x: 140, y: 656, w: 760, h: 510 };
export const POP_BAR = 68;
export const CANCEL = { x: 330, y: SAVE.y, w: 240, h: 96 };

const NAVY = '#17203A', MUTED = '#76829F', LINE = '#DCE2EF';

/** the three window buttons of a title bar */
function dots(c: C, x: number, y: number) {
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + i * 36, y, 11, 0, Math.PI * 2); c.fill(); });
}

export function mailWindow(c: C, o: { glow?: number; press?: number; shade?: boolean } = {}) {
  const { x, y, w, h } = WIN;
  if (o.shade !== false) shadow(c, x, y, w, h, 30);
  c.save();
  rr(c, x, y, w, h, 30); c.fillStyle = '#F7F9FD'; c.fill(); c.clip();
  c.fillStyle = '#E5EAF5'; c.fillRect(x, y, w, 84);
  c.fillStyle = '#D2D9E9'; c.fillRect(x, y + 84, w, 2);
  dots(c, x + 40, y + 42);
  text(c, 'New draft', x + w / 2, y + 55, 38, BOLD, '#27324E', 'center');
  const row = (label: string, value: string, yb: number, vx: number) => {
    text(c, label, x + 40, yb, 36, MED, MUTED);
    text(c, value, vx, yb, 36, BOLD, NAVY);
    c.fillStyle = LINE; c.fillRect(x + 40, yb + 30, w - 80, 2);
  };
  row('To', 'team@example.com', y + 146, x + 112);
  row('Subject', 'Friday plan', y + 232, x + 196);
  text(c, 'Hi all, notes for Friday:', x + 40, y + 326, 36, MED, '#2B3656');
  [[620, 356], [690, 396], [420, 436]].forEach(([bw, by]) => { rr(c, x + 40, y + by!, bw!, 18, 9); c.fillStyle = '#CCD5E8'; c.fill(); });
  c.fillStyle = LINE; c.fillRect(x, y + h - 176, w, 2);
  // toolbar: attach and format marks
  c.strokeStyle = '#8C97B4'; c.lineWidth = 6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + 62, SAVE.y + 18); c.lineTo(x + 62, SAVE.y - 14); c.arc(x + 76, SAVE.y - 14, 14, Math.PI, 0); c.lineTo(x + 90, SAVE.y + 14); c.arc(x + 81, SAVE.y + 14, 9, 0, Math.PI); c.lineTo(x + 72, SAVE.y - 10); c.stroke();
  text(c, 'Aa', x + 128, SAVE.y + 14, 44, BOLD, '#8C97B4');
  // the button
  const press = o.press ?? 0;
  const sx = SAVE.x - SAVE.w / 2, sy = SAVE.y - SAVE.h / 2;
  if (o.glow) {
    c.strokeStyle = `rgba(255,205,0,${0.9 * o.glow})`; c.lineWidth = 12;
    rr(c, sx - 11, sy - 11, SAVE.w + 22, SAVE.h + 22, 34); c.stroke();
  }
  box(c, sx, sy + 7, SAVE.w, SAVE.h, 26, '#163B9E');
  box(c, sx, sy + press * 5, SAVE.w, SAVE.h, 26, '#2458E8');
  text(c, 'Save draft', SAVE.x, SAVE.y + 16 + press * 5, 45, BOLD, '#FFFFFF', 'center');
  c.restore();
}

/** the other app's window in front; `hot` 0..1 darkens "Delete all" (a press preview), `soft` racks focus off the message (px of blur) */
export function popup(c: C, o: { hot?: number; shade?: boolean; soft?: number } = {}) {
  const { x, y, w, h } = POP;
  if (o.shade !== false) shadow(c, x, y, w, h, 30, 0.66, 30, 44);
  c.save();
  rr(c, x, y, w, h, 30); c.fillStyle = '#FFFFFF'; c.fill(); c.clip();
  // its own title bar: a different app, not a dialog of the draft
  c.fillStyle = '#26314E'; c.fillRect(x, y, w, POP_BAR);
  c.fillStyle = '#E3342F'; c.fillRect(x, y + POP_BAR, w, 8);
  dots(c, x + 40, y + POP_BAR / 2);
  if (o.soft) c.filter = `blur(${o.soft.toFixed(2)}px)`;
  const ix = x + w / 2;
  text(c, 'Inbox Cleanup', ix, y + 46, 36, BOLD, '#E8EDF9', 'center');
  const iy = y + 148;
  c.fillStyle = '#FDE4E3'; c.beginPath(); c.arc(ix, iy, 46, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#E3342F'; c.beginPath(); c.moveTo(ix, iy - 30); c.lineTo(ix + 34, iy + 25); c.lineTo(ix - 34, iy + 25); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 9; c.strokeStyle = '#E3342F'; c.stroke(); c.fill();
  c.fillStyle = '#FFFFFF'; rr(c, ix - 5.5, iy - 13, 11, 22, 5.5); c.fill(); c.beginPath(); c.arc(ix, iy + 19, 6, 0, Math.PI * 2); c.fill();
  text(c, 'Delete all messages?', ix, y + 244, 58, BLACK, '#101830', 'center');
  text(c, 'This cannot be undone.', ix, y + 300, 38, MED, '#6A748F', 'center');
  c.filter = 'none';
  box(c, CANCEL.x - CANCEL.w / 2, CANCEL.y - CANCEL.h / 2, CANCEL.w, CANCEL.h, 26, '#E8ECF5');
  text(c, 'Cancel', CANCEL.x, CANCEL.y + 16, 44, BOLD, '#2A3552', 'center');
  const hot = o.hot ?? 0;
  box(c, SAVE.x - SAVE.w / 2, SAVE.y - SAVE.h / 2 + 7, SAVE.w, SAVE.h, 26, '#8E1B17');
  box(c, SAVE.x - SAVE.w / 2, SAVE.y - SAVE.h / 2 + hot * 5, SAVE.w, SAVE.h, 26, hot > 0.01 ? '#B5231F' : '#E3342F');
  text(c, 'Delete all', SAVE.x, SAVE.y + 16 + hot * 5, 45, BOLD, '#FFFFFF', 'center');
  c.restore();
  c.save(); rr(c, x, y, w, h, 30); c.strokeStyle = '#26314E'; c.lineWidth = 3; c.stroke(); c.restore();
}
