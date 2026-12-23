#!/usr/bin/env python3
"""loopcheck.py: does a Short's script keep a chain of open loops? (from the 23 Dec 2026 study of an "open and close loops" reel)

A loop is a question the viewer now wants answered. The rule, checked per beat (a beat is a script line, or a few lines of a long story):
  L1  beat 1 opens the main question Q0 (the first name in its `opens`) and closes nothing
  L2  every middle beat answers something (closes an open question, or gives part of one: "q~") and, except the payoff beat
      just before the last, opens at least one new question (the chain never breaks)
  L3  nothing is closed that is not open, and no beat closes a question it opens itself
  L4  a side question is closed within 3 beats of opening it (Q0 is exempt)
  L5  Q0 is closed late: at least 60 % of the words come before the beat that closes it (the payoff is at the end)
  L6  every question is closed by the end, except `cta` / `next...` ones (the question to the viewer, the next-episode teaser)

usage: loopcheck.py script.json            (lines[] carry "closes": [...] and "opens": [...])
       loopcheck.py beats.txt              one beat per line:  closes=a,b~ | opens=c | spoken text   (# comments, blank lines skipped)
exit 0 = PASS, 1 = a rule is broken, 2 = bad input
"""
import json
import sys
from pathlib import Path

SIDE_MAX = 3
LATE = 0.60


def names(s):
    return [x.strip() for x in s.split(",") if x.strip()]


def load(path):
    text = Path(path).read_text(encoding="utf-8")
    if path.endswith(".json"):
        lines = json.loads(text)["lines"]
        if not any("opens" in l or "closes" in l for l in lines):
            raise ValueError('no line carries "opens"/"closes"')
        return [(list(l.get("closes", [])), list(l.get("opens", [])), l["text"]) for l in lines]
    beats = []
    for n, raw in enumerate(text.splitlines(), 1):
        if not raw.strip() or raw.lstrip().startswith("#"):
            continue
        parts = raw.split("|", 2)
        if len(parts) != 3 or not parts[0].strip().startswith("closes=") or not parts[1].strip().startswith("opens="):
            raise ValueError(f"line {n}: expected 'closes=.. | opens=.. | text'")
        beats.append((names(parts[0].split("=", 1)[1]), names(parts[1].split("=", 1)[1]), parts[2].strip()))
    return beats


def check(beats):
    """[(rule, beat number, message)] for every broken rule; [] = PASS"""
    bad = []
    if len(beats) < 3:
        return [("L2", 0, "a chain needs at least 3 beats")]
    q0 = beats[0][1][0] if beats[0][1] else None
    if q0 is None or beats[0][0]:
        bad.append(("L1", 1, "beat 1 must open the main question and close nothing"))
    words = [len(b[2].split()) for b in beats]
    open_at = {}
    for i, (closes, opens, _) in enumerate(beats, 1):
        for q in closes:
            if q.endswith("~"):
                if q[:-1] not in open_at:
                    bad.append(("L3", i, f"gives part of '{q[:-1]}', which is not open"))
                continue
            if q in opens:
                bad.append(("L3", i, f"'{q}' is opened and closed by the same beat"))
            elif q not in open_at:
                bad.append(("L3", i, f"closes '{q}', which is not open"))
            else:
                born = open_at.pop(q)
                if q == q0:
                    before = sum(words[: i - 1]) / max(1, sum(words))
                    if before < LATE:
                        bad.append(("L5", i, f"main question '{q}' answered after only {before:.0%} of the words"))
                elif i - born > SIDE_MAX:
                    bad.append(("L4", i, f"'{q}' waited {i - born} beats (max {SIDE_MAX})"))
        if 1 < i < len(beats):
            if not closes:
                bad.append(("L2", i, "answers nothing"))
            if not opens and i < len(beats) - 1:
                bad.append(("L2", i, "opens nothing: the viewer can leave here"))
        for q in opens:
            open_at.setdefault(q, i)
    left = [q for q in open_at if not (q == "cta" or q.startswith("next"))]
    if left:
        bad.append(("L6", len(beats), "never answered: " + ", ".join(left)))
    return bad


def main(argv):
    if len(argv) != 1:
        print(__doc__)
        return 2
    try:
        beats = load(argv[0])
    except (OSError, ValueError, KeyError) as e:
        print(f"loopcheck: {e}")
        return 2
    open_q = []
    for i, (closes, opens, text) in enumerate(beats, 1):
        open_q = [q for q in open_q if q not in closes] + [q for q in opens if q not in open_q]
        print(f"{i:2d}. {text[:60]:60}  closes [{', '.join(closes)}]  opens [{', '.join(opens)}]  open now: {len(open_q)}")
    bad = check(beats)
    for rule, i, msg in bad:
        print(f"FAIL {rule} beat {i}: {msg}")
    print("PASS" if not bad else f"{len(bad)} rule(s) broken")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
