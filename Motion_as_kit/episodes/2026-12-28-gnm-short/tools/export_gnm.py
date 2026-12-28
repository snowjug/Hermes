"""Export the GNM Head keyframes this Short draws, straight from Google's model code and weights.

    PYTHONPATH=<GNM checkout> python tools/export_gnm.py <path/to/gnm_head.npz> <out dir>

gnm_head.npz: v4_0 from https://huggingface.co/google/gnm-v4 (Apache-2.0, sha256 89bfb586...0b0a2fc44).
Needs numpy and the GNM package deps (etils, absl-py, immutabledict, jaxtyping, scipy). Output (git-ignored):
  mesh.bin    Uint16 triangles, Uint8 region per vertex, Uint8 skinning weights (4 joints x V)
  keys.bin    per keyframe: Int16 positions (metres * SCALE), Uint8 ambient occlusion per vertex
  meta.json   keyframe names, joints per keyframe, coefficients of the identity faces (shown on the sliders)
Morphs between keyframes are linear in the plate: the model itself is linear before posing, so every in-between is a real GNM shape.
"""
import json
import sys
from pathlib import Path

import numpy as np
from gnm.shape import gnm_numpy, semantic_sampler

SCALE = 20000.0  # int16 covers +-1.63 m at 0.05 mm
REGIONS = ["skin", "lip", "teeth", "gums", "tongue", "sclera", "iris", "pupil", "cornea", "mouth"]
IDS = {"a": 108, "b": 114, "c": 103, "d": 112, "e": 104, "f": 121, "g": 101, "h": 117}
EXPR = {"happy": ("happy", 4), "wink": ("wink_left", 9), "pucker": ("pucker", 5), "surprise": ("surprise", 2), "tongue": ("tongue_center", 7),
        "snarl": ("snarl", 3)}
EXPR_FACE = "c"
# a plain wink sample reads as a droop, so it keeps 55 % of the "happy" sample's lower face (both from the repo's sampler)
WINK_SMILE = 0.55
# the hook: a cursor drags one slider at a time on the first face, so only that coefficient changes (slider index, new value)
HOOK_DRAGS = [(0, -2.0), (1, 2.6), (2, -0.7), (1, -1.4)]
# the browser beat copies the project page demo: it starts at the template (all sliders 0) and drags Head PC 1, then Head PC 2
DEMO = {"demo1": {0: 3.0}, "demo2": {0: 3.0, 1: -3.0}}


def identity(m, seed):
    """a random identity: the 170 head components drawn from N(0, 1), clipped to +-2.2 (README: typical range -3..3)"""
    rng = np.random.default_rng(seed)
    v = np.zeros(m.identity_dim, np.float32)
    v[:170] = np.clip(rng.normal(0, 1.0, 170), -2.2, 2.2)
    return v


def regions(z):
    g = dict(zip(z["vertex_group_names"], z["vertex_groups"] > 0.5))
    lab = np.zeros(z["template_vertex_positions"].shape[0], np.uint8)
    order = [("mouth", g["mouth_sock"]), ("lip", g["upper_lip"] | g["lower_lip"]), ("gums", g["gums"]), ("teeth", g["teeth"]),
             ("tongue", g["tongue"]), ("cornea", g["eye_exteriors"]), ("sclera", g["scleras"]), ("iris", g["irises"]), ("pupil", g["pupils"])]
    for name, sel in order:
        lab[sel] = REGIONS.index(name)
    return lab


def normals(v, tris):
    fn = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, tris[:, k], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def occlusion(v, tris, cornea, voxel=0.0028, rays=48, steps=14, seed=5):
    """per-vertex ambient occlusion: voxelise the surface (without the clear corneas), march rays over the normal hemisphere"""
    keep = ~cornea[tris].all(axis=1)
    t = tris[keep]
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    pts = [v]
    for u, w in [(1 / 3, 1 / 3), (0.5, 0.0), (0.0, 0.5), (0.5, 0.5), (0.2, 0.2), (0.6, 0.2), (0.2, 0.6)]:
        pts.append(a + u * (b - a) + w * (c - a))
    pts = np.concatenate(pts)
    lo = v.min(axis=0) - 6 * voxel
    dims = np.ceil((v.max(axis=0) + 6 * voxel - lo) / voxel).astype(int) + 1
    grid = np.zeros(dims, bool)
    idx = np.floor((pts - lo) / voxel).astype(int)
    grid[idx[:, 0], idx[:, 1], idx[:, 2]] = True
    n = normals(v, tris)
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(rays, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    occ = np.zeros(len(v))
    total = np.zeros(len(v))
    for r in range(rays):
        dirs = np.where((n @ d[r])[:, None] > 0, d[r], -d[r])
        weight = np.clip(np.sum(dirs * n, axis=1), 0.05, 1)
        hit = np.zeros(len(v), bool)
        strength = np.zeros(len(v))
        start = v + n * voxel * 1.6
        for s in range(1, steps + 1):
            p = start + dirs * voxel * (s * 1.15)
            i = np.clip(np.floor((p - lo) / voxel).astype(int), 0, dims - 1)
            new = grid[i[:, 0], i[:, 1], i[:, 2]] & ~hit
            strength[new] = 1.0 - 0.55 * (s - 1) / steps
            hit |= new
        occ += strength * weight
        total += weight
    return np.clip(1.0 - occ / total, 0, 1)


def main(npz, out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    m = gnm_numpy.GNM.from_custom_file(npz)
    z = np.load(npz)
    tris = z["triangles"].astype(np.uint16)
    lab = regions(z)
    es = semantic_sampler.ExpressionSampler()
    label = {v: k for k, v in es.expression_label_mapping.items()}

    def expr(name, seed):
        return es.sample_expression(semantic_sampler.Expression(label[name]), 1, rng=np.random.default_rng(seed))[0]

    keys = {"neutral": (np.zeros(m.identity_dim, np.float32), np.zeros(m.expression_dim, np.float32))}
    for k, seed in IDS.items():
        keys["id_" + k] = (identity(m, seed), np.zeros(m.expression_dim, np.float32))
    base = keys["id_" + EXPR_FACE][0]
    for k, (name, seed) in EXPR.items():
        keys["x_" + k] = (base, expr(name, seed).astype(np.float32))
    lower = [i for i, s in enumerate(z["expression_names"]) if str(s).startswith("lower_face")]
    keys["x_wink"][1][lower] = keys["x_happy"][1][lower] * WINK_SMILE
    upper = [i for i, s in enumerate(z["expression_names"]) if not str(s).startswith("lower_face")]
    keys["x_wink"][1][upper] *= 1.3  # the sampled wink leaves a slit of iris showing
    # in the pucker the gums and teeth poke through the chin skin: nudge them back by 5 mm (z is forward)
    mouth_parts = np.isin(lab, [REGIONS.index("gums"), REGIONS.index("teeth")])
    v = keys["id_a"][0]
    for n, (i, x) in enumerate(HOOK_DRAGS, 1):
        v = v.copy()
        v[i] = x
        keys[f"hook{n}"] = (v, np.zeros(m.expression_dim, np.float32))
    for k, sliders in DEMO.items():
        v = np.zeros(m.identity_dim, np.float32)
        for i, x in sliders.items():
            v[i] = x
        keys[k] = (v, np.zeros(m.expression_dim, np.float32))

    weights = np.clip(np.round(z["skinning_weights"] * 255), 0, 255).astype(np.uint8)
    with open(out / "mesh.bin", "wb") as f:
        f.write(tris.tobytes())
        f.write(lab.tobytes())
        f.write(weights.tobytes())

    # the three expression components that move most in the "383" beat, shown there as sliders
    shown = np.sort(np.argsort(np.abs(keys["x_snarl"][1]) + np.abs(keys["x_surprise"][1]))[-3:])
    print("expression sliders:", [(str(z["expression_names"][j]), round(float(keys["x_snarl"][1][j]), 2),
                                   round(float(keys["x_surprise"][1][j]), 2)) for j in shown])
    meta = {"vertices": int(len(lab)), "triangles": int(len(tris)), "scale": SCALE, "regions": REGIONS,
            "parents": [int(p) for p in z["joint_parent_indices"]], "keys": [], "identity_names": [str(s) for s in z["identity_names"][:12]]}
    cornea = lab == REGIONS.index("cornea")
    with open(out / "keys.bin", "wb") as f:
        for name, (i, e) in keys.items():
            v = np.array(m(identity=i, expression=e), np.float32)
            if name == "x_pucker":
                v[mouth_parts, 2] -= 0.005
            joints = z["template_joint_positions"] + np.einsum("i,ijk->jk", i, z["joint_identity_basis"])
            ao = occlusion(v, tris.astype(np.int64), cornea)
            f.write(np.round(v * SCALE).astype(np.int16).tobytes())
            f.write(np.round(ao * 255).astype(np.uint8).tobytes())
            if len(lab) % 2:
                f.write(b"\0")  # keep the next int16 block aligned
            meta["keys"].append({"name": name, "joints": [[round(float(x), 6) for x in j] for j in joints],
                                 "coef": [round(float(x), 3) for x in i[:12]], "ecoef": [round(float(e[j]), 3) for j in shown]})
            print(f"{name:11s} y {v[:, 1].min():.3f}..{v[:, 1].max():.3f} ao mean {ao.mean():.2f}")
    (out / "meta.json").write_text(json.dumps(meta))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
