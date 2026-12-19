#!/usr/bin/env python3
"""make_sky_data.py: builds the sky data the Stellarium video's plates load (run once per machine; outputs are git-ignored under work/sky/).

  ~/hermes-run/venv-media/bin/python tools/make_sky_data.py [--tsv PATH] [--skyc DIR]

Inputs
  hip_main.tsv  the ESA Hipparcos main catalogue (CDS VizieR I/239/hip_main: HIP, RAICRS, DEICRS, Vmag, B-V, pmRA, pmDE, Plx, SpType), downloaded from the CfA
                VizieR mirror when --tsv is missing:
                https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=I/239/hip_main&-out=HIP,RAICRS,DEICRS,Vmag,B-V,pmRA,pmDE,Plx,SpType&-out.max=unlimited&-sort=Vmag
  skycultures/  index.json files of Stellarium's sky cultures (raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/<name>/index.json)
Outputs (work/sky/)
  stars.f32  N x 5 float32: x y z (J2000 unit vector, epoch 2000.0), V magnitude, B-V        (sorted brightest first)
  stars.pm   N x 2 float32: proper motion in RA (mas/yr, already x cos dec) and Dec (mas/yr)
  stars.hip  N x int32      Hipparcos number
  mw.f32     256 x 128 x float32  smoothed star-count density in galactic (l, b); u = l / 360, v = (b + 90) / 180
and data/skydata.json (committed, small): star names by HIP, the western stick figures, the sky-culture figures of Orion and the licences to credit.
"""
import argparse, json, math, os, sys, urllib.request
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
EP = os.path.dirname(HERE)
RUN = os.environ.get("PAIR_RUNID", "r20261219-2319-2")
HOME = os.path.expanduser("~/hermes-run")
CFA = ("https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=I/239/hip_main&-out=HIP,RAICRS,DEICRS,Vmag,B-V,pmRA,pmDE,Plx,SpType&-out.max=unlimited&-sort=Vmag")


def load_tsv(path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        print("downloading", CFA)
        urllib.request.urlretrieve(CFA, path)
    rows, header = [], None
    with open(path, encoding="utf-8", errors="ignore") as f:
        for ln in f:
            if ln.startswith("#") or not ln.strip():
                continue
            p = ln.rstrip("\n").split("\t")
            if header is None:
                header = [h.strip() for h in p]
                continue
            if not p[0].strip().isdigit():
                continue
            rows.append(p)
    ix = {h: i for i, h in enumerate(header)}

    def col(name):
        out = np.full(len(rows), np.nan)
        for k, r in enumerate(rows):
            try:
                out[k] = float(r[ix[name]])
            except (ValueError, IndexError):
                pass
        return out
    return dict(hip=col("HIP").astype(np.int64), ra=col("RAICRS"), de=col("DEICRS"), v=col("Vmag"), bv=col("B-V"), pmra=col("pmRA"), pmde=col("pmDE"))


# the stick figures drawn in the western style (HIP lists; every number was checked against the catalogue's positions and magnitudes)
WESTERN = {
    "Orion": [[27989, 25336, 26207, 27989], [27989, 26727, 26311, 25930, 25336], [26727, 27366], [25930, 24436], [26727, 27366, 24436, 25930]],
    "Ursa Major": [[54061, 53910, 58001, 59774, 54061], [59774, 62956, 65378, 67301]],
    "Ursa Minor": [[11767, 85822, 82080, 77055, 79822, 75097, 72607, 77055]],
    "Cassiopeia": [[746, 3179, 4427, 6686, 8886]],
    "Cygnus": [[102098, 100453, 95947], [97165, 100453, 102488]],
    "Lyra": [[91262, 91971, 92791, 93194, 92420, 91971]],
    "Scorpius": [[78820, 78401, 80112, 80763, 81266, 82396, 82514, 82729, 84143, 86228, 87073, 86670, 85927, 85696]],
    "Crux": [[60718, 61084], [62434, 59747]],
    "Leo": [[49669, 49583, 50583, 50335, 48455, 47908], [50583, 54872, 57632, 54879, 49669]],
    "Taurus": [[21421, 20889, 20455, 20205, 20894, 21421], [21421, 25428], [20889, 26451]],
    "Gemini": [[36850, 37826], [36850, 32246, 30343], [37826, 35550, 31681]],
    "Canis Major": [[32349, 30324], [32349, 34444, 33579], [34444, 35904]],
    "Pegasus": [[113963, 113881, 677, 1067, 113963]],
    "Aquila": [[97278, 97649, 98036]],
    "Boötes": [[69673, 72105, 71075, 73555, 69673]],
}
NAMES = json.load(open(os.path.join(HERE, "star_names.json")))["stars"] if os.path.exists(os.path.join(HERE, "star_names.json")) else {}

ORION_CULTURES = [
    # (file, id, who, licence) -- the figure ids in the project's own index.json files
    ("modern", "CON modern Ori", "Modern (IAU)", "CC BY-SA 4.0"),
    ("hawaiian_starlines", "CON hawaiian_starlines KHK", "Hawaiian Starlines", "CC BY-SA 4.0"),
    ("chinese", "CON chinese 003", "Chinese", "CC BY-SA 4.0"),
    ("egyptian", "CON egyptian 005", "Egyptian", "GNU GPL v2.0"),
    ("maori", "CON maori 003", "Maori", "CC BY-SA 4.0"),
    ("tongan", "CON tongan 007", "Tongan", "CC BY-SA 4.0"),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tsv", default=os.path.join(HOME, "daily/runs", RUN, "assets/hip_main.tsv"))
    ap.add_argument("--skyc", default=os.path.join(HOME, "daily/runs", RUN, "assets/skycultures"))
    a = ap.parse_args()
    d = load_tsv(a.tsv)
    n0 = len(d["hip"])
    ok = np.isfinite(d["ra"]) & np.isfinite(d["de"])
    for k in d:
        d[k] = d[k][ok]
    print(f"{n0 - int(ok.sum())} entries without a position dropped")
    v = np.where(np.isfinite(d["v"]), d["v"], 14.0)
    order = np.argsort(v, kind="stable")
    for k in d:
        d[k] = d[k][order]
    v = v[order]
    # J1991.25 -> J2000.0 with the proper motion
    dt = 8.75
    pmra = np.nan_to_num(d["pmra"]); pmde = np.nan_to_num(d["pmde"])
    ra = np.radians(d["ra"] + pmra / np.cos(np.radians(d["de"])) * dt / 3.6e6)
    de = np.radians(d["de"] + pmde * dt / 3.6e6)
    x, y, z = np.cos(de) * np.cos(ra), np.cos(de) * np.sin(ra), np.sin(de)
    bv = np.clip(np.where(np.isfinite(d["bv"]), d["bv"], 0.5), -0.4, 2.1)
    out = os.path.join(EP, "work", "sky")
    os.makedirs(out, exist_ok=True)
    np.stack([x, y, z, v, bv], axis=1).astype("<f4").tofile(os.path.join(out, "stars.f32"))
    np.stack([pmra, pmde], axis=1).astype("<f4").tofile(os.path.join(out, "stars.pm"))
    d["hip"].astype("<i4").tofile(os.path.join(out, "stars.hip"))

    # galactic star-count density (J2000 -> galactic rotation matrix, the IAU one)
    Rg = np.array([[-0.0548755604, -0.8734370902, -0.4838350155],
                   [0.4941094279, -0.4448296300, 0.7469822445],
                   [-0.8676661490, -0.1980763734, 0.4559837762]])
    g = np.stack([x, y, z], axis=0).T @ Rg.T
    l = np.degrees(np.arctan2(g[:, 1], g[:, 0])) % 360.0
    b = np.degrees(np.arcsin(np.clip(g[:, 2], -1, 1)))
    NU, NV = 256, 128
    sel = (v > 7.0) & (v < 11.5)
    H, _, _ = np.histogram2d(l[sel], b[sel], bins=[NU, NV], range=[[0, 360], [-90, 90]])
    # gaussian smoothing in (l, b) with wrap in l
    def gauss(arr, sig_cells, axis):
        r = int(3 * sig_cells) + 1
        k = np.exp(-0.5 * (np.arange(-r, r + 1) / sig_cells) ** 2); k /= k.sum()
        pad = [(0, 0), (0, 0)]
        if axis == 0:
            ext = np.concatenate([arr[-r:], arr, arr[:r]], axis=0)
            return np.stack([np.convolve(ext[:, j], k, mode="valid") for j in range(arr.shape[1])], axis=1)
        ext = np.pad(arr, ((0, 0), (r, r)), mode="edge")
        return np.stack([np.convolve(ext[i, :], k, mode="valid") for i in range(arr.shape[0])], axis=0)
    Hs = gauss(gauss(H, 2.2, 0), 2.2, 1)
    Hs = Hs / np.percentile(Hs, 99.5)
    Hs = np.clip(Hs, 0, 1.4) ** 0.8
    # stored as [v][u] rows (v = (b+90)/180 from the south pole up), u = l/360
    Hs.T.astype("<f4").tofile(os.path.join(out, "mw.f32"))
    print(f"stars {n0}  V<6.5 {(v < 6.5).sum()}  mw map {NU}x{NV}  -> {out}")

    # names + figures + cultures (committed)
    hipset = set(int(h) for h in d["hip"])
    west = {k: [[h for h in ln] for ln in lns] for k, lns in WESTERN.items()}
    for k, lns in west.items():
        for ln in lns:
            for h in ln:
                if h not in hipset:
                    sys.exit(f"HIP {h} of {k} is not in the catalogue")
    cult = []
    for fn, cid, who, lic in ORION_CULTURES:
        p = os.path.join(a.skyc, fn + ".index.json")
        if not os.path.exists(p):
            sys.exit(f"missing {p} (fetch it from raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/{fn}/index.json)")
        j = json.load(open(p, encoding="utf-8"))
        c = next(k for k in j["constellations"] if k["id"] == cid)
        cn = c.get("common_name", {})
        lines = [[s for s in ln if isinstance(s, int)] for ln in c["lines"]]
        lines = [ln for ln in lines if len(ln) >= 2]
        cult.append(dict(culture=who, english=cn.get("english"), native=cn.get("native"), pron=cn.get("pronounce"), licence=lic, source=f"skycultures/{fn}/index.json", id=cid, lines=lines))
    # the newest sky culture (v26.3): one figure, over the Big Dipper
    pj = json.load(open(os.path.join(a.skyc, "potawatomi.index.json"), encoding="utf-8"))
    pf = next(k for k in pj["constellations"] if k["id"] == "CON potawatomi Fisher")
    pcn = pf.get("common_name", {})
    potawatomi = dict(culture="Potawatomi", english=pcn.get("english"), native=pcn.get("native"), licence="CC BY-SA 4.0 (data); the project team: Potawatomi Star Knowledge, Pokagon Band of Potawatomi",
                      source="skycultures/potawatomi/index.json", id=pf["id"], lines=[[x for x in ln if isinstance(x, int)] for ln in pf["lines"]])
    sd = dict(source="ESA Hipparcos (CDS VizieR I/239); figures: the channel's own stick figures; cultures: Stellarium sky-culture files (project data)",
              names={str(k): v_ for k, v_ in NAMES.items()}, western=west, orion_cultures=cult, potawatomi_fisher=potawatomi)
    json.dump(sd, open(os.path.join(EP, "data", "skydata.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("data/skydata.json written:", len(NAMES), "names,", len(west), "figures,", len(cult), "cultures")


if __name__ == "__main__":
    main()
