#!/usr/bin/env python3
"""pole_model.py: the Short's simplified precession model, checked against the Hipparcos positions.

  ~/hermes-run/venv-media/bin/python tools/pole_model.py            # prints the check table

Model (an ILLUSTRATION, not Stellarium's IAU2006 precession): the pole of date is the J2000 pole (0,0,1) rotated about the ecliptic pole axis
(0, -sin eps, cos eps), eps = 23.4393 deg, by the angle -2*pi*t/25772 (t in years from 2000; Rodrigues' formula). The plate (scenes/main.ts) uses the same maths.
"""
import math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.expanduser("~/hermes-run/daily/runs/r20261219-2319-2/scratch")))
import hipload  # noqa: E402

EPS = math.radians(23.4393)
PERIOD = 25772.0
AXIS = np.array([0.0, -math.sin(EPS), math.cos(EPS)])


def pole(t):
    """unit vector of the pole of date at t years from 2000 (J2000 equatorial frame)"""
    th = -2.0 * math.pi * t / PERIOD
    v = np.array([0.0, 0.0, 1.0])
    return v * math.cos(th) + np.cross(AXIS, v) * math.sin(th) + AXIS * np.dot(AXIS, v) * (1 - math.cos(th))


def radec_vec(ra_deg, dec_deg):
    ra, de = math.radians(ra_deg), math.radians(dec_deg)
    return np.array([math.cos(de) * math.cos(ra), math.cos(de) * math.sin(ra), math.sin(de)])


def sep(a, b):
    return math.degrees(math.acos(max(-1.0, min(1.0, float(np.dot(a, b))))))


if __name__ == "__main__":
    d = hipload.load()
    hip = {int(h): i for i, h in enumerate(d["hip"])}
    NAMES = {11767: "Polaris", 91262: "Vega", 102098: "Deneb", 105199: "Alderamin", 116727: "Errai", 72607: "Kochab", 68756: "Thuban", 87833: "Eltanin", 79992: "Tau Her", 94376: "Altais (d Dra)", 97165: "Delta Cyg"}
    ts = np.arange(-30000, 30001, 10)
    P = np.array([pole(t) for t in ts])
    print("sep(pole(t), pole(0)) at +14,000 y:", round(sep(pole(14000), pole(0)), 3), "deg   (guide: nearly 47)")
    print("sep(pole(14000), Polaris(J2000)):", round(sep(pole(14000), radec_vec(d['ra'][hip[11767]], d['dec'][hip[11767]])), 3), "deg")
    for h, n in NAMES.items():
        if h not in hip:
            print(n, "missing"); continue
        k = hip[h]
        v = radec_vec(d["ra"][k], d["dec"][k])
        ang = np.degrees(np.arccos(np.clip(P @ v, -1, 1)))
        # closest approach in the window 0 .. +25772 and (for the past) -25772 .. 0
        for lo, hi, tag in ((0, 25772, "future cycle"), (-25772, 0, "past cycle")):
            m = (ts >= lo) & (ts <= hi)
            j = np.argmin(np.where(m, ang, 1e9))
            print(f"{n:10s} HIP {h:6d} RA {d['ra'][k]/15:7.3f}h Dec {d['dec'][k]:7.3f}  closest {ang[j]:6.2f} deg at t={ts[j]:6d} (year {2000+ts[j]:6d})  [{tag}]")
    # direction check: where is the pole after 4,000 y (it should head for Cepheus: RA ~ 21-23h)
    for t in (0, 2000, 4000, 7500, 10200, 13800, 14000, 20972):
        v = pole(t)
        ra = math.degrees(math.atan2(v[1], v[0])) % 360 / 15
        de = math.degrees(math.asin(v[2]))
        print(f"t={t:6d}: pole RA {ra:6.3f}h Dec {de:7.3f}  from J2000 pole {sep(v, pole(0)):6.2f} deg")
