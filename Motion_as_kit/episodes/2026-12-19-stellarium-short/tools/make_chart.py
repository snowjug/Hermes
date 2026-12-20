#!/usr/bin/env python3
"""make_chart.py: the star data the Short's plate draws (run once; the output data/chart.json is small and committed).

  ~/hermes-run/venv-media/bin/python tools/make_chart.py

Input: the ESA Hipparcos main catalogue (CDS VizieR I/239/hip_main, assets/hip_main.tsv of the run folder), positions carried from J1991.25 to J2000.0 with the proper motions.
Output data/chart.json: every star with Dec >= +25 deg and V <= 6.3 as [ra_deg, dec_deg, V] (J2000), the HIP numbers of the stick figures and the named stars (each one checked against
the catalogue: name, position and magnitude), and the figures themselves (the HIP line lists of Stellarium's Modern sky culture, CC BY-SA 4.0, skycultures/modern/index.json; Ursa Major simplified to 14 of its 19 lines).
"""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
EP = os.path.dirname(HERE)
RUN = os.path.expanduser("~/hermes-run/daily/runs/r20261219-2319-2")
sys.path.insert(0, os.path.join(RUN, "scratch"))
import hipload  # noqa: E402

# named stars: HIP -> (name, expected RA hours, expected Dec deg, expected V): checked against the catalogue below (a wrong HIP stops the build)
NAMED = {
    11767: ("Polaris", 2.530, 89.264, 1.98), 91262: ("Vega", 18.616, 38.78, 0.03), 102098: ("Deneb", 20.691, 45.28, 1.25), 105199: ("Alderamin", 21.310, 62.59, 2.45),
    116727: ("Errai", 23.656, 77.63, 3.21), 72607: ("Kochab", 14.845, 74.16, 2.08), 68756: ("Thuban", 14.073, 64.38, 3.65), 87833: ("Eltanin", 17.943, 51.49, 2.23),
    79992: ("Tau Her", 16.329, 46.31, 3.89), 54061: ("Dubhe", 11.062, 61.75, 1.79), 53910: ("Merak", 11.031, 56.38, 2.37), 62956: ("Alioth", 12.900, 55.96, 1.77),
    65378: ("Mizar", 13.399, 54.93, 2.23), 67301: ("Alkaid", 13.792, 49.31, 1.86), 3179: ("Schedar", 0.675, 56.54, 2.24), 746: ("Caph", 0.153, 59.15, 2.28),
    100453: ("Sadr", 20.370, 40.26, 2.23), 95947: ("Albireo", 19.512, 27.96, 3.18), 106032: ("Alfirk", 21.477, 70.56, 3.23), 85670: ("Rastaban", 17.507, 52.30, 2.79),
    94376: ("Altais", 19.209, 67.66, 3.07), 75097: ("Pherkad", 15.345, 71.83, 3.05),
}
# the figures: the HIP line lists of Stellarium's Modern sky culture (CC BY-SA 4.0; Ursa Major simplified to 14 of its 19 lines); every HIP number is in the catalogue, checked below
FIGURES = {
    "Ursa Minor": [[11767, 85822, 82080, 77055, 79822, 75097, 72607, 77055]],
    "Draco": [[87585, 87833, 85670, 85829, 87585, 94376, 97433, 94648, 89937, 83895, 80331, 78527, 75458, 68756, 61281, 56211]],
    "Cepheus": [[109492, 112724, 106032, 105199, 109492], [112724, 116727, 106032]],
    "Cygnus": [[94779, 95853, 97165, 100453, 102098], [100453, 102488, 104732, 107310], [100453, 98110, 95947]],
    "Lyra": [[91262, 91971, 92420, 93194, 92791, 91971]],
    "Cassiopeia": [[8886, 6686, 4427, 3179, 746]],
    "Ursa Major": [[67301, 65378, 62956, 59774, 54061, 53910, 58001, 59774], [58001, 57399, 54539, 50372], [54539, 50801], [53910, 48402, 46853, 44471]],
}


def sep(ra1, de1, ra2, de2):
    a1, b1, a2, b2 = map(np.radians, (ra1, de1, ra2, de2))
    c = np.sin(b1) * np.sin(b2) + np.cos(b1) * np.cos(b2) * np.cos(a1 - a2)
    return float(np.degrees(np.arccos(np.clip(c, -1, 1))))


def main():
    d = hipload.load()
    H = {int(h): i for i, h in enumerate(d["hip"])}
    bad = 0
    for hip, (name, rh, de, vm) in NAMED.items():
        if hip not in H:
            print("HIP", hip, name, "not in the catalogue"); bad += 1; continue
        i = H[hip]
        s = sep(rh * 15, de, d["ra"][i], d["dec"][i])
        if s > 0.35 or abs(d["vmag"][i] - vm) > 0.4:
            print(f"CHECK {name} HIP {hip}: sep {s:.3f} deg, catalogue V {d['vmag'][i]:.2f} (expected {vm}), RA {d['ra'][i]/15:.3f}h Dec {d['dec'][i]:.2f}"); bad += 1
    for fig, lines in FIGURES.items():
        for ln in lines:
            for hip in ln:
                if hip not in H:
                    print("figure", fig, "HIP", hip, "not in the catalogue"); bad += 1
                elif not (d["dec"][H[hip]] > 25 and d["vmag"][H[hip]] < 6.0):
                    print("figure", fig, "HIP", hip, "dec", d["dec"][H[hip]], "V", d["vmag"][H[hip]], "(outside the chart or faint)"); bad += 1
    if bad:
        sys.exit(f"{bad} problems")
    ok = np.isfinite(d["ra"]) & np.isfinite(d["dec"]) & np.isfinite(d["vmag"]) & (d["dec"] >= 25.0) & (d["vmag"] <= 6.3)
    idx = np.where(ok)[0]
    idx = idx[np.argsort(d["vmag"][idx])]
    stars = [[round(float(d["ra"][i]), 3), round(float(d["dec"][i]), 3), round(float(d["vmag"][i]), 2)] for i in idx]
    hips = [int(d["hip"][i]) for i in idx]
    # every figure and named star must be in the star list (the chart draws them from it)
    need = {h for ln in sum(FIGURES.values(), []) for h in ln} | set(NAMED)
    missing = [h for h in need if h not in set(hips)]
    if missing:
        sys.exit(f"figure/named stars missing from the list: {missing}")
    out = dict(
        source="ESA Hipparcos (1997) via CDS VizieR I/239, positions carried to J2000.0 with the proper motions; the figures are the HIP line lists of Stellarium's Modern sky culture (CC BY-SA 4.0; Ursa Major simplified to 14 of its 19 lines)",
        stars=stars, hip=hips,
        named={str(h): dict(name=n, ra=round(float(d["ra"][H[h]]), 3), dec=round(float(d["dec"][H[h]]), 3), v=round(float(d["vmag"][H[h]]), 2)) for h, (n, *_r) in NAMED.items()},
        figures=FIGURES,
    )
    os.makedirs(os.path.join(EP, "data"), exist_ok=True)
    p = os.path.join(EP, "data", "chart.json")
    json.dump(out, open(p, "w"), separators=(",", ":"))
    print(f"{len(stars)} stars (Dec >= +25, V <= 6.3), {len(NAMED)} named, {sum(len(v) for v in FIGURES.values())} figure polylines -> {p} ({os.path.getsize(p)//1024} KB)")


if __name__ == "__main__":
    main()
