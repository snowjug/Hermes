#!/usr/bin/env python3
"""lint_format.py <episode-folder> [--run RUNID] [--json FILE] [--craft-only] [--record]

The FORMAT gate of the daily factory (RUNBOOK sections 16 and 17, DAILY-ADDENDUM-trend-formats.md sections 5 and 9) for one finished piece, as PASS / FAIL / WARN lines plus a last JSON line.
<episode-folder> is a path, or an id under Motion_as_kit/episodes/. Exit 0 = no FAIL, 1 = at least one FAIL, 2 = no such folder.
--run RUNID (default: $PAIR_RUNID) also compares the format written in the piece with the format stored in the run's topic claim (the quota counts the claim).
--craft-only  for a Short: only the SHORT CRAFT check (a)-(g) of bin/short_craft.py, no metadata needed; final_gate.sh runs it right after the render. Every other episode: nothing to check.
--record      writes the measured values (cuts, longest gap, longest silence, hook motion) into publish/format.json under short_craft.measured.

publish/format.json (the builder writes it at stage `format`, into BOTH episodes of the pair):
  {"format": "transformation|race|walkthrough|other", "input": "...", "before": "recreated|measured|docs", "before_source": "...", "after_source": "...", "numbers_source": "...",
   "short_craft": {"hook": {...}, "proof": {...}, "intuition": {...}, "captions": {...}, "cta": {...}}}     (the Short's own block: short_craft.py header)
Checks
  every piece     the title does not start with "POV:" (FAIL); a format.json that is present parses and names a known format (FAIL);
                  a missing format.json is a WARN for the runs that predate the rule, a FAIL when the claim says "transformation" or the run was claimed after short_craft.RULES_SINCE;
                  the claim and the piece agree: claim "transformation" and piece something else, or the other way round = FAIL (fix with `topic_claim.py format`), other mismatches = WARN.
  every Short     short_craft (a)-(g): measured on out/final.mp4 (hook motion in 2 s, a new visual every 3.5 s, no silence over 0.4 s: FAIL) and declared in format.json (FAIL when the
                  block is missing or incomplete). Runs that predate the rule, are not breaking-lane runs and carry no short_craft block get the same lines as WARN (advisory).
  transformation  format.json has input, before (recreated | measured | docs), before_source and after_source (FAIL);
                  the description has a "Before/after:" line that says "same input", speaks of BEFORE and AFTER, says how BEFORE was made (illustration / recreated / constructed /
                  measured / default) and where AFTER comes from (docs / examples / gallery / README); before=recreated needs the word illustration or recreated, before=measured the word measured (FAIL);
                  WARN: a recreated BEFORE without an ILLUSTRATION tag in the scenes, a video title that is not "<pain>. This Free <thing> Fixes <it>"-shaped,
                  disparaging words, a duration outside 80-100 s (video) or 25-30 s (Short).
  race            format.json has numbers_source (FAIL); the description attributes the numbers to the project, e.g. "the project's own benchmark" (WARN).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import short_craft  # noqa: E402

KIT = Path.home() / "hermes-run" / "Hermes" / "Motion_as_kit"
TOPIC_CLAIM = Path(__file__).with_name("topic_claim.py")
FORMATS = ("transformation", "race", "walkthrough", "other")
BEFORE_KINDS = ("recreated", "measured", "docs")
DISCLOSURE = re.compile(r"(?im)^[ \t\u2022*-]*before\s*/\s*after\s*:(?P<body>.*?)(?:\n[ \t]*\n|\Z)", re.S)
SAME_INPUT = re.compile(r"\bsame\s+input\b", re.I)
BEFORE_MADE = re.compile(r"\b(illustrations?|recreated|recreation|constructed|measured|default)\b", re.I)
AFTER_FROM = re.compile(r"\b(docs?|documentation|examples?|gallery|readme|demos?)\b", re.I)
RECREATED = re.compile(r"\b(illustrations?|recreated|recreation)\b", re.I)
DISPARAGE = re.compile(r"\b(sucks?|garbage|trash|terrible|awful|useless|worst|stupid|crap|junk)\b", re.I)
ATTRIBUTED = re.compile(r"\b(project'?s|their|its|own|readme|docs|documentation|according to|reports?|says|published)\b", re.I)


class Report:
    def __init__(self) -> None:
        self.fails: list[str] = []
        self.warns: list[str] = []
        self.measured: dict | None = None  # what short_craft measured on a Short's final.mp4

    def ok(self, name: str, detail: str = "") -> None:
        print(f"PASS  {name}" + (f": {detail}" if detail else ""))

    def warn(self, name: str, detail: str) -> None:
        self.warns.append(f"{name}: {detail}")
        print(f"WARN  {name}: {detail}")

    def fail(self, name: str, detail: str) -> None:
        self.fails.append(f"{name}: {detail}")
        print(f"FAIL  {name}: {detail}")


def resolve(arg: str) -> Path | None:
    p = Path(arg).expanduser()
    if p.is_dir():
        return p.resolve()
    q = KIT / "episodes" / arg.strip("/").split("/")[-1]
    return q if q.is_dir() else None


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8")), None
    except FileNotFoundError:
        return None, "missing"
    except (ValueError, OSError) as e:
        return None, f"unreadable ({e})"


def claim_info(run: str) -> dict | None:
    """the live topic claim of this run (topic_claim.py honours DAILY_HOME): its format, lane and claim time; None when there is none"""
    try:
        p = subprocess.run([sys.executable, str(TOPIC_CLAIM), "list", "--json"], capture_output=True, text=True, timeout=30, env=os.environ)
        rows = json.loads(p.stdout or "[]")
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    for t in reversed(rows):
        if t.get("run") == run and not t.get("released"):
            return t
    return None


def claim_format(run: str) -> str | None:
    t = claim_info(run)
    return t.get("format") if t else None


def claimed_after_rule(claim_rec: dict | None) -> bool:
    """was the run claimed after the owner's Short-craft addendum (short_craft.RULES_SINCE)? Those runs have no excuse for a missing format.json"""
    try:
        return bool(claim_rec and claim_rec.get("ts") and datetime.fromisoformat(claim_rec["ts"].replace("Z", "+00:00")) >= datetime.fromisoformat(short_craft.RULES_SINCE))
    except ValueError:
        return False


def spoken_text(ep: Path) -> str:
    try:
        doc = json.loads((ep / "script.json").read_text(encoding="utf-8"))
        return " ".join(str(l.get("text", "")) if isinstance(l, dict) else str(l) for l in doc.get("lines", []))
    except (OSError, ValueError, AttributeError):
        return ""


def run_short_craft(r: Report, ep: Path, fm: dict, claim_rec: dict | None, run: str | None, desc: str) -> None:
    """(a)-(g) for a Short: FAIL for every piece whose publish/format.json carries a short_craft block, whose run was claimed after the rule or that is a breaking-lane run;
    WARN (advisory) for the older runs that never opted in"""
    craft = fm.get("short_craft") if isinstance(fm, dict) else None
    craft = craft if isinstance(craft, dict) else None
    breaking = bool(claim_rec and claim_rec.get("lane") == "breaking")
    strict = craft is not None or claimed_after_rule(claim_rec) or breaking
    final = ep / "out" / "final.mp4"
    r.measured = short_craft.measure(final) if final.is_file() else None
    if not strict:
        print("INFO  short_craft: advisory only, this run predates the Short-craft rule and has no short_craft block in publish/format.json")
    short_craft.check(r, ep, craft, r.measured, strict, run, desc, spoken_text(ep))


def record_measured(ep: Path, measured: dict | None) -> bool:
    """write the measured values into publish/format.json (short_craft.measured); False when there is nothing to record into"""
    path = ep / "publish" / "format.json"
    fm, _ = read_json(path)
    if not isinstance(fm, dict) or not measured:
        print("lint_format: nothing recorded (no publish/format.json yet, or nothing measured): write the format file first (RUNBOOK section 17)")
        return False
    final = ep / "out" / "final.mp4"
    stamp = {"checked_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "file": "out/final.mp4", "size_bytes": final.stat().st_size, **measured}
    craft = fm.get("short_craft")
    fm["short_craft"] = dict(craft if isinstance(craft, dict) else {}, measured=stamp)
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".format.")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(fm, f, indent=1, ensure_ascii=False)
    os.replace(tmp, path)
    print(f"lint_format: recorded short_craft.measured in {path}")
    return True


def craft_only(ep: Path, run: str | None) -> Report:
    r = Report()
    if not ep.name.endswith("-short"):
        r.ok("short_craft", "not a Short: nothing to check")
        return r
    fm, err = read_json(ep / "publish" / "format.json")
    if fm is None and err != "missing":
        r.fail("publish/format.json", err or "unreadable")
    fm = fm if isinstance(fm, dict) else {}
    meta, _ = read_json(ep / "publish" / "metadata.json")
    desc = str((meta or {}).get("description") or "") if isinstance(meta, dict) else ""
    run_short_craft(r, ep, fm, claim_info(run) if run else None, run, desc)
    return r


def duration(ep: Path) -> float | None:
    final = ep / "out" / "final.mp4"
    if not final.exists():
        return None
    try:
        p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(final)], capture_output=True, text=True, timeout=60)
        return float(p.stdout.strip())
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def has_illustration_tag(ep: Path) -> bool:
    files = list((ep / "scenes").glob("**/*.ts")) + list(ep.glob("*.ts"))
    for f in files:
        try:
            if re.search(r"illustration", f.read_text(encoding="utf-8", errors="replace"), re.I):
                return True
        except OSError:
            continue
    return False


def check_transformation(r: Report, ep: Path, fm: dict, title: str, desc: str, short: bool) -> None:
    for key in ("input", "before_source", "after_source"):
        v = fm.get(key)
        if isinstance(v, str) and len(v.strip()) >= 8:
            r.ok(f"format.json {key}")
        else:
            r.fail(f"format.json {key}", "missing or too short: say what the one input is, what BEFORE really is and where AFTER comes from (RUNBOOK section 16)")
    before = fm.get("before")
    if before in BEFORE_KINDS:
        r.ok("format.json before", before)
    else:
        r.fail("format.json before", f"must be one of {', '.join(BEFORE_KINDS)} (got {before!r})")

    m = DISCLOSURE.search(desc)
    if not m:
        r.fail("before/after disclosure", 'the description has no "Before/after: ..." line (for example "Before/after: both panels use the same input. BEFORE is a recreated illustration of what '
                                           'the default approach produces; AFTER follows the project\'s own docs and gallery.")')
    else:
        body = m.group("body")
        missing = []
        if not SAME_INPUT.search(body):
            missing.append('"same input"')
        if not re.search(r"\bbefore\b", body, re.I) or not re.search(r"\bafter\b", body, re.I):
            missing.append("BEFORE and AFTER")
        if not BEFORE_MADE.search(body):
            missing.append("how BEFORE was made (illustration / recreated / constructed / measured / default)")
        if not AFTER_FROM.search(body):
            missing.append("where AFTER comes from (docs / examples / gallery / README)")
        if before == "recreated" and not RECREATED.search(body):
            missing.append("the word illustration or recreated (BEFORE is recreated)")
        if before == "measured" and not re.search(r"\bmeasured\b", body, re.I):
            missing.append("the word measured (BEFORE is measured)")
        if missing:
            r.fail("before/after disclosure", "the Before/after line lacks: " + "; ".join(missing))
        else:
            r.ok("before/after disclosure", " ".join(body.split())[:140])

    if before == "recreated":
        if has_illustration_tag(ep):
            r.ok("illustration tag", "an ILLUSTRATION label exists in the scenes")
        else:
            r.warn("illustration tag", "BEFORE is recreated but no scene source mentions ILLUSTRATION: the recreated panel must be tagged on screen")
    if not short:
        if re.search(r"[.?!]\s+\S", title) and re.search(r"\bfree\b", title, re.I):
            r.ok("title shape", title)
        else:
            r.warn("title shape", 'expected "<pain statement>. This Free <thing> Fixes <it>" (two sentences, "Free")')
    bad = DISPARAGE.search(title + "\n" + desc)
    if bad:
        r.warn("disparagement", f'"{bad.group(0)}": never disparage a named product beyond what its own docs say')
    dur = duration(ep)
    if dur is not None:
        lo, hi = (25.0, 30.0) if short else (80.0, 100.0)
        if lo <= dur <= hi:
            r.ok("duration", f"{dur:.1f} s")
        else:
            r.warn("duration", f"{dur:.1f} s: the transformation beat sheet wants {lo:.0f}-{hi:.0f} s")


def check_race(r: Report, fm: dict, desc: str) -> None:
    v = fm.get("numbers_source")
    if isinstance(v, str) and len(v.strip()) >= 8:
        r.ok("format.json numbers_source")
    else:
        r.fail("format.json numbers_source", "a race / benchmark piece names where every number comes from (the project's own page, attributed)")
    if re.search(r"\b(benchmarks?|numbers?|measured|faster|speed)\b", desc, re.I) and not ATTRIBUTED.search(desc):
        r.warn("numbers attributed", "the description quotes numbers without attributing them to the project")


def lint(ep: Path, run: str | None = None) -> tuple[Report, str]:
    r = Report()
    meta, err = read_json(ep / "publish" / "metadata.json")
    if meta is None:
        r.fail("publish/metadata.json", err or "missing")
        return r, "unknown"
    title = str(meta.get("title") or "")
    desc = str(meta.get("description") or "")
    short = ep.name.endswith("-short")
    if re.match(r"\s*pov\s*:", title, re.I):
        r.fail("title POV", 'starts with "POV:" (every POV piece got 12-181 views)')
    else:
        r.ok("title POV", 'does not start with "POV:"')

    fm, err = read_json(ep / "publish" / "format.json")
    claim_rec = claim_info(run) if run else None
    claim = claim_rec.get("format") if claim_rec else None
    if fm is None and err != "missing":
        r.fail("publish/format.json", err or "unreadable")
        fm = {}
    elif fm is None:
        fm = {}
        if claim == "transformation":
            r.fail("publish/format.json", "missing, but the claim of this run says transformation: write it (RUNBOOK section 16) or change the claim with topic_claim.py format")
        elif claimed_after_rule(claim_rec):
            r.fail("publish/format.json", "missing: every run claimed after 20 Dec 19:05 IST declares its format and, for a Short, its short_craft block at stage `format` (RUNBOOK sections 16 and 17)")
        else:
            r.warn("publish/format.json", "missing: the piece declares no format (RUNBOOK section 16)")
    elif not isinstance(fm, dict):
        r.fail("publish/format.json", "must be a JSON object")
        fm = {}

    declared = fm.get("format")
    if fm and declared not in FORMATS:
        r.fail("format.json format", f"must be one of {', '.join(FORMATS)} (got {declared!r})")
        declared = None
    fmt = declared or claim or "other"
    if declared:
        r.ok("format", declared)

    if claim and declared and claim != declared:
        if "transformation" in (claim, declared):
            r.fail("claim vs piece", f"the claim of run {run} says {claim} but publish/format.json says {declared}: the quota counts the claim; "
                                     f"fix it with `topic_claim.py format --run {run} --format {declared}` (or fix the piece)")
        else:
            r.warn("claim vs piece", f"the claim says {claim}, the piece says {declared}")
    elif claim and declared:
        r.ok("claim vs piece", f"both say {claim}")

    if fmt == "transformation":
        check_transformation(r, ep, fm, title, desc, short)
    elif fmt == "race":
        check_race(r, fm, desc)
    if short:
        run_short_craft(r, ep, fm, claim_rec, run, desc)
    return r, fmt


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="format and before/after disclosure gate for a finished piece")
    ap.add_argument("episode", help="episode folder (path, or an id under Motion_as_kit/episodes)")
    ap.add_argument("--run", default=os.environ.get("PAIR_RUNID"), help="run id whose topic claim holds the stored format (default $PAIR_RUNID)")
    ap.add_argument("--json", help="also write the summary JSON here")
    ap.add_argument("--craft-only", action="store_true", help="a Short: only the short_craft check (a)-(g), no metadata needed")
    ap.add_argument("--record", action="store_true", help="write the measured values into publish/format.json (short_craft.measured)")
    args = ap.parse_args(argv)
    ep = resolve(args.episode)
    if ep is None:
        print(f"lint_format: no such episode folder: {args.episode}", file=sys.stderr)
        return 2
    print(f"lint_format {ep}")
    if args.craft_only:
        r, fmt = craft_only(ep, args.run), "short_craft"
    else:
        r, fmt = lint(ep, args.run)
    if args.record and r.measured:
        record_measured(ep, r.measured)
    ok = not r.fails
    print(("RESULT PASS" if ok else "RESULT FAIL") + f": format {fmt}, {len(r.fails)} fail(s), {len(r.warns)} warning(s)")
    summary = {"pass": ok, "format": fmt, "fails": r.fails, "warns": r.warns}
    if r.measured:
        summary["measured"] = r.measured
    print(json.dumps(summary, separators=(",", ":")))
    if args.json:
        Path(args.json).parent.mkdir(parents=True, exist_ok=True)
        Path(args.json).write_text(json.dumps(summary, indent=1), encoding="utf-8")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
