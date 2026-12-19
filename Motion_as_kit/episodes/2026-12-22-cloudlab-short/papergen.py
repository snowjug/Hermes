#!/usr/bin/env python3
"""Paper-cut assets of the Cloud Lab Short (2026-12-22-cloudlab-short), made offline from the project's OWN density volume.

Input (outside git): batch/cloudlab/assets/dump/cumulus_18_gold_field.bin = the 160x112x160 density volume dumped from the unmodified Cloud Lab
engine (RGBA8, index ((z*h + y)*w + x)*4, G = the density mask). The same volume comes out byte-identical in all seven lights (the form is
independent of the light: md5 checked), so the sheets are ONE set of shapes: the column mass of the volume (a proxy of the optical depth the
renderer integrates) cut along 8 contour levels = 8 nested sheets of paper, the thickest core in front. Every look (a neutral white-paper look + the
seven lighting rigs, colours from engine/library.mjs and the project's own renders) bakes the same shapes with its own face colours, rim light,
cut-edge bevel, paper fibre and drop shadow. Output (gitignored, served as data/cut/*.png|jpg): sheets, sky, hills; data/looks.json.

    ~/hermes-run/venv-media/bin/python papergen.py [--looks neutral,alpine,...] [--preview] | --families | --real
"""
import json, sys, time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

from looks import LOOKS, ORDER

HERE = Path(__file__).resolve().parent
DUMP = Path('/home/tgdev/hermes-run/batch/cloudlab/assets/dump')
WORK = Path('/home/tgdev/hermes-run/batch/cloudlab/short/work')
OUT = HERE / 'data' / 'cut'
OUT.mkdir(parents=True, exist_ok=True)
WORK.mkdir(parents=True, exist_ok=True)

N = 8                      # sheets of the cloud, 0 = front (thickest core) .. N-1 = back (the whole silhouette)
SX, SY = 7.35, 7.35 * 0.924  # px per voxel (world voxels are 0.0725 km wide and 0.067 km high)
CROP = dict(y0=18, y1=98, x0=24, x1=150, z0=50, z1=110)
THETA = 1.1                # column mass (voxel units) that counts as cloud
FRACS = [0.10, 0.20, 0.31, 0.43, 0.56, 0.70, 0.84, 1.0]   # share of the silhouette's area each sheet covers, front .. back
MARGIN = 46                # room for the shadow around a sheet
FW, FH = 1080, 1920        # the frame
CLOUD_C = (476, 806)       # where the silhouette's bounding box is centred in the frame


def hexrgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def fbm(h, w, seed, scales=(64, 24, 9, 3), amps=(1, .6, .35, .2)):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    for s, a in zip(scales, amps):
        n = rng.standard_normal((h // s + 3, w // s + 3)).astype(np.float32)
        out += a * ndi.zoom(n, s, order=3)[:h, :w]
    return out / sum(amps)


def fibre(h, w, seed):
    """paper fibre: soft mottle + short streaks in two directions + speckle; about zero mean, +-1"""
    rng = np.random.default_rng(seed)
    mott = fbm(h, w, seed + 1, scales=(90, 40, 16), amps=(1, .6, .4))
    f1 = ndi.gaussian_filter(rng.standard_normal((h, w)).astype(np.float32), (0.7, 5.0)); f1 /= f1.std() + 1e-6
    f2 = ndi.gaussian_filter(rng.standard_normal((h, w)).astype(np.float32), (4.0, 0.7)); f2 /= f2.std() + 1e-6
    sp = rng.standard_normal((h, w)).astype(np.float32)
    return 0.55 * mott + 0.30 * f1 + 0.22 * f2 + 0.10 * sp


# ---------------------------------------------------------------- the real volume -> nested sheets
def load_volume():
    raw = np.fromfile(DUMP / 'cumulus_18_gold_field.bin', dtype=np.uint8).reshape(160, 112, 160, 4)
    g = raw[..., 1].astype(np.float32) / 255
    g = g[:, ::-1, :]                              # up is up
    c = CROP
    return g[c['z0']:c['z1'], c['y0']:c['y1'], c['x0']:c['x1']]


def clean(mask, min_island=900, min_hole=500):
    lab, n = ndi.label(mask)
    if n:
        sizes = ndi.sum(mask, lab, range(1, n + 1))
        mask = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= min_island])
    inv = ~mask
    lab, n = ndi.label(inv)
    if n:
        sizes = ndi.sum(inv, lab, range(1, n + 1))
        border = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        for i, s in enumerate(sizes, 1):
            if s < min_hole and i not in border:
                mask = mask | (lab == i)
    return mask


def sdf_of(mask, seed, wob):
    d = ndi.distance_transform_edt(mask) - ndi.distance_transform_edt(~mask)
    d = ndi.gaussian_filter(d.astype(np.float32), 2.2)          # round the pixel stair-steps, the scissors cut in curves
    h, w = d.shape
    d += wob[0] * fbm(h, w, seed, scales=(26, 11), amps=(1, .6))  # hand-cut lumps
    d += wob[1] * fbm(h, w, seed + 7, scales=(7, 3), amps=(1, .5))  # scissor jitter
    return d


class Sheets:
    """the eight nested shapes, cropped to the silhouette's bounding box plus MARGIN"""
    SIG = [1.35, 1.3, 1.2, 1.1, 1.0, 0.9, 0.75, 0.6]      # smoothing (voxels) of the column mass per sheet: round pillows inside, a finer edge outside

    def __init__(self):
        g = load_volume()
        T0 = g.sum(axis=0)                                           # column mass
        fields = [ndi.zoom(ndi.gaussian_filter(T0, s), (SY, SX), order=3) for s in self.SIG]
        sil = fields[-1] >= THETA
        lv = [np.quantile(f[sil], 1 - fr) if fr < 1 else THETA for f, fr in zip(fields, FRACS)]
        self.levels = lv
        masks = [clean(f >= l) for f, l in zip(fields, lv)]
        for k in range(N - 2, -1, -1):
            masks[k] = masks[k] & masks[k + 1]                      # nested: a sheet never leaves the one behind it
        ys, xs = np.where(masks[-1])
        y0, y1, x0, x1 = ys.min() - MARGIN, ys.max() + MARGIN + 1, xs.min() - MARGIN, xs.max() + MARGIN + 1
        self.bbox = (int(x0), int(y0), int(x1), int(y1))
        self.w, self.h = int(x1 - x0), int(y1 - y0)
        self.sil_w, self.sil_h = int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)
        self.alpha, self.sdf = [], []
        for k, m in enumerate(masks):
            mm = np.zeros((self.h, self.w), bool)
            sub = m[max(y0, 0):y1, max(x0, 0):x1]
            mm[(max(y0, 0) - y0):(max(y0, 0) - y0) + sub.shape[0], (max(x0, 0) - x0):(max(x0, 0) - x0) + sub.shape[1]] = sub
            d = sdf_of(mm, 100 + k, wob=(1.6, 0.4))
            self.sdf.append(d)
            self.alpha.append(np.clip(0.5 + d / 1.15, 0, 1).astype(np.float32))
        # frame position of the raster's top-left corner
        self.ox = int(round(CLOUD_C[0] - self.w / 2)); self.oy = int(round(CLOUD_C[1] - self.h / 2))
        print(f'sheets: raster {self.w}x{self.h}, silhouette {self.sil_w}x{self.sil_h} px, levels {[round(float(x), 1) for x in lv]}, frame origin ({self.ox},{self.oy})')


# ---------------------------------------------------------------- baking one sheet in one look
def light_vec(look):
    b, e = np.radians(look['bearing']), np.radians(look['elev'])
    v = np.array([np.sin(b) * np.cos(e), -(np.sin(e) * 1.2 + 0.15)], np.float32)
    return v / np.linalg.norm(v)


def bake_sheet(S, k, look, fib, n=N, ss=1.0):
    h, w = S.h, S.w
    a, d = S.alpha[k], S.sdf[k]
    L = light_vec(look)
    t = k / (n - 1)                       # 0 front .. 1 back
    front = 1 - t
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w / 2, h / 2
    R = 0.5 * np.hypot(S.sil_w, S.sil_h)
    q = 0.5 + 0.5 * np.clip(((xx - cx) * L[0] + (yy - cy) * L[1]) / R, -1, 1)          # 1 = towards the light
    top = 1 - smooth(cy - S.sil_h * 0.5, cy + S.sil_h * 0.5, yy)                      # 1 at the top of the cloud
    lit, midc, shade = hexrgb(look['lit']), hexrgb(look['mid']), hexrgb(look['shade'])
    s = look['face'][0] + look['face'][1] * q + look['face'][2] * front + look['face'][3] * top
    s = np.clip(s, 0, 1)[..., None]
    face = np.where(s < 0.5, mix(shade, midc, s * 2), mix(midc, lit, (s - 0.5) * 2))
    face = face * (1 + look['fibre'] * fib[..., None])
    # cut edge: a thin paper-white core, brighter on the side that faces the light
    gy, gx = np.gradient(ndi.gaussian_filter(d, 1.2))
    gn = np.hypot(gx, gy) + 1e-6
    nx, ny = -gx / gn, -gy / gn                                                       # outward normal
    facing = np.clip(nx * L[0] + ny * L[1], 0, 1)
    din = np.clip(d, 0, None)
    edge = smooth(2.3, 0.2, din)
    core = mix(face, np.array([0.97, 0.96, 0.93], np.float32), 0.6)
    face = mix(face, core, (look['edge'] * (0.35 + 0.65 * facing) * edge)[..., None])
    # rim light on the edges that face the light (the silver lining)
    rimw = look['rimw']
    rim = (facing ** 1.4) * smooth(rimw, 0.0, din) * look['rim']
    rimc = hexrgb(look['rimc'])
    face = face + rimc * rim[..., None] * (0.55 + 0.45 * front)
    face = np.clip(face, 0, 1)
    # drop shadow: onto the sheets behind (and the sky), away from the light; a tight contact shadow + a soft ambient one
    sh_dir = -L
    sc = look['shadowk']
    cont = ndi.gaussian_filter(ndi.shift(a, (sh_dir[1] * 3.0 * ss, sh_dir[0] * 3.0 * ss), order=1), 2.6 * ss) * 0.55
    amb = ndi.gaussian_filter(ndi.shift(a, (sh_dir[1] * 13.0 * ss, sh_dir[0] * 13.0 * ss), order=1), 10.0 * ss) * 0.40
    sha = np.clip(1 - (1 - cont * sc) * (1 - amb * sc), 0, 1)
    shc = hexrgb(look['shadow'])
    # composite sheet over shadow in premultiplied space
    ao = a + sha * (1 - a)
    rgb_p = face * a[..., None] + shc * (sha * (1 - a))[..., None]
    rgb = np.where(ao[..., None] > 1e-4, rgb_p / np.maximum(ao[..., None], 1e-4), 0)
    out = np.dstack([np.clip(rgb, 0, 1), ao])
    return (out * 255 + 0.5).astype(np.uint8)


def bake_look(S, name, fibs):
    look = LOOKS[name]
    ims = []
    for k in range(N):
        im = bake_sheet(S, k, look, fibs[k])
        Image.fromarray(im, 'RGBA').save(OUT / f'cloud_{name}_{k}.png', optimize=False, compress_level=3)
        ims.append(im)
    return ims


# ---------------------------------------------------------------- a quick preview compositor (python twin of the plate's drawing)
SKYM = 30   # parallax room around the sky and the hills


def sky_image(look, seed=5):
    """the sky sheet (FH + 2 SKYM rows): zenith -> mid -> horizon, the haze below the horizon, paper fibre, a little dither"""
    h, w = FH + 2 * SKYM, FW + 2 * SKYM
    top, mid, hor, below = hexrgb(look['sky'][0]), hexrgb(look['sky'][1]), hexrgb(look['sky'][2]), hexrgb(look['below'])
    y = ((np.arange(h, dtype=np.float32) - SKYM) / FH)[:, None, None]
    hy = look['horizon_y']
    c = mix(mix(top, mid, smooth(0.0, hy * 0.80, y)), hor, smooth(hy * 0.50, hy, y))
    c = mix(c, below, smooth(hy, hy + 0.17, y))
    c = np.broadcast_to(c, (h, w, 3)).copy()
    x = ((np.arange(w, dtype=np.float32) - SKYM) / FW - 0.5)[None, :, None]
    c *= 1 - 0.20 * (x * x) * 4 * 0.5                                # a touch of vignette so the sheet is not dead flat
    rng = np.random.default_rng(seed)
    c *= 1 + 0.022 * fibre(h, w, seed + 11)[..., None]
    c += (rng.random((h, w, 1), dtype=np.float32) - 0.5) / 255 * 1.6
    return np.clip(c, 0, 1)


HILL_Y = [1000, 1100]      # frame y of the top row of the far / near hill images
HILL_SPEC = [dict(base=1090, a=(34, 20, 8), lam=(980, 430, 190), ph=(0.4, 2.1, 4.0)),
             dict(base=1205, a=(44, 22, 7), lam=(780, 350, 160), ph=(3.0, 0.7, 5.1))]


def hills_image(look, which, fib_seed):
    """a rolling paper ridge, full width, from its top edge to the bottom of the frame; RGBA uint8 (the ridge's soft shadow above it included)"""
    sp = HILL_SPEC[which]
    w = FW + 2 * SKYM
    h = FH + SKYM - HILL_Y[which]
    x = np.arange(w, dtype=np.float32) - SKYM
    ridge = sp['base'] - HILL_Y[which] + sum(a * np.sin(2 * np.pi * x / l + p) for a, l, p in zip(sp['a'], sp['lam'], sp['ph']))
    ridge += 3.0 * fbm(1, w, fib_seed, scales=(37, 13), amps=(1, .5))[0]
    slope = np.gradient(ridge)
    yy = np.arange(h, dtype=np.float32)[:, None]
    d = (yy - ridge[None, :]) / np.sqrt(1 + slope[None, :] ** 2)            # signed distance, positive inside the hill
    d = d + 0.7 * fbm(h, w, fib_seed + 3, scales=(14, 5), amps=(1, .5))
    a = np.clip(0.5 + d / 1.1, 0, 1)
    c0 = hexrgb(look['hills'][which])
    t = smooth(0, 520, yy)
    face = mix(c0 * 1.12, c0 * 0.62, t[..., None] * 1.0) * np.ones((1, w, 1), np.float32)
    fib = fibre(h, w, fib_seed + 5)
    face = face * (1 + 0.035 * fib[..., None])
    edge = smooth(2.4, 0.2, np.clip(d, 0, None))
    core = mix(face, np.array([0.97, 0.96, 0.93], np.float32), 0.55)
    face = mix(face, core, (look['edge'] * 0.8 * edge)[..., None])
    sh = ndi.gaussian_filter(np.pad(a, ((24, 0), (0, 0)))[:h, :], 14.0) * 0.30 * look['shadowk']
    shc = hexrgb(look['shadow'])
    ao = a + sh * (1 - a)
    rgb = np.where(ao[..., None] > 1e-4, (face * a[..., None] + shc * (sh * (1 - a))[..., None]) / np.maximum(ao[..., None], 1e-4), 0)
    return (np.dstack([np.clip(rgb, 0, 1), ao]) * 255 + 0.5).astype(np.uint8)


def sun_layer(canvas, look, rays=True):
    """the sun / moon: a soft glow (screen), translucent paper rings and the disc; the python twin of the plate's drawing"""
    if not look.get('sun_xy'): return
    sx, sy = look['sun_xy']
    halo = look['halo']
    yy, xx = np.mgrid[0:canvas.shape[0], 0:canvas.shape[1]].astype(np.float32)
    r = np.hypot(xx - sx, yy - sy)
    glow = hexrgb(look['glow'])
    g = np.exp(-(r / (230 * (0.55 + 0.6 * halo))) ** 1.15) * (0.30 + 0.34 * min(halo, 1.15))
    canvas[:] = 1 - (1 - canvas) * (1 - glow * g[..., None])
    sun = hexrgb(look['sun'])
    for rad, al in ((165, 0.10), (112, 0.14), (74, 0.20)):
        rr = rad * (0.75 + 0.35 * halo)
        m = np.clip(rr - r, 0, 1)[..., None] * al
        canvas[:] = canvas * (1 - m) + sun * m
    m = np.clip(46 - r, 0, 1)[..., None]
    canvas[:] = canvas * (1 - m) + sun * m


def composite_preview(S, look_name, ims, cam=(0, 0), scale=0.5):
    look = LOOKS[look_name]
    canvas = sky_image(look)[SKYM:SKYM + FH, SKYM:SKYM + FW].copy()
    sun_layer(canvas, look)
    for which in (0,):
        hi = hills_image(look, which, 60 + which).astype(np.float32) / 255
        paste(canvas, hi, -SKYM, HILL_Y[which])
    for k in range(N - 1, -1, -1):
        im = ims[k].astype(np.float32) / 255
        par = 0.8 + 0.07 * (N - 1 - k)
        paste(canvas, im, S.ox + int(round(cam[0] * par)), S.oy + int(round(cam[1] * par)))
    hi = hills_image(look, 1, 61).astype(np.float32) / 255
    paste(canvas, hi, -SKYM + int(round(cam[0] * 1.8)), HILL_Y[1] + int(round(cam[1] * 1.8)))
    out = Image.fromarray((np.clip(canvas, 0, 1) * 255).astype(np.uint8))
    if scale != 1: out = out.resize((int(FW * scale), int(FH * scale)), Image.LANCZOS)
    return out


def paste(canvas, im, x0, y0):
    """alpha-composite an RGBA float image onto an RGB float canvas at (x0, y0), clipped"""
    h, w = im.shape[:2]
    cx0, cy0 = max(x0, 0), max(y0, 0)
    cx1, cy1 = min(x0 + w, canvas.shape[1]), min(y0 + h, canvas.shape[0])
    if cx1 <= cx0 or cy1 <= cy0: return
    sub = im[cy0 - y0:cy1 - y0, cx0 - x0:cx1 - x0]
    a = sub[..., 3:4]
    canvas[cy0:cy1, cx0:cx1] = canvas[cy0:cy1, cx0:cx1] * (1 - a) + sub[..., :3] * a


def contours(f, level=0.0):
    """marching squares: closed polylines (x, y) where the field f crosses `level` (f > level inside); chained by shared cell edges"""
    f = f - level
    h, w = f.shape
    b = f > 0
    cs = (b[:-1, :-1] * 8 + b[:-1, 1:] * 4 + b[1:, 1:] * 2 + b[1:, :-1] * 1)
    ii, jj = np.nonzero((cs > 0) & (cs < 15))
    # edge keys: ('h', i, j) between (i,j)-(i,j+1); ('v', i, j) between (i,j)-(i+1,j)
    adj = {}
    def link(a, c):
        adj.setdefault(a, []).append(c); adj.setdefault(c, []).append(a)
    for i, j in zip(ii.tolist(), jj.tolist()):
        c = int(cs[i, j])
        T, R, B, L = ('h', i, j), ('v', i, j + 1), ('h', i + 1, j), ('v', i, j)
        if c in (1, 14): link(L, B)
        elif c in (2, 13): link(B, R)
        elif c in (3, 12): link(L, R)
        elif c in (4, 11): link(T, R)
        elif c in (6, 9): link(T, B)
        elif c in (7, 8): link(L, T)
        elif c in (5, 10):
            centre = (f[i, j] + f[i, j + 1] + f[i + 1, j] + f[i + 1, j + 1]) > 0
            if (c == 5) == centre: link(L, T); link(B, R)
            else: link(L, B); link(T, R)
    def pt(k):
        t, i, j = k
        if t == 'h':
            a, c = f[i, j], f[i, j + 1]; return (j + a / (a - c), float(i))
        a, c = f[i, j], f[i + 1, j]; return (float(j), i + a / (a - c))
    seen, loops = set(), []
    for start in list(adj):
        if start in seen: continue
        loop, cur, prev = [], start, None
        while cur not in seen:
            seen.add(cur); loop.append(pt(cur))
            nxt = [n for n in adj[cur] if n != prev and n not in seen]
            if not nxt: break
            prev, cur = cur, nxt[0]
        if len(loop) > 20: loops.append(np.array(loop, np.float32))
    return loops


def smooth_loop(p, iters=3):
    for _ in range(iters):
        p = 0.25 * np.roll(p, 1, 0) + 0.5 * p + 0.25 * np.roll(p, -1, 0)
    return p


def write_outline(S, offset=9.0, step=3.0):
    """data/outline.json: the cut line around the cloud (the back sheet's outline pushed out by `offset` px), as polylines relative to the sheet raster"""
    loops = []
    for lp in contours(S.sdf[-1] + offset, 0.0):
        lp = smooth_loop(lp, 4)
        seg = np.hypot(*np.diff(np.vstack([lp, lp[:1]]), axis=0).T)
        if seg.sum() < 160: continue
        cum = np.r_[0, np.cumsum(seg)]
        n = max(12, int(cum[-1] / step))
        s = np.linspace(0, cum[-1], n, endpoint=False)
        xy = np.vstack([lp, lp[:1]])
        out = np.stack([np.interp(s, cum, xy[:, 0]), np.interp(s, cum, xy[:, 1])], 1)
        loops.append(dict(len=float(cum[-1]), pts=[[round(float(x), 1), round(float(y), 1)] for x, y in out]))
    loops.sort(key=lambda l: -l['len'])
    (HERE / 'data' / 'outline.json').write_text(json.dumps(dict(loops=loops)), encoding='utf-8')
    print('outline loops', [round(l['len']) for l in loops])


FAMILIES = ['cumulus', 'cumulonimbus', 'cirrus', 'lenticular', 'mammatus', 'stratocumulus', 'supercell', 'sea']
# the engine's own authored camera pitch per family (engine/library.mjs, radians; positive = looking up) and a column-mass threshold for the thin ones
PITCH = {'cumulus': .035, 'cumulonimbus': .025, 'cirrus': .25, 'lenticular': .16, 'mammatus': .48, 'stratocumulus': -.39, 'supercell': .079, 'sea': -.17}
THIN = {'cirrus': 0.4, 'lenticular': 0.8}


class Mini:
    """one cloud family as three nested sheets of white paper at thumbnail size (its own density volume from the unmodified engine, gold-lit dump, seed 18,
    turned by the family's authored camera pitch when that is more than a few degrees)"""
    def __init__(self, fam, box=(196, 128), margin=16):
        raw = np.fromfile(DUMP / f'{fam}_18_gold_field.bin', dtype=np.uint8).reshape(160, 112, 160, 4)
        g = raw[..., 1].astype(np.float32) / 255
        if abs(PITCH[fam]) > 0.1:
            g = ndi.rotate(g, float(np.degrees(PITCH[fam])), axes=(0, 1), reshape=False, order=1, mode='constant')
        th = THIN.get(fam, THETA)
        T0 = g[:, ::-1, :].sum(axis=0)
        ys, xs = np.where(T0 >= th)
        y0, y1, x0, x1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
        crop = T0[max(y0, 0):y1, max(x0, 0):x1]
        wv, hv = crop.shape[1] - 4, (crop.shape[0] - 4) * 0.924
        s = min(box[0] / wv, box[1] / hv)
        fr = [0.18, 0.55, 1.0]
        fields = [ndi.zoom(ndi.gaussian_filter(crop, sg), (s * 0.924, s), order=3) for sg in (1.0, 0.85, 0.65)]
        sil = fields[-1] >= th
        lv = [np.quantile(f[sil], 1 - q) if q < 1 else th for f, q in zip(fields, fr)]
        masks = [clean(f >= l, min_island=60, min_hole=40) for f, l in zip(fields, lv)]
        for k in range(len(masks) - 2, -1, -1): masks[k] &= masks[k + 1]
        yy, xx = np.where(masks[-1])
        by0, by1, bx0, bx1 = yy.min() - margin, yy.max() + margin + 1, xx.min() - margin, xx.max() + margin + 1
        self.h, self.w = int(by1 - by0), int(bx1 - bx0)
        self.sil_w, self.sil_h = int(xx.max() - xx.min() + 1), int(yy.max() - yy.min() + 1)
        self.alpha, self.sdf = [], []
        for k, m in enumerate(masks):
            mm = np.zeros((self.h, self.w), bool)
            sub = m[max(by0, 0):by1, max(bx0, 0):bx1]
            mm[(max(by0, 0) - by0):(max(by0, 0) - by0) + sub.shape[0], (max(bx0, 0) - bx0):(max(bx0, 0) - bx0) + sub.shape[1]] = sub
            d = sdf_of(mm, 300 + k, wob=(0.8, 0.2))
            self.sdf.append(d); self.alpha.append(np.clip(0.5 + d / 1.1, 0, 1).astype(np.float32))


FAMILY_LOOK = {'cumulus': 'gold', 'cumulonimbus': 'dawn', 'cirrus': 'alpine', 'lenticular': 'moon', 'mammatus': 'gold', 'stratocumulus': 'silver',
               'supercell': 'storm', 'sea': 'ember'}


def write_real():
    """data/cut/real_<look>.jpg: the project's own offline renders of the same seed (cumulus 18) in the seven lights, for the framed print;
    data/cut/famreal_<i>.jpg: its renders of the eight cloud families (seed 18, one light each), for the eight small prints (jobs_video1.json)"""
    src = Path('/home/tgdev/hermes-run/batch/cloudlab/assets/real')
    for nm in [n for n in ORDER if n != 'neutral']:
        im = Image.open(src / f'v_light_{nm}_1280.png').convert('RGB').resize((960, 540), Image.LANCZOS)
        im.save(OUT / f'real_{nm}.jpg', quality=90, subsampling=0)
        print('real', nm)
    for i, fam in enumerate(FAMILIES):
        im = Image.open(src / f'v_fam_{fam}_{FAMILY_LOOK[fam]}_960.png').convert('RGB').resize((384, 216), Image.LANCZOS)
        im.save(OUT / f'famreal_{i}.jpg', quality=92, subsampling=0)
        print('famreal', i, fam)


def write_families():
    """data/cut/fam_i.png + fam.json: the eight kinds of cloud as small white paper clouds"""
    look = LOOKS['neutral']
    meta = []
    for i, fam in enumerate(FAMILIES):
        M = Mini(fam)
        fib = fibre(M.h, M.w, 500 + i)
        out = np.zeros((M.h, M.w, 4), np.float32)
        for k in (2, 1, 0):
            im = bake_sheet(M, k, look, fib, n=3, ss=0.45).astype(np.float32) / 255
            a = im[..., 3:4]
            rgb_p = out[..., :3] * out[..., 3:4] * (1 - a) + im[..., :3] * a
            ao = a + out[..., 3:4] * (1 - a)
            out = np.dstack([np.where(ao > 1e-4, rgb_p / np.maximum(ao, 1e-4), 0), ao[..., 0]])
        Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(OUT / f'fam_{i}.png')
        meta.append(dict(name=fam, w=M.w, h=M.h))
    (OUT / 'fam.json').write_text(json.dumps(meta), encoding='utf-8')
    print('families', [(m['name'], m['w'], m['h']) for m in meta])


def write_looks(S):
    """data/looks.json: the looks plus the sheet geometry, read by the plate"""
    out = {'order': ORDER, 'N': N, 'sheet': dict(ox=S.ox, oy=S.oy, w=S.w, h=S.h, sil_w=S.sil_w, sil_h=S.sil_h), 'skym': SKYM,
           'hill_y': HILL_Y, 'frame': [FW, FH], 'looks': {}}
    for nm in ORDER:
        lk = dict(LOOKS[nm])
        L = light_vec(lk)
        lk['light'] = [float(L[0]), float(L[1])]
        out['looks'][nm] = lk
    (HERE / 'data' / 'looks.json').write_text(json.dumps(out, indent=1), encoding='utf-8')


if __name__ == '__main__':
    args = sys.argv[1:]
    names = ORDER
    if '--looks' in args: names = args[args.index('--looks') + 1].split(',')
    t0 = time.time()
    if '--families' in args:
        write_families(); sys.exit(0)
    if '--real' in args:
        write_real(); sys.exit(0)
    S = Sheets()
    write_looks(S)
    write_outline(S)
    fibs = [fibre(S.h, S.w, 40 + k) for k in range(N)]
    print(f'fibre {time.time() - t0:.1f}s')
    prev = []
    for nm in names:
        ims = bake_look(S, nm, fibs)
        look = LOOKS[nm]
        sky = (sky_image(look, 5 + ORDER.index(nm)) * 255 + 0.5).astype(np.uint8)
        Image.fromarray(sky).save(OUT / f'sky_{nm}.jpg', quality=93, subsampling=0)
        for which in (0, 1):
            Image.fromarray(hills_image(look, which, 60 + which), 'RGBA').save(OUT / f'hills{which}_{nm}.png', compress_level=3)
        print(nm, f'{time.time() - t0:.1f}s')
        if '--preview' in args:
            prev.append(composite_preview(S, nm, ims, cam=(0, 0), scale=0.5))
    if prev:
        sheet = Image.new('RGB', (540 * min(4, len(prev)), 960 * ((len(prev) + 3) // 4)))
        for i, p in enumerate(prev): sheet.paste(p, ((i % 4) * 540, (i // 4) * 960))
        sheet.save(WORK / 'preview_looks.png'); print('preview', sheet.size)
