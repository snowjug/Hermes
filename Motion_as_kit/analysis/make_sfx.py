"""An original sound-effect library, synthesised with numpy/scipy (no samples, no downloads, so no licence or Content ID question), for
episodes whose own library (audio/sfx/, a gitignored part of the Motion as Code starter kit) is not available. Version 2: 82 named
sounds in 23 groups; the sound designs live in analysis/synth_sfx.py (one-line description for each; table below).

Writes audio/sfx/<name>_<n>.mp3 (mono, 48 kHz, 192 kbps; 2-3 alternate takes): the names and the "alternate takes" convention that
analysis/sfx_mix.py expects, and analysis/sfx_catalog.json (category, placement mode, recommended gain, durations per sound).
Every sound is seeded: a re-run gives the same files. The ten sounds of the first version keep their seeds and their code.

Conventions
  * every take: mono, 48 kHz, DC removed, peak-normalised to -1 dBFS before the MP3 encode (sfx_mix.py normalises again after decoding),
    a sub-millisecond fade-in on the new sounds and a 4-12 ms fade-out at the end (none on loops), so nothing clicks;
  * "gain_db" in the catalogue is the cue gain to start from (the `db` argument of cue() in sfx_cues.py), relative to a take at -1 dBFS
    peak. It is computed from the measured take and a per-group target in the pre-master bus: sounds shorter than 0.36 s (and sparse
    clicks, rolls, clatter) get a peak target, sustained sounds a momentary-loudness target; the first ten sounds keep the levels the
    Fast Anything cue sheet found by ear (its TRIM table is already folded in);
  * placement mode (the `mode` argument of cue()): "onset" the main transient lands on the cue time; "peak" the loudest point
    (whooshes); "end" the last sample (risers, reverse sounds: the cue time is the reveal); "raw" the file starts on the cue time
    (beds, rolls, falls; beds are tiled by sfx_mix.bed()). sfx_mix.py only knows modes for the names of the first library: for the
    new names pass mode= explicitly or load the catalogue (analysis/SOUND.md shows two lines that do it).

The sounds (name, placement mode, gain_db to start from, what it is; `--list` prints the same from the catalogue)
  whoosh      whoosh_soft       peak   -22    soft airy pass-by, 0.75 s, peak in the middle (cuts and slides)
              whoosh_fast       peak   -18    fast bright whip, 0.42 s (hard cuts, whip pans)
              whoosh_long       peak   -22.5  long cinematic pass-by that rises and falls, 1.6 s (big camera moves)
              whoosh_reverse    end    -19.5  reverse whoosh: swells and stops on its end, 0.9 s (into a reveal)
              whoosh_doppler    peak   -22    pass-by with a falling pitch, 1.2 s (something flies past)
              whoosh_sub        peak   -20    low rumbling whoosh with a sub swell, 0.9 s (heavy objects)
  riser       rise_short        end    -20.5  0.6 s tone-and-noise riser, ends at its loudest (quick builds into a stamp)
              rise_mid          end    -22.5  1.5 s tone-and-noise riser (a reveal)
              rise_long         end    -22.5  3 s tone-and-noise riser (a section build)
              rise_noise        end    -21    2 s noise-only riser with an accelerating flutter
              rise_tone         end    -24.5  1.5 s tone-only riser: stacked glides with vibrato
              riser             end    -22.5  2 s tone-and-noise riser (name used by the original library)
              reverse_suck      end    -20    reverse cymbal and sub that suck into a hit, 0.9 s (name used by the original library)
  downlifter  downlifter_short  raw    -23    0.8 s falling noise and tone, starts on the cue (after an impact)
              downlifter_long   raw    -24.5  2.5 s falling sweep that fades out (the exhale after a drop)
  impact      impact_small      onset  -15    small thump with a snap, 0.5 s (a chip landing)
              impact_medium     onset  -17    medium thump with a noise burst and a short room, 0.9 s
              impact_large      onset  -11.5  large cinematic impact: boom, noise burst, ring and a long tail, 1.8 s
              sub_drop          onset  -22.5  pure sub drop: a sine falling from 110 to 28 Hz, 1.4 s
              boom_hit          onset  -12    cinematic boom with a rumble tail, 2.4 s (chapter title, big reveal)
  hit         stamp             onset  -16    rubber stamp: thump, paper slap and a ring, 0.8 s (VERIFIED, PATCH LOCKED)
              heavy_stamp       onset  -15    heavy stamp: deep thump, paper slap and a knock, 0.9 s
              paper_slap        onset  -21    flat paper slap on a desk, 0.25 s (a page, a card, a photo landing)
              thump             onset  -14.5  soft low thump, 0.4 s (an object set down)
  ui          ui_blip           onset  -20    short sine blip with a second harmonic, 0.16 s (a chip lighting up)
              ui_tick           onset  -25    tiny click with a 2.3 kHz ping, 0.06 s (counters, list rows)
              mouse_click       onset  -19    mouse button down and up, 0.14 s
              ui_click          onset  -26    crisp interface click, 0.04 s
              ui_toggle_on      onset  -26    switch flipped on: two clicks, the second higher, 0.14 s
              ui_toggle_off     onset  -26    switch flipped off: two clicks, the second lower, 0.14 s
              ui_ping           onset  -22    clean notification ping with a bell tail, 0.9 s
              ui_chime          onset  -20    three rising bell notes, 1.1 s (all done)
              confirm_chime     onset  -17    two-note bell chime, 1.2 s (done, confirmed, subscribe)
              ui_confirm        onset  -18.5  two-tone 'got it' blip, rising, 0.5 s
              success_ding      onset  -20.5  single bright success bell, 1 s
              ui_error          onset  -22.5  low double buzz, falling, 0.45 s (a failed check)
              ui_pop            onset  -22    soft pop, a falling sine with a tiny click, 0.12 s
              ui_bubble         onset  -23    bubble blooping upward, 0.3 s
              ui_swipe          peak   -26    short soft swipe, 0.3 s (a card or panel sliding)
  keyboard    key_click         onset  -26    single keyboard key strike, 0.09 s
              key_mech          onset  -26    mechanical key: click, thock and the release click, 0.12 s
              key_burst         raw    -26    a burst of typing, 9 uneven key strikes over 1 s
              key_enter         onset  -26    big key (enter or space): deep thock with a spring ring, 0.2 s
  counter     ticker_tick       onset  -25    mechanical counter tick, 0.05 s (a number rolling over)
              count_roll        raw    -25    an odometer roll: ticks that speed up and slow down, 1.2 s
  clock       stopwatch_tick    onset  -27    tiny metallic stopwatch tick, 0.05 s
              stopwatch_click   onset  -23    stopwatch button: thunk down and click up, 0.14 s
              tick_tock         raw    -27    one clock tick and tock, 1 s (second hand)
  scan        scan_sweep        raw    -25    rising scanner sweep with a whistle, 1.7 s (flame graph, a scan bar)
              sonar_ping        onset  -22.5  sonar ping with a long watery tail, 2.2 s
              radar_blip        onset  -25    short radar blip with a faint echo, 0.3 s
              data_stream       raw    -25    a stream of tiny digital blips, 1.5 s (data moving)
  power       power_up          raw    -21.5  power-up: a rising saw glide that ends in a bright blip, 1 s
              power_down        raw    -22    power-down: a falling glide that closes its filter, 1.2 s
  glitch      glitch_stutter    raw    -20.5  a bit-crushed sliver repeated in shrinking slices, 0.5 s
              glitch_burst      raw    -23    a gated burst of crushed digital noise, 0.3 s
  tape        tape_stop         raw    -24    tape stop: pitch and speed fall to nothing, 1 s
              tape_rewind       raw    -24    tape rewind whirr: a sliding tone with flutter, 1.3 s (name used by the original library)
  camera      camera_shutter    onset  -19    camera shutter: open and close, 0.25 s
  paper       paper_rip         raw    -23    paper tearing, 0.8 s
              paper_flip        peak   -20.5  a page flipped over: swish and a soft flap, 0.45 s
              paper_slide       onset  -23    paper sliding over paper, 0.6 s (name used by the original library)
              paper_crumple     raw    -23    a sheet crumpled in a hand: random crackles, 0.9 s
  card        card_flip         onset  -25    a playing card flipped over: snap and rustle, 0.25 s
              card_deal         peak   -25    a card slid across a table and set down, 0.3 s
              card_shuffle      raw    -25    riffle shuffle: a cascade of flicks, 1.2 s
  arcade      coin_pickup       onset  -22.5  coin: two bright pulse notes, B5 then E6, 0.5 s
              pickup            onset  -17    item pickup: three quick rising notes, 0.35 s
              level_up          onset  -20    level up: a six-note arpeggio with a held top note, 1.1 s
  splitflap   splitflap_flap    onset  -31    a single split-flap card dropping, 0.05 s
              splitflap_short   raw    -30    split-flap clatter, 0.5 s: a dozen flaps that speed up and settle
              splitflap_long    raw    -30    split-flap board changing, 1.35 s: two overlapping rows of flaps and a final clack at 1.12 s
  body        heartbeat         raw    -23    heartbeat: two lub-dubs, 1.5 s (tension, something alive)
              rumble            raw    -21    low rumble bed with slow swells, 3 s (engines, something huge)
  zap         laser_zap         onset  -18    laser zap: a saw falling from 4 kHz to 250 Hz, 0.35 s
              zap_short         onset  -23    short electric zap, 0.15 s
  bed         vinyl_crackle     raw    -32.5  vinyl crackle bed: hiss, pops and rumble; loops seamlessly, 6 s
              room_tone         raw    -40    room tone bed: soft broadband air with a faint hum; loops seamlessly, 6 s
  other       spark_sizzle      raw    -25    frying-pan sizzle of tiny sparks, 1.6 s (name used by the original library)
              spark_zip         raw    -22.5  a fast rising zip with crackle, 0.5 s (name used by the original library)
              projector_run     raw    -27    film projector running at 24 frames a second, 3 s; loops (name used by the original library)
              falling_pieces    onset  -27    small pieces falling and bouncing, 1.4 s (a pile of tiles)

    python analysis/make_sfx.py [--only whoosh_long,heavy_stamp] [--list] [--audition NAME] [--catalog] [--out DIR]
    python analysis/make_sfx.py --audition heavy_stamp      # numbers instead of listening: levels, bands, onsets, where sfx_mix puts it
"""
import argparse, json, sys, time, zlib
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth_lib as L  # noqa: E402
from synth_lib import SR  # noqa: E402
import synth_sfx  # noqa: E402
import synth_sfx_kits  # noqa: E402,F401  (batch 2: the sound-of-the-world kits register their sounds in synth_sfx.REG)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio" / "sfx"
CATALOG = Path(__file__).resolve().parent / "sfx_catalog.json"
REG = synth_sfx.REG
PEAK = 10 ** (-1 / 20)

MODES = {
    "onset": "the main transient (first sample above half the peak, less 8 ms) lands on the cue time",
    "peak": "the loudest point (20 ms smoothed envelope) lands on the cue time",
    "end": "the last sample lands on the cue time (risers, reverse sounds)",
    "raw": "the file starts on the cue time (beds, rolls, falls); beds loop with sfx_mix.bed()",
}

# (peak dBFS, momentary LUFS) a typical cue should reach in the pre-master bus; peak for short or sparse sounds, momentary for sustained ones
TARGETS = {
    "whoosh": (-24, -30), "riser": (-26, -31), "downlifter": (-26, -33), "impact": (-18, -25), "hit": (-20, -27), "ui": (-27, -27), "keyboard": (-27, -34),
    "counter": (-26, -33), "clock": (-28, -33), "body": (-24, -30), "scan": (-26, -29), "power": (-26, -28), "glitch": (-24, -29), "tape": (-26, -29),
    "camera": (-21, -28), "paper": (-24, -32), "card": (-26, -32), "arcade": (-24, -26), "splitflap": (-31, -30), "zap": (-24, -29), "bed": (-45, -50),
    "electric": (-26, -32), "mechanical": (-28, -33),
}
NAME_PEAK = {"ui_pop": -23, "ui_bubble": -24, "stopwatch_click": -24, "splitflap_flap": -32, "camera_shutter": -20, "paper_slap": -22, "heavy_stamp": -20,
             "hull_knock": -19, "thunk_stamp": -19, "vcr_clunk": -19, "block_break": -20, "bubble_burst": -24, "lens_clink": -24, "voxel_stack": -24}
NAME_M = {"impact_large": -22, "boom_hit": -22, "sub_drop": -25, "heavy_stamp": -24, "sonar_ping": -27, "success_ding": -25, "ui_chime": -25, "level_up": -26,
          "impact_medium": -24, "heartbeat": -28}
PEAKY = {"key_burst", "count_roll", "splitflap_short", "splitflap_long", "card_shuffle", "tick_tock", "falling_pieces", "paper_crumple", "heartbeat",
         "data_stream", "spark_sizzle", "projector_run", "flap_row", "flap_cascade", "paper_fold", "foil_crinkle", "paper_rustle", "hull_knock", "thunk_stamp", "vcr_clunk",
         "block_break", "bubble_burst", "lens_clink", "voxel_stack"}


def seed_of(name: str, k: int) -> int:
    if name in synth_sfx.LEGACY:
        return synth_sfx.LEGACY[name] + k
    return (zlib.crc32(name.encode()) % 90000) * 10 + k


def render_take(name: str, k: int) -> np.ndarray:
    """One take as a float64 mono array, peak-normalised and faded; identical on every run."""
    meta = REG[name]
    rng = np.random.default_rng(seed_of(name, k))
    x = synth_sfx.mono(np.asarray(meta["fn"](rng, k), dtype=np.float64))
    if not np.isfinite(x).all():
        raise RuntimeError(f"{name} take {k}: NaN or inf")
    x = x - x.mean()
    legacy = name in synth_sfx.LEGACY
    x = x / (np.abs(x).max() + 1e-9) * (0.89 if legacy else PEAK)
    if not meta["loop"]:
        if not legacy:
            f_in = L.ns(0.0004)
            x[:f_in] *= np.linspace(0, 1, f_in, endpoint=False)
        f = int(0.004 * SR) if (legacy or meta["mode"] == "end") else int(0.012 * SR)
        x[-f:] *= np.linspace(1, 0, f)
    return x


# ------------------------------------------------------------------ the placement points sfx_mix.py computes (same code)
def onset_point(x):
    a = np.abs(x)
    idx = np.where(a > 0.5 * a.max())[0]
    return max(0, int(idx[0]) - int(0.008 * SR)) if len(idx) else 0


def peak_point(x):
    env = np.convolve(np.abs(x), np.ones(int(0.02 * SR)) / (0.02 * SR), mode="same")
    return int(np.argmax(env))


def placement(x, mode):
    """Samples from the start of the file to the point that sfx_mix aligns with the cue time."""
    return {"onset": onset_point, "peak": peak_point, "end": lambda v: len(v), "raw": lambda v: 0}[mode](x)


def measure(x: np.ndarray, mode: str) -> dict:
    """Numbers for one decoded take. Loudness is measured as sfx_mix.py will hear it: after normalising the take to -1 dBFS peak
    (the MP3 encode smears very short clicks, so the decoded peak can be a few dB lower)."""
    from synth_report import band_energy
    pk = float(np.abs(x).max()) + 1e-12
    xn = x / pk * PEAK
    xs = np.stack([xn, xn])
    b = band_energy(xs)
    return dict(duration=round(len(x) / SR, 3), peak_db=round(L.todb(pk), 2), rms_db=round(L.todb(float(np.sqrt((xn ** 2).mean()))), 1),
                lufs_m=round(L.momentary_max(xs), 1), placement_ms=round(placement(x, mode) / SR * 1000, 1), centroid_hz=int(b["_centroid_hz"]),
                low=round(b["low 60-250"] + b["sub<60"], 2), mid=round(b["mid 250-4k"], 2), high=round(b["high 4k-16k"], 2),
                first_sample=round(float(abs(xn[0])), 5), last_sample=round(float(abs(xn[-1])), 5))


def gain_for(name: str, takes: list) -> float:
    """Recommended cue gain (dB) for a take at -1 dBFS peak; the first ten sounds keep their hand-tuned levels."""
    if name in synth_sfx.LEGACY:
        return float(REG[name]["gain"])
    peak_t, m_t = TARGETS[REG[name]["cat"]]
    dur = float(np.mean([t["duration"] for t in takes]))
    if dur < 0.36 or name in PEAKY:
        g = NAME_PEAK.get(name, peak_t) + 1.0
    else:
        g = NAME_M.get(name, m_t) - float(np.mean([t["lufs_m"] for t in takes]))
    return float(np.clip(round(g * 2) / 2, -50, -8))


def finish(name: str, takes: list) -> dict:
    g = gain_for(name, takes)
    for t in takes:
        t["mix_lufs_m"] = round(t["lufs_m"] + g, 1)
        t["mix_peak_db"] = round(-1.0 + g, 1)
    return dict(gain_db=g, takes=takes)


def check_names() -> None:
    """sfx_mix.py finds the takes of a sound with glob('<name>_*.mp3'): no name may be the start of another (stamp / stamp_heavy)."""
    for a in REG:
        for b in REG:
            if a != b and b.startswith(a + "_"):
                raise SystemExit(f"{b!r} would be loaded as a take of {a!r} by sfx_mix.py (glob '{a}_*.mp3'): rename one of them")


def generate(names, out_dir: Path, verbose=True, refresh_legacy=False) -> dict:
    check_names()
    out_dir.mkdir(parents=True, exist_ok=True)
    info = {}
    for name in names:
        meta = REG[name]
        takes = []
        files = [out_dir / f"{name}_{k + 1}.mp3" for k in range(meta["takes"])]
        if name in synth_sfx.LEGACY and not refresh_legacy and all(f.exists() for f in files):
            # the first library's files are left alone (same code and seeds; other episodes were mixed with them)
            info[name] = finish(name, [measure(L.read_audio(f, mono=True).astype(np.float64), meta["mode"]) for f in files])
            if verbose:
                print(f"{name:<17} kept the existing files (--refresh-legacy re-encodes them)", flush=True)
            continue
        for k in range(meta["takes"]):
            x = render_take(name, k)
            f = files[k]
            for _ in range(2):  # dense noise can overshoot in the MP3 codec: if the decoded take is above -0.3 dBFS, encode it a little lower
                L.encode_mp3(x, f, 192)
                dec = L.read_audio(f, mono=True).astype(np.float64)
                pk = float(np.abs(dec).max())
                if pk <= 10 ** (-0.3 / 20):
                    break
                x = x * 10 ** ((-0.5 - L.todb(pk)) / 20)
            takes.append(measure(dec, meta["mode"]))
        info[name] = finish(name, takes)
        if verbose:
            i = info[name]
            t0 = i["takes"][0]
            durs = "/".join("%.2f" % t["duration"] for t in i["takes"])
            print(f"{name:<17} {meta['cat']:<10} {meta['mode']:<5} x{len(i['takes'])} {durs:<14} peak {t0['peak_db']:5.1f} M {t0['lufs_m']:6.1f} -> gain {i['gain_db']:5.1f} dB "
                  f"(mix peak {t0['mix_peak_db']:6.1f} dBFS, M {t0['mix_lufs_m']:6.1f} LUFS) place {t0['placement_ms']:6.1f} ms", flush=True)
    return info


def write_catalog(info: dict) -> None:
    sounds = {}
    for name, meta in REG.items():
        i = info.get(name)
        if not i:
            continue
        tk = i["takes"]
        sounds[name] = dict(category=meta["cat"], description=meta["desc"], mode=meta["mode"], gain_db=i["gain_db"], takes=len(tk), loop=meta["loop"],
                            durations=[t["duration"] for t in tk], peak_db=[t["peak_db"] for t in tk], lufs_m=[t["lufs_m"] for t in tk],
                            mix_peak_db=[t["mix_peak_db"] for t in tk], mix_lufs_m=[t["mix_lufs_m"] for t in tk], placement_ms=[t["placement_ms"] for t in tk],
                            centroid_hz=[t["centroid_hz"] for t in tk])
    cats = {}
    for n, s in sounds.items():
        cats.setdefault(s["category"], []).append(n)
    doc = dict(version=3, sample_rate=SR, format="mono mp3 192 kbps", convention="each take peak-normalised to -1 dBFS before the encode; gain_db is the cue "
               "gain to start from, relative to a take at -1 dBFS peak (sfx_mix.py normalises takes to -1 dBFS after decoding); mode is the placement mode "
               "(onset | peak | end | raw) as sfx_mix.py understands it", modes=MODES, categories=cats, sounds=sounds,
               kits={k: dict(look=v["look"], sounds=[n for n in v["sounds"] if n in sounds]) for k, v in synth_sfx_kits.KITS.items()})
    try:  # the roles (RUNBOOK section 18, analysis/sfx_sparse.py) are written by hand: a rebuild keeps them
        old = json.loads(CATALOG.read_text(encoding="utf-8"))
        for k in ("roles", "role_by_category", "role_overrides"):
            if k in old:
                doc[k] = old[k]
    except (OSError, ValueError):
        pass
    CATALOG.write_text(json.dumps(doc, indent=1), encoding="utf-8")


def info_from_library(names, lib: Path) -> dict:
    info = {}
    for n in names:
        fs = sorted(lib.glob(f"{n}_*.mp3"))
        if fs:
            info[n] = finish(n, [measure(L.read_audio(f, mono=True).astype(np.float64), REG[n]["mode"]) for f in fs])
    return info


def audition(name: str, lib: Path) -> int:
    """Numbers for every take of a sound (from the library if it is there, else rendered in memory): see synth_report for the columns."""
    import synth_report as R
    if name not in REG:
        print(f"unknown sound {name!r}; try --list")
        return 1
    meta = REG[name]
    fs = sorted(lib.glob(f"{name}_*.mp3"))
    srcs = [(f.name, L.read_audio(f, mono=True).astype(np.float64)) for f in fs] or [(f"{name}_{k + 1} (rendered in memory)", render_take(name, k)) for k in range(meta["takes"])]
    gain = gain_for(name, [measure(x, meta["mode"]) for _, x in srcs])
    print(f"{name}: {meta['desc']}\n  group {meta['cat']}; placement '{meta['mode']}' ({MODES[meta['mode']]}); recommended gain {gain:g} dB")
    for label, x in srcs:
        xs = np.stack([x, x])
        xn = x / (np.abs(x).max() + 1e-12) * PEAK  # what sfx_mix.py works with
        print(R.fmt(R.stats(xs, label)))
        ons = R.detect_onsets(x, 150, None, min_gap=0.012, rise_db=12.0, floor_db=-30.0)
        print(f"  placement  sfx_mix aligns {placement(x, meta['mode']) / SR * 1000:.1f} ms into the file (mode '{meta['mode']}'); loudest point {peak_point(x) / SR * 1000:.0f} ms; "
              f"main transient {onset_point(x) / SR * 1000:.0f} ms")
        print(f"  in the mix at {gain:g} dB (take normalised to -1 dBFS): peak {-1.0 + gain:.1f} dBFS, momentary max {L.momentary_max(np.stack([xn, xn])) + gain:.1f} LUFS; "
              f"onsets ({len(ons)}) at ms: " + ", ".join(f"{o * 1000:.0f}" for o in ons[:14]))
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="original sound-effect library (see the docstring and analysis/SOUND.md)")
    ap.add_argument("--only", default="", help="comma-separated names to (re)generate")
    ap.add_argument("--list", action="store_true", help="print the catalogue")
    ap.add_argument("--audition", default=None, metavar="NAME", help="print numeric stats for every take of one sound")
    ap.add_argument("--catalog", action="store_true", help="rebuild sfx_catalog.json from the files already in the library")
    ap.add_argument("--out", default=None, help="write the mp3s here instead of audio/sfx (the catalogue is then not written)")
    ap.add_argument("--refresh-legacy", action="store_true", help="also re-encode the ten sounds of the first library (default: keep their files)")
    args = ap.parse_args()
    lib = Path(args.out) if args.out else OUT
    if args.list:
        cat = json.loads(CATALOG.read_text(encoding="utf-8"))["sounds"] if CATALOG.exists() else {}
        for c in dict.fromkeys(m["cat"] for m in REG.values()):
            print(f"[{c}]")
            for n, m in REG.items():
                if m["cat"] == c:
                    g = cat.get(n, {}).get("gain_db", m["gain"])
                    print(f"  {n:<17} {m['mode']:<5} {g:>6g} dB  {m['desc']}")
        return 0
    if args.audition:
        return audition(args.audition, lib)
    only = [s for s in args.only.split(",") if s]
    for s in only:
        if s not in REG:
            raise SystemExit(f"unknown sound {s!r}; try --list")
    names = only or list(REG)
    t0 = time.time()
    info = info_from_library(names, lib) if args.catalog else generate(names, lib, refresh_legacy=args.refresh_legacy)
    if not args.out:
        if only and CATALOG.exists():  # a partial run keeps the other entries
            for n, s in json.loads(CATALOG.read_text(encoding="utf-8"))["sounds"].items():
                if n not in info and n in REG:
                    info[n] = dict(gain_db=s["gain_db"], takes=[dict(duration=d, peak_db=p, lufs_m=m, mix_peak_db=mp, mix_lufs_m=mm, placement_ms=pl, centroid_hz=c)
                                                                for d, p, m, mp, mm, pl, c in zip(s["durations"], s["peak_db"], s["lufs_m"], s["mix_peak_db"], s["mix_lufs_m"], s["placement_ms"], s["centroid_hz"])])
        write_catalog(info)
    print(f"{len(names)} sounds, {sum(len(v['takes']) for v in info.values() if v)} takes in {time.time() - t0:.1f}s" + ("" if args.out else f"; catalogue: {CATALOG}"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
