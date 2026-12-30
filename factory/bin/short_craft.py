"""short_craft.py: the SHORT CRAFT check of the daily factory (DAILY-ADDENDUM-trend-formats.md section 9, RUNBOOK section 17). A library: the entry point is
`lint_format.py <short-episode> [--craft-only] [--record]` (also run by final_gate.sh for every Short and by upload_piece.py before an upload).

What is MEASURED on out/final.mp4 (ffmpeg decodes a 48x84 grey copy at 10 frames per second; a FAIL of (a)-(c) means the Short is not uploaded):
  (a) hook     the picture MOVES inside the first 2 s: in at least half of the 0.3 s windows a typed headline, a counter or anything else changes >= 4 pixels (a still card changes none)
  (b) pace     a new visual at least every 3.5 s, start and end included: "a new visual" = >= 25 % of the picture changes (a pixel counts when its grey level moves by more than 10)
               within 0.3 s, i.e. a cut, a panel swap or a big wipe; a moving hand, a rolling counter or a caption changing word does NOT count. The longest stretch between two of them must be <= 3.5 s
  (c) no dead air  no silence over 0.4 s (silencedetect at -45 dB) anywhere in the mix, except, in a new-format Short, ONE of 0.7 s at most that ends just before the declared
               "result_at" (owner, reel 3: a short music drop before the result)
What is DECLARED in publish/format.json under "short_craft" (checked for shape and plausibility; recorded by the builder):
  "result_at": s  (optional) when the result appears; only needed for the one longer silence of (c)
  "hook":      {"kind": "typed_headline|moving_number|both", "at": <= 2.0, "text": "..."}                                              (a)
  "proof":     {"at": s, "licence": "Apache-2.0", "stars": "23k"}  (or "stars_na": "why there is no star count")                         (d)
  "intuition": {"at": s, "what": "one 3 s animation of the mechanism"}                                                                  (e)
  "captions":  {"keyword_pills": true}                                                                                                 (f)
  "cta":       {"kind": "question|comment_word", "text": "...", "word": "LOCAL"}  (a comment word needs publish/pinned_comment.txt naming it and an OWNER ACTION line)  (g)
  "measured":  written by `lint_format.py <short> --record`: cuts, longest gap, longest silence, hook motion, thresholds
Strict (FAIL) for every Short whose publish/format.json carries a short_craft block, whose run was claimed after RULES_SINCE or that belongs to a breaking-lane run; advisory (WARN) for the older runs that never opted in.
NEW FORMAT (daily/NEW-FORMAT.md, owner 29 Dec; new_format() below): Shorts for people who are not developers need no (d) licence/stars beat or (e) mechanism animation, and the CTA may also be
{"kind": "channel", "text": "the full list is on the channel"}.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path

NEW_FORMAT_RUN = "r20261229-2100"  # the owner's order of 29 Dec ~21:00 IST: runs started from then on,
NEW_FORMAT_DATE = "2026-12-30"     # episode folders dated from the next day, and every episode.json with "fmt": "long"
LONG_S, LONG_TITLE_MAX = (510.0, 660.0), 60  # the new video is 8.5-11 min; titles (Shorts too) under 60 characters
HOOK_WINDOW_S = 2.0
GAP_MAX_S = 3.5
SILENCE_MAX_S = 0.4
SILENCE_DROP_MAX_S = 0.7  # the one drop before the result (new format)
SILENCE_DB = -45
W, H, FPS = 48, 84, 10  # the picture is measured on a 48x84 grey copy at 10 frames per second
LAG = 3                 # frames (0.3 s) between the two pictures that are compared
DELTA = 10              # a pixel "changed" when its grey level moved by more than this (0-255)
CUT_FRACTION = 0.25     # a new visual = at least this share of the picture changed within one LAG
HOOK_PIXELS = 4         # a typed headline or a counter changes at least this many pixels within 0.3 s; a still card changes none
HOOK_MOTION_MIN = 0.5   # share of the 0.3 s windows of the first 2 s that must show such a change
RULES_SINCE = "2026-12-20T13:35:00+00:00"  # the owner's reel addendum (19:05 IST); older runs are advisory
KINDS = ("typed_headline", "moving_number", "both")
CTA_KINDS = ("question", "comment_word")
DM_PROMISE = re.compile(r"\b(dm|dms|d\.m\.|direct message|direct messages)\b", re.I)
PIN_LINE = re.compile(r"OWNER ACTION\S*?:.*\b(pin|pinned)\b", re.I)


def _run(cmd: list[str], timeout: int = 600) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)


def duration_of(video: Path) -> float | None:
    try:
        return float(_run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)], 60).stdout.strip())
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def gray_frames(video: Path) -> list[bytes]:
    """the picture as 48x84 grey frames, 10 per second (rawvideo from ffmpeg: one W*H byte block per frame)"""
    p = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(video), "-an", "-vf", f"fps={FPS},scale={W}:{H}:flags=area", "-pix_fmt", "gray", "-f", "rawvideo", "-"],
                       capture_output=True, timeout=600)
    data, n = p.stdout, W * H
    return [data[i * n:(i + 1) * n] for i in range(len(data) // n)]


def silences(video: Path, total: float) -> list[tuple[float, float]]:
    """[(start, duration)] of every silence of SILENCE_MAX_S or more in the audio"""
    p = _run(["ffmpeg", "-v", "info", "-nostdin", "-i", str(video), "-vn", "-af", f"silencedetect=noise={SILENCE_DB}dB:d={SILENCE_MAX_S}", "-f", "null", "-"])
    out, start = [], None
    for line in p.stderr.splitlines():
        m = re.search(r"silence_start: ([0-9.eE+-]+)", line)
        if m:
            start = max(0.0, float(m.group(1)))
            continue
        m = re.search(r"silence_end: ([0-9.eE+-]+) \| silence_duration: ([0-9.eE+-]+)", line)
        if m and start is not None:
            out.append((start, float(m.group(2))))
            start = None
    if start is not None:  # the file ends inside a silence
        out.append((start, max(0.0, total - start)))
    return out


def changed(a: bytes, b: bytes) -> int:
    return sum(1 for x, y in zip(a, b) if abs(x - y) > DELTA)


def analyse(frames: list[bytes], total: float, quiet: list[tuple[float, float]]) -> dict:
    """the numbers behind (a), (b) and (c); pure, so the tests can feed it synthetic frames"""
    series = [((i + LAG / 2) / FPS, changed(frames[i], frames[i + LAG])) for i in range(len(frames) - LAG)]  # (window centre, changed pixels)
    events: list[list[float]] = []  # [first, last] window centre of every run of "a quarter of the picture changed"
    for t, c in series:
        if c >= CUT_FRACTION * W * H:
            if events and t - events[-1][1] <= 1.5 / FPS:
                events[-1][1] = t
            else:
                events.append([t, t])
    gaps, prev = [], 0.0
    for first, last in events:
        gaps.append((first - prev, prev, first))
        prev = last
    gaps.append((total - prev, prev, total))
    worst = max(gaps)
    head = [c for t, c in series if t <= HOOK_WINDOW_S]
    motion = sum(1 for c in head if c >= HOOK_PIXELS) / len(head) if head else 0.0
    return {"duration_s": round(total, 2), "cuts": len(events), "cut_times": [round((a + b) / 2, 2) for a, b in events], "max_gap_s": round(worst[0], 2),
            "longest_gap": [round(worst[1], 2), round(worst[2], 2)], "hook_motion": round(motion, 2), "max_silence_s": round(max((d for _, d in quiet), default=0.0), 2),
            "silences": [[round(a, 2), round(d, 2)] for a, d in quiet],
            "thresholds": {"gap_max_s": GAP_MAX_S, "cut_fraction": CUT_FRACTION, "delta": DELTA, "silence_max_s": SILENCE_MAX_S, "silence_db": SILENCE_DB, "hook_motion_min": HOOK_MOTION_MIN}}


def measure(video: Path) -> dict | None:
    total = duration_of(video)
    if total is None:
        return None
    try:
        frames = gray_frames(video)
        return analyse(frames, total, silences(video, total)) if frames else None
    except (OSError, subprocess.SubprocessError):
        return None


def num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def result_drop(silences: list, craft: dict | None, new: bool):
    """the one silence a new-format Short may have over SILENCE_MAX_S: SILENCE_DROP_MAX_S at most, ending just before the declared result_at"""
    at = (craft or {}).get("result_at")
    if not new or not num(at):
        return None
    return next((x for x in silences if x[1] <= SILENCE_DROP_MAX_S and at - 1.0 <= x[0] + x[1] <= at + 0.2), None)


def new_format(ep: Path, run: str | None = None) -> bool:
    """is this piece made under daily/NEW-FORMAT.md? (episode.json "fmt": "long", a folder dated NEW_FORMAT_DATE or later, or a run started after the order)"""
    try:
        if json.loads((ep / "episode.json").read_text(encoding="utf-8")).get("fmt") == "long":
            return True
    except (OSError, ValueError, AttributeError):
        pass
    if re.match(r"\d{4}-\d{2}-\d{2}", ep.name) and ep.name[:10] >= NEW_FORMAT_DATE:
        return True
    run = run or os.environ.get("PAIR_RUNID") or ""
    return bool(re.match(r"r\d{8}-\d{4}", run)) and run >= NEW_FORMAT_RUN


def check_proof_and_intuition(r, ep: Path, craft: dict, total: float | None, bad) -> None:
    """(d) and (e): the developer-tool Short's licence/stars beat and its mechanism animation"""
    proof = craft.get("proof")
    if not isinstance(proof, dict) or not num(proof.get("at")) or not str(proof.get("licence") or "").strip():
        bad("short_craft (d) proof beat", 'record {"at": s, "licence": "...", "stars": "..."}: one beat that shows the licence and the stars')
    elif not str(proof.get("stars") or "").strip() and not str(proof.get("stars_na") or "").strip():
        bad("short_craft (d) proof beat", 'stars is empty: show the star count, or say why there is none in "stars_na"')
    elif total and proof["at"] > total:
        bad("short_craft (d) proof beat", f"at={proof['at']} s is after the end ({total} s)")
    else:
        r.ok("short_craft (d) proof beat", f"licence {proof['licence']}, stars {proof.get('stars') or proof.get('stars_na')} at {proof['at']} s")
        tokens = re.findall(r"[A-Za-z]{3,}", str(proof["licence"]))[:1]
        sources = [f for f in list((ep / "scenes").glob("**/*.ts")) + list(ep.glob("*.ts"))]
        if tokens and sources and not any(re.search(re.escape(tokens[0]), f.read_text(encoding="utf-8", errors="replace"), re.I) for f in sources):
            r.warn("short_craft (d) proof beat", f'no scene source mentions "{tokens[0]}": is the licence really on screen?')

    inu = craft.get("intuition")
    if not isinstance(inu, dict) or not num(inu.get("at")) or len(str(inu.get("what") or "").strip()) < 8:
        bad("short_craft (e) intuition animation", 'record {"at": s, "what": "<the mechanism in one sentence>"}: one 3 s animation that shows the idea')
    elif total and inu["at"] > total:
        bad("short_craft (e) intuition animation", f"at={inu['at']} s is after the end ({total} s)")
    else:
        r.ok("short_craft (e) intuition animation", f"at {inu['at']} s: {str(inu['what'])[:60]}")


def check(r, ep: Path, craft: dict | None, measured: dict | None, strict: bool, run: str | None = None, desc: str = "", spoken: str = "") -> None:
    """report (a)-(g) on r (ok / warn / fail); `strict` = a failed check is a FAIL, else a WARN (a run that predates the rule)"""
    bad = r.fail if strict else r.warn
    tag = "" if strict else " [advisory: this run predates the Short-craft rule]"
    total = (measured or {}).get("duration_s")

    # measured: (a) motion, (b) pace, (c) silence
    if measured is None:
        r.warn("short_craft measured", "out/final.mp4 is missing or unreadable: (a)-(c) were not measured")
    else:
        m = measured
        if m["hook_motion"] >= HOOK_MOTION_MIN:
            r.ok("short_craft (a) hook motion", f"{m['hook_motion']:.0%} of the 0.3 s windows in the first {HOOK_WINDOW_S:g} s show a change")
        else:
            bad("short_craft (a) hook motion", f"only {m['hook_motion']:.0%} of the 0.3 s windows in the first {HOOK_WINDOW_S:g} s show a change (< {HOOK_MOTION_MIN:.0%}): open with a typed headline or a moving number, not a still card" + tag)
        if m["max_gap_s"] <= GAP_MAX_S:
            r.ok("short_craft (b) pace", f"{m['cuts']} cuts in {m['duration_s']} s, longest stretch without a new visual {m['max_gap_s']} s")
        else:
            a, b = m["longest_gap"]
            bad("short_craft (b) pace", f"{m['max_gap_s']} s without a new visual ({a}-{b} s, limit {GAP_MAX_S} s; {m['cuts']} cuts in {m['duration_s']} s): add a visual change in that stretch" + tag)
        drop = result_drop(m["silences"], craft, new_format(ep, run))
        rest = [x for x in m["silences"] if x is not drop]
        longest = max((d for _, d in rest), default=0.0) if drop else m["max_silence_s"]
        if longest <= SILENCE_MAX_S:
            r.ok("short_craft (c) no dead air", f"longest silence {longest} s" + (f", and a drop of {drop[1]} s before the result" if drop else ""))
        else:
            worst = max(rest, key=lambda x: x[1])
            bad("short_craft (c) no dead air", f"a silence of {longest} s at {worst[0]} s (limit {SILENCE_MAX_S} s, {SILENCE_DB} dB): let the music bed, room tone or the voice carry through it (never extra effects: RUNBOOK section 18, S6)" + tag)

    if craft is None:
        if strict:
            r.fail("short_craft", 'publish/format.json has no "short_craft" block: record (a), (d)-(g) there (RUNBOOK section 17)')
        return

    hook = craft.get("hook")
    if not isinstance(hook, dict):
        bad("short_craft (a) hook", 'missing: record {"kind": "typed_headline|moving_number|both", "at": <= 2.0, "text": "..."}')
    elif hook.get("kind") not in KINDS:
        bad("short_craft (a) hook", f"kind must be one of {', '.join(KINDS)} (got {hook.get('kind')!r})")
    elif not num(hook.get("at")) or not 0 <= hook["at"] <= HOOK_WINDOW_S:
        bad("short_craft (a) hook", f"the typed headline or moving number must start within {HOOK_WINDOW_S:g} s (at={hook.get('at')!r})")
    elif not str(hook.get("text") or "").strip():
        bad("short_craft (a) hook", "text is empty: say what is typed or which number moves")
    else:
        r.ok("short_craft (a) hook", f"{hook['kind']} at {hook['at']} s: {str(hook['text'])[:60]}")

    new = new_format(ep, run)
    if new:
        r.ok("short_craft (d)/(e)", "no licence/stars beat or mechanism animation needed (daily/NEW-FORMAT.md)")
    else:
        check_proof_and_intuition(r, ep, craft, total, bad)

    caps = craft.get("captions")
    if isinstance(caps, dict) and caps.get("keyword_pills") is True:
        r.ok("short_craft (f) captions", "word-by-word captions with the keyword on a pill")
    else:
        bad("short_craft (f) captions", 'record {"keyword_pills": true}: big word-by-word captions (1-3 words) with the keyword of each chunk on a coloured pill')

    cta = craft.get("cta")
    kinds = CTA_KINDS + (("channel",) if new else ())
    if not isinstance(cta, dict) or cta.get("kind") not in kinds or not str(cta.get("text") or "").strip():
        bad("short_craft (g) CTA", f'record {{"kind": "{"|".join(kinds)}", "text": "..."}}: end with a question, or a one-word comment prompt')
    elif cta["kind"] == "comment_word":
        word = str(cta.get("word") or "").strip()
        pinned = ep / "publish" / "pinned_comment.txt"
        problems = []
        if not word or not re.search(re.escape(word), str(cta["text"]), re.I):
            problems.append('"word" must be the one word and appear in the CTA text')
        if not pinned.is_file() or not pinned.read_text(encoding="utf-8", errors="replace").strip():
            problems.append("publish/pinned_comment.txt is missing or empty (a comment prompt needs the pinned comment prepared)")
        elif word and not re.search(re.escape(word), pinned.read_text(encoding="utf-8", errors="replace"), re.I):
            problems.append("publish/pinned_comment.txt does not mention the word")
        if run:
            log = daily_dir() / "runs" / run / "LOG.md"
            try:
                if log.is_file() and not PIN_LINE.search(log.read_text(encoding="utf-8", errors="replace")):
                    problems.append('no "OWNER ACTION: pin the comment ..." line in the run log (the supervisor lists it in OWNER-TODO.md)')
            except OSError:
                pass
        if problems:
            bad("short_craft (g) CTA", "; ".join(problems))
        else:
            r.ok("short_craft (g) CTA", f"comment prompt {word}")
    else:
        r.ok("short_craft (g) CTA", f"{cta['kind']}: {str(cta['text'])[:60]}")
    promised = [src for src, text in (("the script", spoken), ("the description", desc), ("the CTA", str((cta or {}).get("text") or ""))) if DM_PROMISE.search(text or "")]
    if promised:
        bad("short_craft (g) CTA", f"never promise a DM or a link we do not deliver: found in {', '.join(promised)}")


def daily_dir() -> Path:
    return Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run")) / "daily"
