#!/usr/bin/env python3
"""music_pick.py <episode-folder> [--track ID] [--seconds N]: the music bed of a Short or a long video from the vetted CC BY library
(~/hermes-run/music-lib, daily/FEEDBACK-1JAN.md: calm composed instrumentals, no drums, no generated loops).

Writes audio/music_lib.wav (the track, or tracks joined with 4 s crossfades when one is too short), audio/music_meta.json (licence, source, titles,
"percussion": false) and sets episode.json "music" (the quiet profile, >= 22 dB under the voice); keeps bpm / downbeat_offset (voice.snap uses them).
Prints the credit line the description needs. Then run analysis/sfx_mix.py as usual. Without --track it takes the track least used by the last
six episodes. Run with ~/hermes-run/venv-media/bin/python."""
import argparse, json, subprocess, sys, wave
from pathlib import Path

import numpy as np

HOME = Path(__file__).resolve().parent.parent
LIB = HOME / "music-lib"
KIT = HOME / "Hermes/Motion_as_kit"
SR, XFADE_S = 48000, 4.0


def catalog() -> dict:
    return json.loads((LIB / "catalog.json").read_text(encoding="utf-8"))


def credit(cat: dict, titles: list[str]) -> str:
    names = " and ".join(f'"{t}"' for t in titles)
    return f"Music: {names} by {cat['artist']} ({cat['site']}), {cat['license_name']}, {cat['license']} (excerpt, volume lowered)"


def least_used(cat: dict, episodes: Path, skip: Path) -> str:
    recent = sorted((d for d in episodes.glob("2*") if d != skip and (d / "episode.json").is_file()), key=lambda d: d.name)[-6:]
    used = []
    for d in recent:
        try:
            used.append((json.loads((d / "episode.json").read_text(encoding="utf-8")).get("music") or {}).get("track"))
        except (OSError, ValueError):
            pass
    ids = [t["id"] for t in cat["tracks"]]
    return min(ids, key=lambda i: (used.count(i), ids.index(i)))


def decode(track: dict) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(track.get("start_s", 0)), "-i", str(LIB / track["file"]), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def bed(cat: dict, first: str, seconds: float):
    """(samples, titles): the first track, then the others in catalogue order, crossfaded, until `seconds` are covered."""
    order = [t["id"] for t in cat["tracks"]]
    order = order[order.index(first):] + order[:order.index(first)]
    by_id = {t["id"]: t for t in cat["tracks"]}
    need, x, titles, k = int(seconds * SR), None, [], 0
    while x is None or len(x) < need:
        t = by_id[order[k % len(order)]]
        y = decode(t)
        if x is None:
            x = y
        else:
            n = min(int(XFADE_S * SR), len(x), len(y))
            ramp = np.linspace(0, 1, n, dtype=np.float32)[:, None]
            x = np.concatenate([x[:-n], x[-n:] * np.cos(ramp * np.pi / 2) + y[:n] * np.sin(ramp * np.pi / 2), y[n:]])
        if t["title"] not in titles:
            titles.append(t["title"])
        k += 1
    return x[:need], titles


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("episode")
    ap.add_argument("--track")
    ap.add_argument("--seconds", type=float)
    a = ap.parse_args(argv)
    ep = KIT / "episodes" / a.episode.strip("/").split("/")[-1]
    cfg = json.loads((ep / "episode.json").read_text(encoding="utf-8"))
    cat = catalog()
    first = a.track or least_used(cat, KIT / "episodes", ep)
    if first not in [t["id"] for t in cat["tracks"]]:
        sys.exit(f"music_pick: no track {first!r}: one of {', '.join(t['id'] for t in cat['tracks'])}")
    seconds = a.seconds or float(json.loads((ep / "data/audio.json").read_text(encoding="utf-8"))["duration"])
    x, titles = bed(cat, first, seconds)
    (ep / "audio").mkdir(exist_ok=True)
    out = ep / "audio/music_lib.wav"
    with wave.open(str(out), "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    line = credit(cat, titles)
    old = cfg.get("music") or {}
    meta = {"mood": "library", "percussion": False, "license": cat["license"], "source": f"{cat['artist']}, {cat['site']}: {', '.join(titles)}",
            "titles": titles, "credit": line, **{k: old[k] for k in ("bpm", "downbeat_offset") if k in old}}
    (ep / "audio/music_meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    fades = (0.1, 0.3) if ep.name.endswith("-short") else (0.4, 1.8)  # a Short loops: a long fade-out leaves a dead end
    cfg["music"] = {"track": first, **{k: old[k] for k in ("bpm", "downbeat_offset", "drop") if k in old}, "file": out.name, "db": -20, "quiet": True,
                    "fade_in": fades[0], "fade_out": fades[1]}
    (ep / "episode.json").write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{ep.name}: {seconds:.1f} s bed from {', '.join(titles)}")
    print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
