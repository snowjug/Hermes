# 9 Chrome tricks (quiet profile): a soft ding or pop on each result, a soft click at the settings choice and on the
# subscribe card. Times come from the shot list (<run>/work/shots.json, storyboard.py) and the voice.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
RUN = Path.home() / "hermes-run/daily/runs/r20261231-0250-1"
SPEC = json.loads((RUN / "work/shots.json").read_text(encoding="utf-8"))
if SPEC.get("estimate"):
    raise SystemExit("shots.json is on estimated times: run storyboard.py after the voice")
POS = {l["id"]: k for k, l in enumerate(json.loads((Path(EP) / "script.json").read_text(encoding="utf-8"))["lines"])}
_TAGS = {}


def fold(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def W(n, word):
    """start of a word of the script line named n"""
    found = [w for w in LY[POS[n]]["words"] if fold(w["w"]) == fold(word)]
    if not found:
        raise SystemExit(f"line {n} has no word {word!r}")
    return found[0]["start"]


def tags(src):
    if src not in _TAGS:
        _TAGS[src] = [e["tag"] for e in json.loads(Path(SPEC["sources"][src]).read_text())["events"] if "offset" in e]
    return _TAGS[src]


def shown(src, tag, last=False):
    """when a frame with this tag is first on screen (or, with last, the last time it appears)"""
    at = [sh["t0"] + u * (sh["t1"] - sh["t0"]) for sh in SPEC["shots"] if sh.get("source") == src and sh.get("kind") == "screen"
          for u, i, *_ in sh.get("frames", []) if tags(src)[i] == tag]
    if not at:
        raise SystemExit(f"{src}: {tag!r} is never on screen")
    return max(at) if last else min(at)


hit = lambda t, name, d=0.0: S.hit(t, name, g(name, d))

# the soft profile allows about three hits in 90 s: the results get them; most clicks and key presses stay silent
hit(shown("lens", "note:pasted"), "success_ding", 1.0)          # the hook: the text is pasted
hit(W("a5", "There"), "success_ding", 1.0)
hit(W("b7", "Look"), "success_ding", 1.0)
hit(shown("toast", "alert"), "ui_pop", 2.0)          # the website alert slides in
hit(W("c11", "Done"), "ui_confirm")
hit(W("d9", "jumps"), "success_ding", 1.0)
hit(W("e5", "473"), "ui_pop", 2.0)
hit(W("f7", "there"), "success_ding", 1.0)
hit(W("g6", "there"), "ui_confirm")
hit(shown("saver", "saver:balanced"), "mouse_click")
hit(W("i7", "circle"), "ui_pop", 2.0)
hit(shown("lens", "note:pasted", last=True), "success_ding", 1.0)
for o in SPEC["overlays"]:  # the subscribe card's own click
    if o.get("kind") == "subscribe":
        hit(o["t0"] + 0.93, "mouse_click", -2.0)
