"""Music lab of the Rattle Short (audio helper; not part of the plate): renders a CANDIDATE music block with the kit's own make_music.render()
without touching episode.json (whose hash the render queue watches), writes it to work/audio/<name>.wav + <name>.meta.json and prints a bar-by-bar table.

    EPISODE=2026-12-20-rattle-short nice -n 10 python snd/music_lab.py work/audio/cand1.json [--name cand1] [--stems]

The candidate json is the "music" block as it would go into episode.json (mood, bpm, key, seed, downbeat_offset, form, tail, voice_dip, carve ...).
The same block in episode.json gives the same file through `analysis/make_music.py` (seeded).
"""
import argparse, json, sys, time, zlib
from pathlib import Path

import numpy as np

KIT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(KIT / "analysis"))
import make_music as MM  # noqa: E402
import synth_lib as L  # noqa: E402
import synth_space as SP  # noqa: E402
from ep import EP, CONFIG  # noqa: E402

SR = L.SR


def render_block(mus: dict, duration=None, verbose=True):
    voice = CONFIG.get("voice") or {}
    T = float(duration or mus.get("duration") or json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))["duration"])
    d0 = float(mus.get("downbeat_offset", voice.get("lead", 0.2)))
    mood = mus.get("mood", MM.DEFAULT_MOOD)
    tail = float(mus.get("tail", max(2.0, float(voice.get("tail", 2.4)))))
    seed = mus.get("seed", zlib.crc32(EP.name.encode()) & 0xFFFF)
    kw = dict(bpm=mus.get("bpm"), key=mus.get("key"), seed=seed, d0=d0, drop_at=mus.get("drop_at"), sections=mus.get("sections"), form=mus.get("form"),
              breakdown=mus.get("breakdown", "auto"), tail=tail, target=float(mus.get("lufs", -14.0)), lock_drop=bool(mus.get("lock_drop", False)),
              fit_end=bool(mus.get("fit_end", False)), swing=mus.get("swing"), carve=mus.get("carve"), engine=int(mus.get("engine", 3)),
              tp_limit=float(mus.get("true_peak", MM.TP_LIMIT)))
    vd = mus.get("voice_dip", True)
    dip_db = float(vd.get("db", 3.0) if isinstance(vd, dict) else (3.0 if vd is True else (vd or 0)))
    windows = None
    if dip_db:
        lyr = EP / "data" / "lyrics.json"
        windows = SP.speech_windows_from_lyrics(json.loads(lyr.read_text(encoding="utf-8")).get("lines", []))
    kw.update(voice_windows=windows, voice_dip_db=dip_db)
    return MM.render(mood, T, verbose=verbose, **kw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("block", help="json file with the music block")
    ap.add_argument("--name", default=None)
    ap.add_argument("--stems", action="store_true")
    a = ap.parse_args()
    mus = json.loads(Path(a.block).read_text(encoding="utf-8"))
    name = a.name or Path(a.block).stem
    t0 = time.time()
    res = render_block(mus)
    out = EP / "work" / "audio"
    out.mkdir(parents=True, exist_ok=True)
    L.write_wav(out / f"{name}.wav", res["audio"], "PCM_24")
    (out / f"{name}.meta.json").write_text(json.dumps(res["meta"], indent=1), encoding="utf-8")
    P = res["piece"]
    (out / f"{name}.events.json").write_text(json.dumps(dict(kicks=[round(t, 4) for t in sorted(P.kicks)], snares=[round(t, 4) for t in sorted(P.snares)],
                                                              melody=[list(n) for n in P.lead_notes])), encoding="utf-8")
    if a.stems:
        for k, v in res["stems"].items():
            L.write_wav(out / "stems" / f"{name}_{k}.wav", v, "FLOAT")
    m = res["meta"]
    print(f"{name}: {m['duration']:.3f}s {m['bpm']:g} bpm {m['key']} {m['bars']} bars lufs {m['lufs']} tp {m['true_peak_db']} in {time.time() - t0:.0f}s")
    for s in m["sections"]:
        print(f"  {s['name']:<10} {s['kind']:<9} {s['start']:7.3f}-{s['end']:7.3f} bars {s['bars']:>2} lv {s['intensity']}")
    for e in m["events"]:
        print(f"  event {e['type']:<15} t={e['t']:.3f} " + " ".join(f"{k}={v}" for k, v in e.items() if k not in ("type", "t")))
    print(f"  grid beats {len(m['beats'])} downbeats {len(m['downbeats'])} last_bar_line {m['last_bar_line']} tail {m['tail']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
