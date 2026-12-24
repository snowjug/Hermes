// The 2D beats of the Blood video. Each panel is a pure function of time; anchors A are word times from the voice.
// Recreated code is copied from the project's README and docs (MIT); every screen is tagged ILLUSTRATION.
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import * as U from '@ep/ui';

type C = CanvasRenderingContext2D;
export type Anchors = Record<string, number>;

/** the big rolling counter of the hook: 1.2M -> 3.6M */
export function lineCount(t: number, A: Anchors) {
  const f = Math.round(t * 30) / 30;
  const k = ease.outCubic(clamp(f / Math.max(0.6, A.million!)));
  return Math.round(lerp(1_200_000, 3_600_000, k) / 1000) * 1000;
}

export function hook(c: C, t: number, A: Anchors) {
  // the hook's type slides up and away just before the name takes the frame
  const out = U.pr(t, A.nameAt! - 0.19, A.nameAt!);
  c.save(); c.translate(0, -60 * out); c.globalAlpha *= 1 - out;
  // a dim band behind the type so it reads over the 3D
  const g = c.createLinearGradient(0, 0, 0, 470);
  g.addColorStop(0, 'rgba(8,10,14,0.95)'); g.addColorStop(0.75, 'rgba(8,10,14,0.68)'); g.addColorStop(1, 'rgba(8,10,14,0)');
  c.fillStyle = g; c.fillRect(0, 0, 1920, 470);
  const n = lineCount(t, A);
  const bump = 1 + 0.05 * U.pr(t, A.million!, A.million! + 0.08) - 0.05 * U.pr(t, A.million! + 0.08, A.million! + 0.35);
  c.save(); c.translate(96, 236); c.scale(bump, bump);
  U.text(c, n.toLocaleString('en-US'), 0, 0, 168, U.BLACK, U.BONE);
  c.restore();
  U.text(c, 'LINES OF CODE', 104, 306, 46, U.WIDE, U.ASH, 'left', 6);
  // the edit
  U.chip(c, 104, 372, 'CHANGE 1 LINE', 34, { t, t0: A.change!, fill: U.RED, col: '#FFFFFF' });
  // the check time, in sector purple: the question first (as soon as the counter lands), the answer when it is said
  const k = U.ob((t - A.million! - 0.1) / 0.3);
  if (k > 0) {
    const said = t >= A.p02! - 0.04;
    const bump = said ? 1 + 0.12 * (1 - U.pr(t, A.p02! - 0.04, A.p02! + 0.26)) : 1;
    c.save(); c.translate(1600, 310); c.scale(0.85 * k * bump, 0.85 * k * bump);
    U.box(c, -300, -170, 600, 300, 26, 'rgba(14,10,24,0.94)', U.PURPLE, 4);
    U.text(c, 'CHECK', 0, -104, 40, U.WIDE, U.PURPLE, 'center', 8);
    U.text(c, said ? '≈ 0.2 s' : '≈ ? s', 0, 40, 150, U.BLACK, said ? U.BONE : U.PURPLE, 'center');
    U.text(c, '“stupidly fast”, says its README', 0, 104, 28, U.MONOM, U.ASH, 'center');
    c.restore();
  }
  c.restore();
  U.illu(c);
}

export function nameCard(c: C, t: number, A: Anchors) {
  const g = c.createLinearGradient(0, 640, 0, 1080);
  g.addColorStop(0, 'rgba(8,10,14,0)'); g.addColorStop(0.35, 'rgba(8,10,14,0.85)'); g.addColorStop(1, 'rgba(8,10,14,0.95)');
  c.save();
  // the type leaves as the letters drop back into the city, so the news panel cuts in clean
  c.globalAlpha *= U.pr(t, A.nameAt!, A.nameAt! + 0.2) * (1 - U.pr(t, A.newsAt! - 0.2, A.newsAt!));
  c.fillStyle = g; c.fillRect(0, 640, 1920, 440);
  const k = U.pr(t, A.name! + 0.15, A.name! + 0.55);
  c.save(); c.globalAlpha *= k;
  U.text(c, 'a systems programming language', 960, 760 + (1 - k) * 30, 58, U.BOLD, U.BONE, 'center');
  c.restore();
  const y = 858;
  U.chip(c, 560, y, 'MIT · free and open source', 40, { t, t0: A.free!, align: 'center', line: U.GREEN });
  U.chip(c, 1035, y, 'by Anomaly', 40, { t, t0: A.anomaly!, align: 'center', line: U.AMBER });
  U.chip(c, 1425, y, 'makers of OpenCode', 40, { t, t0: A.opencode! - 0.35, align: 'center', line: U.PURPLE });
  c.restore();
}

export function news(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.AMBER);
  U.header(c, 'WHY NOW', 120, 130, t, A.newsAt!);
  // the release flag; the date slams on as it is said
  c.save(); c.globalAlpha *= U.pr(t, A.newsAt! + 0.05, A.newsAt! + 0.45);
  U.flag(c, 160, 230, 330, 210, t, U.RED);
  c.restore();
  const d = clamp((t - A.dec! + 0.05) / 0.2);
  if (d > 0) {
    c.save(); c.translate(325, 345); const sc = lerp(1.5, 1, ease.outCubic(d)); c.scale(sc, sc); c.globalAlpha *= clamp(d * 2);
    U.text(c, '22 DEC', 0, 27, 76, U.BLACK, '#FFFFFF', 'center');
    c.restore();
  }
  // the first-release card from the cut (the panel is never empty); it makes room for Hacker News
  const r = U.ob((t - A.newsAt! - 0.1) / 0.3), gone = U.pr(t, A.hn! - 0.45, A.hn! - 0.15, ease.inOutCubic);
  if (r > 0 && gone < 1) {
    c.save(); c.translate(1260 + 700 * gone, 430); c.scale(r, r); c.globalAlpha *= 1 - gone;
    U.box(c, -560, -200, 1120, 400, 24, '#12151E', U.RED, 3);
    U.text(c, 'FIRST PUBLIC RELEASE', 0, -112, 44, U.WIDE, U.RED, 'center', 4);
    U.text(c, 'v0.0.19', 0, 74, 190, U.BLACK, U.BONE, 'center');
    U.text(c, 'pre-alpha · github.com/anomalyco/blood', 0, 152, 34, U.MONOM, U.ASH, 'center');
    c.restore();
  }
  // the flag keeps the facts once the card has gone
  c.save(); c.globalAlpha *= U.pr(t, A.hn! - 0.3, A.hn!);
  U.text(c, 'first public release', 160, 700, 44, U.BOLD, U.BONE);
  U.text(c, 'v0.0.19 · pre-alpha', 160, 756, 34, U.MONOM, U.ASH);
  c.restore();
  // Hacker News card (text only): the count climbs while "pushed it past 600" is said
  const h = U.ob((t - A.hn! + 0.3) / 0.35);
  if (h > 0) {
    const f = Math.round(t * 30) / 30;
    const bump = 1 + 0.08 * (t >= A.n600! ? 1 - U.pr(t, A.n600!, A.n600! + 0.35) : 0);
    c.save(); c.translate(1260, 430 + 6 * Math.sin(t * 1.3)); c.scale(h, h);
    U.box(c, -560, -200, 1120, 400, 24, '#12151E', U.GRAPH, 2);
    U.text(c, 'HACKER NEWS', -510, -134, 36, U.WIDE, U.AMBER, 'left', 4);
    U.text(c, '“The Blood programming language”', -510, -62, 46, U.BOLD, U.BONE);
    const pts = Math.round(601 * ease.outCubic(clamp((f - A.hn!) / Math.max(0.5, A.n600! - A.hn!))));
    c.save(); c.translate(-510, 108); c.scale(bump, bump);
    U.text(c, '▲', 0, -16, 96, U.BLACK, U.AMBER);
    U.text(c, String(pts), 120, 0, 170, U.BLACK, U.BONE);
    c.restore();
    const done = U.pr(t, A.n600!, A.n600! + 0.3);
    c.save(); c.globalAlpha *= done;
    U.text(c, 'points · 24 Dec', 30, 98, 44, U.MED, U.ASH);
    U.text(c, '300+ comments', -510, 162, 34, U.MONOM, U.ASH);
    c.restore();
    c.restore();
  }
  U.chip(c, 1260, 730, '★ 7,500+ stars on GitHub · 24 Dec', 36, { t, t0: A.n600! + 0.35, align: 'center', line: U.AMBER });
  U.illu(c);
}

export function trickOverlay(c: C, t: number, A: Anchors, pos: { edit: [number, number]; tests: [number, number][]; skipped: [number, number][] }) {
  const g = c.createLinearGradient(0, 0, 0, 240);
  g.addColorStop(0, 'rgba(8,10,14,0.92)'); g.addColorStop(1, 'rgba(8,10,14,0)');
  c.fillStyle = g; c.fillRect(0, 0, 1920, 240);
  U.header(c, 'THE TRICK', 120, 130, t, A.trickAt!, U.PURPLE);
  // callouts on the 3D blocks
  const call = (x: number, y: number, s: string, col: string, t0: number, dy = -90) => {
    const k = U.ob((t - t0) / 0.28);
    if (k <= 0) return;
    const top = Math.max(230, y + dy);
    c.save(); c.strokeStyle = col; c.lineWidth = 3; c.globalAlpha *= clamp(k);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + (top - y) * Math.min(1, k)); c.stroke();
    c.restore();
    U.chip(c, x, top - 26, s, 32, { t, t0, align: 'center', fill: 'rgba(10,12,18,0.95)', line: col });
  };
  call(pos.edit[0], pos.edit[1], 'your edit', U.RED, A.trick! + 0.15, -120);
  pos.tests.forEach((p, i) => call(p[0], p[1], 'test: run', U.PURPLE, A.skips! + 0.14 * i, -70));
  pos.skipped.forEach((p, i) => call(p[0], p[1], 'skipped', U.ASH, A.skips! + 0.4 + 0.12 * i, -56));
  // the dim field is what was reused (gone before the test labels arrive)
  U.chip(c, 1450, 330, 'reused · not re-checked', 34, { t, t0: A.reuses! + 0.8, align: 'center', fill: 'rgba(10,12,18,0.95)', line: U.ASH, a: 1 - U.pr(t, A.skips! - 0.15, A.skips! + 0.15) });
  U.chip(c, 120, 826, '$ blood check · reuses earlier results', 34, { t, t0: A.reuses!, fill: 'rgba(10,12,18,0.95)', line: U.PURPLE, fam: U.MONOM });
  U.chip(c, 120, 900, '$ blood test · unaffected tests: skipped', 34, { t, t0: A.skips! + 0.2, fill: 'rgba(10,12,18,0.95)', line: U.PURPLE, fam: U.MONOM });
  U.illu(c);
}

export function safety(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.PURPLE);
  U.header(c, 'MEMORY SAFETY', 120, 130, t, A.safeAt!, U.PURPLE);
  U.chip(c, 1800, 116, 'checked at compile time', 34, { t, t0: A.compiles!, align: 'right', line: U.GREEN, col: U.GREEN });
  // centred first, then it glides aside for the two things you don't write (slow enough to stay readable)
  const cx = lerp(430, 110, U.pr(t, A.compiles! - 0.5, A.compiles! + 0.5, U.inOutSine));
  const k = U.pr(t, A.safeAt!, A.safeAt! + 0.45);
  c.save(); c.translate((1 - k) * -140, 0); c.globalAlpha *= clamp(k * 1.6);
  U.codeCard(c, cx, 210, 1060, 'docs: examples/ownership-spec/r3.blood · reflowed', [
    '// refused: live_view',
    'pub fn late(mut v: Vec<str>) -> u64 {',
    '    let w = v[0]',
    '    v.push("x")',
    '    w.len()',
    '}',
  ], 40, { hi: [[2, 4, 16, U.pr(t, A.compiles! + 0.1, A.compiles! + 0.45)], [3, 4, 15, U.pr(t, A.compiles! + 0.45, A.compiles! + 0.8)]], hiCol: U.RED, reveal: Math.round(lerp(0, 160, clamp((t - A.safeAt! - 0.15) / 1.0))) });
  c.restore();
  U.stamp(c, 'WON’T COMPILE', cx + 670, 750, 66, t, A.compiles! + 0.75);
  // what you don't write
  const item = (y: number, label: string, t0: number, strikeAt: number) => {
    const kk = U.ob((t - t0) / 0.3);
    if (kk <= 0) return;
    c.save(); c.translate(1540, y); c.scale(kk, kk);
    U.box(c, -330, -76, 660, 152, 20, '#141824', U.GRAPH, 2);
    const sk = U.pr(t, strikeAt, strikeAt + 0.22);
    U.text(c, label, 0, 16, 44, U.BLACK, sk > 0.5 ? U.ASH : U.BONE, 'center');
    U.strike(c, -300, 0, 300, sk, U.RED, 6);
    c.restore();
  };
  item(360, 'GARBAGE COLLECTOR', A.garbage! - 0.1, A.garbage! + 0.3);
  item(560, "LIFETIMES ('a)", A.never!, A.lifetime! + 0.1);
  U.chip(c, 1540, 730, 'nobody writes one', 40, { t, t0: A.never! - 0.2, align: 'center', line: U.PURPLE });
  U.illu(c);
}

const PAGE = [
  'fn page_size() -> u64 needs { std.sys.Fs } {',
  '    let text = std.sys.Fs.read_text("page_size.txt") ?? ""',
  '    std.num.parse_u64(text.trim()) ?? 25',
  '}',
];
const SWAP = [
  'test "read the page size from a file" {',
  '    provide { std.sys.MemFs } {',
  '        std.sys.write_text("page_size.txt", "50\\n")?',
  '        assert page_size() == 50',
  '    }',
  '}',
];

export function services(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.AMBER);
  U.header(c, 'EACH FUNCTION SAYS WHAT IT USES', 120, 130, t, A.svcAt!, U.AMBER);
  // already on its way in at the cut; a punch-in on the highlighted service list while it is named
  const k = U.pr(t, A.svcAt! - 0.2, A.svcAt! + 0.25);
  const z = 1 + 0.12 * (U.pr(t, A.services! - 0.05, A.services! + 0.45, ease.inOutCubic) - U.pr(t, A.fs! - 0.5, A.fs! - 0.05, ease.inOutCubic));
  c.save(); c.translate(400, 316); c.scale(z, z); c.translate(-400, -316);
  c.translate(0, (1 - k) * 90); c.globalAlpha *= clamp(k * 1.6);
  U.codeCard(c, 110, 220, 1250, 'README: main.blood', PAGE, 34, {
    hi: [[0, 22, 42, U.pr(t, A.services!, A.services! + 0.35)], [1, 15, 35, U.pr(t, A.fs!, A.fs! + 0.3)]], hiCol: U.AMBER,
    reveal: Math.round(lerp(0, 160, clamp((t - A.svcAt!) / 1.1))),
  });
  c.restore();
  U.chip(c, 1610, 360, 'FILE SYSTEM', 44, { t, t0: A.fs!, align: 'center', line: U.AMBER });
  U.chip(c, 1610, 500, 'CLOCK', 44, { t, t0: A.clock!, align: 'center', line: U.AMBER });
  U.chip(c, 735, 630, 'listed in needs { }', 38, { t, t0: A.services! + 0.3, align: 'center', line: U.AMBER });
  U.illu(c);
}

export function swap(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.PURPLE);
  U.header(c, 'IN A TEST', 120, 130, t, A.swapAt!, U.PURPLE);
  const k = U.pr(t, A.swapAt! - 0.2, A.swapAt! + 0.25);
  c.save(); c.translate(0, (1 - k) * 60); c.globalAlpha *= clamp(k * 1.6);
  U.codeCard(c, 110, 220, 1180, 'README: main.blood · replace a service in a test', SWAP, 34, {
    hi: [[1, 4, 31, U.pr(t, A.oneline! - 0.05, A.oneline! + 0.3)]], hiCol: U.PURPLE,
    reveal: Math.round(lerp(0, 190, clamp((t - A.swapAt!) / 1.0))),
  });
  c.restore();
  // the real disk dims and is struck out, the in-memory file system slides in under it
  const out = U.pr(t, A.disk! + 0.15, A.disk! + 0.75, ease.inOutCubic);
  c.save(); c.globalAlpha *= (1 - 0.6 * out) * U.pr(t, A.swapAt! - 0.1, A.swapAt! + 0.2);
  U.codeCard(c, 1340, 220, 500, 'real disk', ['page_size.txt', '(never touched)'], 34);
  c.restore();
  U.strike(c, 1364, 330, 1816, U.pr(t, A.disk! + 0.2, A.disk! + 0.45), U.RED, 12);
  const m = U.pr(t, A.mem! - 0.15, A.mem! + 0.25);
  if (m > 0) {
    c.save(); c.translate((1 - m) * 180, 0); c.globalAlpha *= m;
    U.codeCard(c, 1340, 520, 500, 'in memory', ['std.sys.MemFs', 'page_size.txt = "50"'], 34, { hi: [[1, 0, 20, U.pr(t, A.mem! + 0.1, A.mem! + 0.5)]], hiCol: U.PURPLE });
    c.restore();
    U.chip(c, 1590, 790, 'in-memory file system', 36, { t, t0: A.mem!, align: 'center', line: U.PURPLE });
  }
  U.illu(c);
}

export function shrink(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.PURPLE);
  U.header(c, 'PROPERTY TESTS', 120, 130, t, A.shrAt!, U.PURPLE);
  // centred first, then it makes room for the failing input
  const cx = lerp(390, 100, U.pr(t, A.n535! - 0.65, A.n535! - 0.15, ease.inOutCubic));
  const k = U.pr(t, A.shrAt! - 0.2, A.shrAt! + 0.25);
  // a punch-in on the failing assert while "shrink" is said, released before the card slides
  const z = 1 + 0.25 * (U.pr(t, A.shrink!, A.shrink! + 0.5, ease.inOutCubic) - U.pr(t, A.n535! - 1.15, A.n535! - 0.65, ease.inOutCubic));
  c.save(); c.translate(960, 300); c.scale(z, z); c.translate(-960, -300);
  c.translate((1 - k) * -90, 0); c.globalAlpha *= clamp(k * 1.6);
  U.codeCard(c, cx, 200, 1140, 'README: find a pagination error', [
    'fn page_count(rows: u64) -> u64 { rows / 25 }',
    '',
    'test "all rows fit on the pages" (seed: u64,',
    '    mut random: std.Tape) {',
    '    let rows = random.pick(1000)',
    '    assert page_count(rows) * 25 >= rows',
    '}',
  ], 36, { reveal: Math.round(lerp(0, 220, clamp((t - A.shrAt!) / 1.1))), hi: [[5, 4, 40, U.pr(t, A.shrink!, A.shrink! + 0.4)]], hiCol: U.RED });
  c.restore();
  // the failing input shrinking: the README's two numbers only (535 rows, then 1 row)
  const f = Math.round(t * 30) / 30;
  const s0 = A.becomes! - 0.1, s1 = A.n1! + 0.05;
  const u = ease.inOutCubic(clamp((f - s0) / Math.max(0.3, s1 - s0)));
  const done = u > 0.92;
  const ap = U.ob((t - A.n535! + 0.2) / 0.3);
  if (ap > 0) {
    c.save(); c.translate(1570, 470); c.scale(ap, ap);
    U.box(c, -260, -250, 520, 500, 24, '#121620', U.GRAPH, 2);
    U.text(c, 'failing input', 0, -180, 40, U.BOLD, U.ASH, 'center');
    const pop = done ? 1 + 0.12 * (1 - U.pr(f, s1 - 0.08, s1 + 0.25)) : 1;
    c.save(); c.scale(pop, pop);
    U.text(c, done ? '1' : '535', 0, 20, 210, U.BLACK, done ? U.GREEN : U.BONE, 'center');
    c.restore();
    U.text(c, done ? 'row' : 'rows', 0, 90, 54, U.BOLD, U.BONE, 'center');
    // a stack of rows that collapses
    const n = Math.max(1, Math.round(16 * (1 - u)));
    for (let i = 0; i < n; i++) { c.fillStyle = done ? U.GREEN : U.PURPLE; c.globalAlpha = 0.85; c.fillRect(-200, 210 - i * 7, 400, 5); }
    c.restore();
  }
  U.chip(c, cx + 570, 860, 'assertion_failed: 0 < 1', 40, { t, t0: A.n1! - 0.05, align: 'center', fill: '#1A0F12', col: U.RED, line: U.RED, fam: U.MONOB });
  U.illu(c);
}

export function batteries(c: C, t: number, A: Anchors, shot: HTMLImageElement | null) {
  U.wall(c, t, U.RED);
  U.header(c, 'IN THE SAME REPO', 120, 130, t, A.batAt!);
  const tiles: [string, string, number][] = [['UI', 'native windows', A.ui!], ['SQL', 'SQLite in Blood', A.sql!], ['HTTP', 'router and client', A.http!], ['JSON', 'derived at build', A.json!]];
  // the four tiles sit in the middle until the README's screenshot needs the right half
  const x0 = lerp(540, 120, U.pr(t, A.whole! - 0.6, A.whole! - 0.1, ease.inOutCubic));
  tiles.forEach(([name, sub, at], i) => {
    const k = U.ob((t - at + 0.06) / 0.3);
    const x = x0 + (i % 2) * 440, y = 250 + Math.floor(i / 2) * 290;
    // a dim slot from the cut, lit on its word
    const slot = U.pr(t, A.batAt! - 0.12, A.batAt! + 0.12);
    c.save(); c.globalAlpha *= slot; U.box(c, x, y, 400, 250, 24, '#10131B', U.GRAPH, 2); U.text(c, name, x + 200, y + 139, 104, U.BLACK, '#2B3140', 'center'); c.restore();
    if (k <= 0) return;
    c.save(); c.translate(x + 200, y + 125); c.scale(k, k);
    U.box(c, -200, -125, 400, 250, 24, '#141824', i === 0 ? U.RED : U.GRAPH, i === 0 ? 4 : 2);
    U.text(c, name, 0, 14, 104, U.BLACK, U.BONE, 'center');
    U.text(c, sub, 0, 80, 34, U.MED, U.ASH, 'center');
    c.restore();
  });
  // the README's own screenshot
  const k = U.pr(t, A.whole! - 0.25, A.whole! + 0.3);
  if (k > 0 && shot) {
    const w = 700, h = (700 * shot.height) / shot.width;
    c.save(); c.translate(1420 + (1 - k) * 240, 540); c.rotate(0.02 * (1 - k)); c.globalAlpha *= k;
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
    U.box(c, -w / 2 - 14, -h / 2 - 14, w + 28, h + 28, 22, '#1E1F22');
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.drawImage(shot, -w / 2, -h / 2, w, h);
    c.restore();
    U.source(c, 'screenshot: Blood README (MIT)', 1420, 940, U.pr(t, A.whole!, A.whole! + 0.3), 'center');
  }
  U.chip(c, 1420, 180, 'the whole app: 64 lines', 44, { t, t0: A.n64! - 0.05, align: 'center', fill: U.RED, col: '#FFFFFF' });
}

export function runtime(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.PURPLE);
  U.header(c, 'RUN TIME · THEIR BENCHMARK', 120, 130, t, A.rtAt!, U.PURPLE);
  U.text(c, 'regex search through a 50 MB log', 120, 236, 46, U.BOLD, U.BONE);
  U.text(c, 'shorter is faster · their headline case; other log searches in the same run: 1.1–2.7×', 120, 292, 30, U.MONOM, U.ASH);
  // a real race at the measured speeds: both bars run together, bgrep stops first
  const race = clamp((t - A.rtAt! - 0.3) / Math.max(1, A.ripgrep! + 0.45 - A.rtAt! - 0.3));
  const grow2 = race, grow = Math.min(1, race * (86.2 / 36.3));
  const W = 1100;
  U.bar(c, 120, 370, W, 120, grow * (36.3 / 86.2), U.PURPLE, 'bgrep (Blood)', grow >= 0.999 ? '36.3 ms' : '', { labelW: 400, size: 44, valueCol: U.PURPLE });
  U.bar(c, 120, 540, W, 120, grow2, '#7E879B', 'ripgrep 14', grow2 >= 0.999 ? '86.2 ms' : '', { labelW: 400, size: 44 });
  U.stamp(c, '2.4× faster', 1230, 790, 80, t, A.ripgrep! + 0.5, U.PURPLE, -0.06);
  U.source(c, 'project’s own run (blood-benchmarks, v0.0.17): 1 thread, shared 8-vCPU cloud VM', 120, 940, U.pr(t, A.grep!, A.grep! + 0.4), 'left', 30);
  U.illu(c);
}

export function catchCard(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.AMBER);
  U.flag(c, 240, 180, 620, 400, t, U.AMBER, U.pr(t, A.catchAt!, A.catchAt! + 0.2));
  const k = U.ob((t - A.catch! + 0.1) / 0.3);
  if (k > 0) {
    c.save(); c.translate(1340, 380); c.scale(k, k);
    U.text(c, 'THE', 0, -40, 180, U.BLACK, U.BONE, 'center', 8);
    U.text(c, 'CATCH', 0, 160, 210, U.BLACK, U.AMBER, 'center', 8);
    c.restore();
  }
  U.chip(c, 640, 750, 'their numbers, their machines', 42, { t, t0: A.own!, align: 'center', line: U.AMBER });
  U.chip(c, 1360, 750, 'rebuilding: the slow part', 42, { t, t0: A.building!, align: 'center', fill: U.AMBER, col: '#1A1204' });
  // a progress bar that crawls
  if (t >= A.slow! - 0.3) {
    const p = 0.04 + 0.2 * clamp((t - A.slow! + 0.3) / 1.4);
    U.text(c, 'rebuilding…', 660, 866, 34, U.MONOM, U.ASH, 'right');
    U.box(c, 690, 836, 720, 40, 10, '#141923', U.GRAPH, 2);
    c.fillStyle = U.AMBER; U.rr(c, 694, 840, 712 * p, 32, 8); c.fill();
  }
  U.illu(c);
}

export function build(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.RED);
  U.header(c, 'BUILD AFTER A SMALL EDIT', 120, 130, t, A.bldAt!);
  U.text(c, 'their ~1-million-line synthetic project · dev build · shorter is faster', 120, 226, 38, U.BOLD, U.ASH);
  const W = 1150;
  const f = Math.round(t * 30) / 30;
  const b0 = A.bldAt! + 0.2, b1 = A.secs2!;
  const u = clamp((f - b0) / Math.max(0.5, b1 - b0));
  const secs = 9.48 * u;
  U.bar(c, 120, 300, W, 150, secs / 9.48, U.RED, 'Blood', t >= b0 ? `${(u >= 1 ? 9.5 : secs).toFixed(1)} s` : '', { labelW: 350, size: 56, valueCol: U.RED });
  const g2 = U.pr(t, A.cargo!, A.cargo! + 0.2);
  U.bar(c, 120, 500, W, 150, g2 * (0.74 / 9.48), U.GREEN, 'Cargo (Rust)', g2 >= 0.999 ? '0.74 s' : '', { labelW: 350, size: 48, valueCol: U.GREEN });
  U.stamp(c, '12.8× slower', 1500, 772, 76, t, A.under! - 0.05, U.RED, -0.06);
  // the fair side of the same test, up while the bar fills so it can be read before the cut
  const fair = U.pr(t, A.build! + 0.8, A.build! + 1.2);
  c.save(); c.globalAlpha *= fair;
  U.box(c, 120, 712, 980, 164, 18, '#121722', U.PURPLE, 2);
  U.text(c, 'same test, where Blood wins:', 150, 756, 32, U.MED, U.ASH);
  U.text(c, 'check after the edit: 0.08 s vs 0.54 s', 150, 806, 36, U.MONOB, U.PURPLE);
  U.text(c, 'cold dev build: 1.3× faster (no debug info)', 150, 854, 36, U.MONOB, U.PURPLE);
  c.restore();
  U.source(c, 'blood-benchmarks: compile-scale · v0.0.17 · 21 Dec · provisional, shared cloud VM', 120, 930, U.pr(t, A.build!, A.build! + 0.3), 'left', 30);
  U.illu(c);
}

export function preAlpha(c: C, t: number, A: Anchors) {
  U.wall(c, t, U.AMBER);
  U.header(c, 'BEFORE YOU SWITCH', 120, 130, t, A.preAt!, U.AMBER);
  const rows: [string, string, number][] = [
    ['EARLY PRE-ALPHA', 'breaking changes before 1.0', A.pre!],
    ['OWNERSHIP CHECKER', 'known gaps: some unsafe code still compiles', A.gaps! - 0.3],
    ['CRYPTO AND TLS', 'unaudited: “do not use them in production”', A.gaps! + 0.6],
  ];
  rows.forEach(([a, b, at], i) => {
    const y = 230 + i * 225;
    const slot = U.pr(t, A.preAt! - 0.12, A.preAt! + 0.12);
    c.save(); c.globalAlpha *= slot; U.box(c, 120, y, 1680, 190, 22, '#11141D', U.GRAPH, 2); U.text(c, a, 330, y + 88, 62, U.WIDE, '#3A4254', 'left', 2); c.restore();
    const k = U.pr(t, at - 0.1, at + 0.25);
    if (k <= 0) return;
    c.save(); c.translate((1 - k) * 160, 0); c.globalAlpha *= clamp(k * 1.5);
    U.box(c, 120, y, 1680, 190, 22, '#151925', U.AMBER, 3);
    c.fillStyle = U.AMBER;
    c.beginPath(); c.moveTo(220, y + 50); c.lineTo(276, y + 146); c.lineTo(164, y + 146); c.closePath(); c.fill();
    U.text(c, '!', 220, y + 134, 62, U.BLACK, '#1A1204', 'center');
    U.text(c, a, 330, y + 88, 62, U.WIDE, U.BONE, 'left', 2);
    U.text(c, b, 330, y + 150, 42, U.MED, U.ASH);
    if (i === 2) {
      // an amber line runs under the project's own warning while it is said
      const x0 = 330 + U.tw('unaudited: ', U.MED, 42), w = U.tw('“do not use them in production”', U.MED, 42);
      c.fillStyle = U.AMBER; c.fillRect(x0, y + 164, w * U.pr(t, A.crypto!, A.crypto! + 1.0, U.inOutSine), 6);
    }
    c.restore();
  });
  U.source(c, 'README warning and SECURITY.md, anomalyco/blood', 1800, 930, U.pr(t, A.pre!, A.pre! + 0.4), 'right');
}

export function outro(c: C, t: number, A: Anchors) {
  const g = c.createLinearGradient(0, 0, 0, 560);
  g.addColorStop(0, 'rgba(8,10,14,0.94)'); g.addColorStop(0.7, 'rgba(8,10,14,0.6)'); g.addColorStop(1, 'rgba(8,10,14,0)');
  c.fillStyle = g; c.fillRect(0, 0, 1920, 560);
  const k = U.pr(t, A.weekend! - 0.35, A.weekend! + 0.1);
  c.save(); c.globalAlpha *= k;
  U.text(c, 'a weekend project: yes', 960, 190 + (1 - k) * 30, 84, U.BLACK, U.GREEN, 'center');
  c.restore();
  const k2 = U.pr(t, A.server! - 0.35, A.server! + 0.1);
  c.save(); c.globalAlpha *= k2;
  U.text(c, 'your server: not yet', 960, 300 + (1 - k2) * 30, 84, U.BLACK, U.RED, 'center');
  c.restore();
  U.chip(c, 960, 408, 'github.com/anomalyco/blood · MIT', 44, { t, t0: A.server! + 0.3, align: 'center', line: U.BONE, fam: U.MONOB });
  void hash;
}
