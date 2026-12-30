"""make_bed.py: the music bed of a long video, rendered in parts.

analysis/make_music.py holds about 14 MB of RAM per second of bed, so a 9 minute bed needs more than the shared VM can give: earlyoom
killed it twice on 2026-12-29. Here each part (about 200 s) is rendered by make_music.render in its own process, with the narration's
speech windows shifted to where the part sits, and the parts are spliced on bar lines of one grid with one-bar equal-power crossfades.
The quiet intro and outro are lifted (the music policy sets one level for the whole piece).

episode.json "music" as for make_music.py, plus optional "bed_seeds" (one per part) and "edge_db" (the lift, default 4).

    EPISODE=<id> python longform/make_bed.py            # render the parts and splice them into audio/<music file>
    EPISODE=<id> python longform/make_bed.py splice     # splice the parts in work/bed/ again
"""
import json
import math
import pathlib
import subprocess
import sys
import time

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "analysis"))
SR = 48000
PART_S = 200.0
SKIP_BARS, END_BARS = 8, 8  # later parts start after their intro and build; earlier parts are cut before their own ending


def cuts(total: float, bar: float, d0: float, part_s: float = PART_S) -> list:
    """[0, ..., total]: about part_s apart, every inner cut on a bar line of the grid that starts at d0."""
    n = max(1, math.ceil(total / part_s))
    return [0.0] + [d0 + round((k * total / n - d0) / bar) * bar for k in range(1, n)] + [total]


def edge_lift(total: float, last_word: float, db: float) -> tuple:
    """(times, dB) of the gain that lifts the quiet intro (to 17 s) and the end card (from 3 s before the last word)."""
    return [0.0, 17.0, 20.0, last_word - 5.0, last_word - 3.0, total], [db, db, 0.0, 0.0, db, db]


def free_gb():
    for line in pathlib.Path("/proc/meminfo").read_text().splitlines():
        if line.startswith("MemAvailable"):
            return int(line.split()[1]) / 1e6


def plan():
    from ep import CONFIG, EP
    import music_policy
    import synth_space as SP
    mus, d0 = CONFIG["music"], float(CONFIG["voice"].get("lead", 0.2))
    total = float(json.loads((EP / "data/audio.json").read_text())["duration"])
    bar = 240.0 / mus["bpm"]
    marks = cuts(total, bar, d0)
    words = json.loads((EP / "data/lyrics.json").read_text())["lines"]
    windows = music_policy.merge(SP.speech_windows_from_lyrics(words))
    seeds = mus.get("bed_seeds") or [mus.get("seed", 1) + 1000 * i for i in range(len(marks) - 1)]
    parts = []
    for i, (start, end) in enumerate(zip(marks, marks[1:])):
        last = i == len(marks) - 2
        off = 0.0 if i == 0 else d0 + SKIP_BARS * bar  # local time that sits at `start` in the video
        used = end - start + (0.0 if last else bar)
        length = off + used + (0.0 if last else END_BARS * bar)
        local = [(a - start + off, b - start + off) for a, b in windows if b > start and a < start + used]
        parts.append(dict(start=start, end=end, off=off, used=used, length=length, windows=local, seed=seeds[i], out=EP / "work/bed" / f"p{i}"))
    return EP, mus, d0, total, bar, words, parts


def render_part(i):
    import make_music as M
    _, mus, d0, _, _, _, parts = plan()
    p = parts[i]
    res = M.render(mus["mood"], p["length"], bpm=mus["bpm"], key=mus.get("key"), seed=p["seed"], d0=d0, tail=mus.get("tail", 2.4),
                   voice_windows=p["windows"], percussion=bool(mus.get("percussion", False)))
    M.write_outputs(res, p["out"], "part.wav")
    m = res["meta"]
    print(f"part {i + 1}: {m['duration']:.1f}s {m['bpm']:g} bpm {m['key']} {m['bars']} bars {m['lufs']} LUFS", flush=True)


def splice():
    import soundfile as sf
    import synth_lib as L
    EP, mus, d0, total, bar, words, parts = plan()
    n = int(round(total * SR))
    out = np.zeros((n, 2), np.float32)
    xf = int(round(bar * SR))
    ramp = np.linspace(0, np.pi / 2, xf, dtype=np.float32)
    sections, events, kicks, snares, melody = [], [], [], [], []
    for i, p in enumerate(parts):
        y, sr = sf.read(p["out"] / "part.wav", dtype="float32")
        assert sr == SR
        a = int(round(p["start"] * SR))
        i0 = int(round(p["off"] * SR))
        seg = y[i0: i0 + min(int(round(p["used"] * SR)), n - a)].copy()
        if i:
            seg[:xf] *= np.sin(ramp)[:, None]
        if i < len(parts) - 1:
            seg[-xf:] *= np.cos(ramp)[:, None]
        out[a: a + len(seg)] += seg
        meta = json.loads((p["out"] / "music_meta.json").read_text())
        ev = json.loads((p["out"] / "music_events.json").read_text())
        shift, lo, hi = p["start"] - p["off"], p["start"], p["end"]
        sections += [{**s, "start": round(max(lo, s["start"] + shift), 6), "end": round(min(hi, s["end"] + shift), 6)}
                     for s in meta["sections"] if s["end"] + shift > lo and s["start"] + shift < hi]
        events += [{**e, "t": round(e["t"] + shift, 6)} for e in meta["events"] if lo <= e["t"] + shift < hi]
        kicks += [round(t + shift, 5) for t in ev["kicks"] if lo <= t + shift < hi]
        snares += [round(t + shift, 5) for t in ev["snares"] if lo <= t + shift < hi]
        melody += [[m[0] + shift, *m[1:]] for m in ev["melody"] if lo <= m[0] + shift < hi]
    last_word = max(w["end"] for line in words for w in line.get("words", []))
    lift = np.interp(np.arange(n) / SR, *edge_lift(total, last_word, float(mus.get("edge_db", 4.0))))
    out *= (10 ** (lift / 20)).astype(np.float32)[:, None]
    x = out.T.astype(np.float64)
    del out, lift

    def true_peak():  # in chunks: the whole bed oversampled 4x would take gigabytes
        step = 30 * SR
        return max(L.true_peak_db(x[:, a: a + step + SR // 10]) for a in range(0, x.shape[1], step))

    if true_peak() > -2.0:
        x = L.limiter(x, -2.4, 5.0)
    L.write_wav(EP / "audio" / mus["file"], x, "PCM_24")
    beat = 60.0 / mus["bpm"]
    k1 = int((total - d0) / beat + 1e-9)
    meta = {**json.loads((parts[0]["out"] / "music_meta.json").read_text()),
            "beats": [round(d0 + k * beat, 6) for k in range(k1 + 1)], "downbeats": [round(d0 + k * beat, 6) for k in range(0, k1 + 1, 4)],
            "sections": sections, "events": events, "duration": round(total, 6), "bars": int((total - d0) / bar),
            "parts": [round(p["start"], 3) for p in parts], "lufs": round(L.lufs(x), 2), "true_peak_db": round(true_peak(), 2)}
    (EP / "audio/music_meta.json").write_text(json.dumps(meta, indent=1))
    (EP / "audio/music_events.json").write_text(json.dumps(dict(kicks=kicks, snares=snares, melody=melody, events=events)))
    splices = ", ".join(f"{p['start']:.2f}" for p in parts[1:])
    print(f"wrote audio/{mus['file']} {total:.2f}s, splices at {splices} s, {meta['lufs']} LUFS, TP {meta['true_peak_db']} dBTP")


def main():
    for i in range(len(plan()[-1])):
        for _ in range(90):  # other projects share the machine: start a part only when it can fit
            if free_gb() > 5.0:
                break
            time.sleep(20)
        subprocess.run(["nice", "-n", "10", sys.executable, __file__, "part", str(i)], check=True)
    splice()


if __name__ == "__main__":
    if sys.argv[1:2] == ["part"]:
        render_part(int(sys.argv[2]))
    elif sys.argv[1:2] == ["splice"]:
        splice()
    else:
        main()
